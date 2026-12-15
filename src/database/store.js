"use strict";
const { DatabaseSync } = require("node:sqlite");
const { atomicBackup } = require("./atomic-backup");
const { RuleError } = require("../core/rule-error");
const fs = require("node:fs");
const path = require("node:path");

class Store {
  constructor(filename) {
    if (filename !== ":memory:")
      fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(filename);
    this.backupAbort = new AbortController();
    this.pendingBackups = new Set();
    let transactionStarted = false;
    try {
      this.db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
      this.db.exec("BEGIN IMMEDIATE");
      transactionStarted = true;
      const hadArmorTable = !!this.db
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type='table' AND name='rpg_armor'",
        )
        .get();
      const hadCommandMilestones = !!this.db
        .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='command_milestones'")
        .get();
      this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (scope TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(scope,key));
      CREATE TABLE IF NOT EXISTS protected_ids (id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, wallet INTEGER NOT NULL DEFAULT 0 CHECK(wallet>=0), bank INTEGER NOT NULL DEFAULT 0 CHECK(bank>=0), vip INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS currency_history (
        id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        wallet_delta INTEGER NOT NULL, bank_delta INTEGER NOT NULL,
        wallet_after INTEGER NOT NULL, bank_after INTEGER NOT NULL, at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS currency_history_user ON currency_history(user_id,id DESC);
      CREATE TRIGGER IF NOT EXISTS currency_history_update AFTER UPDATE OF wallet,bank ON users
      WHEN NEW.wallet<>OLD.wallet OR NEW.bank<>OLD.bank BEGIN
        INSERT INTO currency_history(user_id,wallet_delta,bank_delta,wallet_after,bank_after,at)
          VALUES(NEW.id,NEW.wallet-OLD.wallet,NEW.bank-OLD.bank,NEW.wallet,NEW.bank,CAST(unixepoch('subsec')*1000 AS INTEGER));
        DELETE FROM currency_history WHERE user_id=NEW.id AND id IN (
          SELECT id FROM currency_history WHERE user_id=NEW.id ORDER BY id DESC LIMIT -1 OFFSET 100
        );
      END;
      CREATE TABLE IF NOT EXISTS cooldowns (user_id TEXT NOT NULL, action TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY(user_id,action));
      CREATE TABLE IF NOT EXISTS relationships (group_id TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER NOT NULL, CHECK(a<>b), PRIMARY KEY(group_id,a,b));
      CREATE TABLE IF NOT EXISTS proposals (group_id TEXT NOT NULL, sender TEXT NOT NULL, recipient TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(group_id,recipient));
      CREATE TABLE IF NOT EXISTS relationship_history (group_id TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, event TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS warnings (group_id TEXT NOT NULL, user_id TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(group_id,user_id));
      CREATE TABLE IF NOT EXISTS inventory (user_id TEXT NOT NULL, item TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>=0), PRIMARY KEY(user_id,item));
      CREATE TABLE IF NOT EXISTS rpg_players (user_id TEXT PRIMARY KEY, class TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 1, xp INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, weapon TEXT NOT NULL DEFAULT 'lâmina comum');
      CREATE TABLE IF NOT EXISTS rpg_traits (
        user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE, origin TEXT NOT NULL, armor TEXT NOT NULL DEFAULT 'nenhuma'
      );
      CREATE TABLE IF NOT EXISTS rpg_armor (user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE, armor TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS rpg_battle_bonus (user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE, multiplier INTEGER NOT NULL CHECK(multiplier IN (1,2)));
      CREATE TABLE IF NOT EXISTS rpg_combat_state (
        user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE,
        rounds INTEGER NOT NULL DEFAULT 0, focus INTEGER NOT NULL DEFAULT 0, bleed INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS rpg_talent_state (user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE, ready_round INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS rpg_battles (user_id TEXT PRIMARY KEY, enemy TEXT NOT NULL, enemy_hp INTEGER NOT NULL, player_hp INTEGER NOT NULL, enemy_attack INTEGER NOT NULL, reward INTEGER NOT NULL, xp INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS rpg_recent_results (user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE, state TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS rpg_recent_results_expires ON rpg_recent_results(expires);
      CREATE TABLE IF NOT EXISTS rpg_dungeons (user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE, state TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS rpg_dungeons_expires ON rpg_dungeons(expires);
      CREATE TABLE IF NOT EXISTS reputation_votes (
        group_id TEXT NOT NULL,giver TEXT NOT NULL,recipient TEXT NOT NULL,day TEXT NOT NULL,
        PRIMARY KEY(group_id,giver,day),CHECK(giver<>recipient)
      );
      CREATE INDEX IF NOT EXISTS reputation_recipient ON reputation_votes(group_id,recipient);
      CREATE TABLE IF NOT EXISTS favorites (
        user_id TEXT NOT NULL,command TEXT NOT NULL,added INTEGER NOT NULL,PRIMARY KEY(user_id,command)
      );
      CREATE TABLE IF NOT EXISTS social_requests (
        group_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('amizade','rivalidade')),
        sender TEXT NOT NULL,recipient TEXT NOT NULL,created INTEGER NOT NULL,
        PRIMARY KEY(group_id,kind,recipient),CHECK(sender<>recipient)
      );
      CREATE TABLE IF NOT EXISTS social_links (
        group_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('amizade','rivalidade')),
        a TEXT NOT NULL,b TEXT NOT NULL,created INTEGER NOT NULL,
        PRIMARY KEY(group_id,kind,a,b),CHECK(a<b)
      );
      CREATE TABLE IF NOT EXISTS social_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT, group_id TEXT NOT NULL, kind TEXT NOT NULL,
        a TEXT NOT NULL, b TEXT NOT NULL, event TEXT NOT NULL CHECK(event IN ('aceito','encerrado')), at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS social_history_a ON social_history(group_id,a,id DESC);
      CREATE INDEX IF NOT EXISTS social_history_b ON social_history(group_id,b,id DESC);
      CREATE INDEX IF NOT EXISTS social_links_a ON social_links(group_id,a,created DESC);
      CREATE INDEX IF NOT EXISTS social_links_b ON social_links(group_id,b,created DESC);
      CREATE INDEX IF NOT EXISTS social_history_identity_a ON social_history(a);
      CREATE INDEX IF NOT EXISTS social_history_identity_b ON social_history(b);
      CREATE INDEX IF NOT EXISTS social_links_identity_a ON social_links(a);
      CREATE INDEX IF NOT EXISTS social_links_identity_b ON social_links(b);
      CREATE INDEX IF NOT EXISTS social_requests_sender ON social_requests(sender);
      CREATE INDEX IF NOT EXISTS social_requests_recipient ON social_requests(recipient);
      CREATE INDEX IF NOT EXISTS social_requests_created ON social_requests(created);
      CREATE TRIGGER IF NOT EXISTS protected_social_requests_insert BEFORE INSERT ON social_requests WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.sender,NEW.recipient)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
      CREATE TRIGGER IF NOT EXISTS protected_social_requests_update BEFORE UPDATE ON social_requests WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.sender,NEW.recipient)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
      CREATE TRIGGER IF NOT EXISTS protected_social_links_insert BEFORE INSERT ON social_links WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.a,NEW.b)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
      CREATE TRIGGER IF NOT EXISTS protected_social_links_update BEFORE UPDATE ON social_links WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.a,NEW.b)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
      CREATE TABLE IF NOT EXISTS mission_progress (
        user_id TEXT NOT NULL, day TEXT NOT NULL, action TEXT NOT NULL, count INTEGER NOT NULL CHECK(count>=0),
        PRIMARY KEY(user_id,day,action)
      );
      CREATE TABLE IF NOT EXISTS mission_claims (
        user_id TEXT NOT NULL, period TEXT NOT NULL, mission TEXT NOT NULL, claimed INTEGER NOT NULL,
        PRIMARY KEY(user_id,period,mission)
      );
      CREATE INDEX IF NOT EXISTS mission_claims_user_mission ON mission_claims(user_id,mission);
      CREATE TABLE IF NOT EXISTS season_scores (
        group_id TEXT NOT NULL,user_id TEXT NOT NULL,month TEXT NOT NULL,points INTEGER NOT NULL CHECK(points>=0),
        PRIMARY KEY(group_id,user_id,month)
      );
      CREATE TABLE IF NOT EXISTS message_receipts (id TEXT PRIMARY KEY, received INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS message_receipts_received ON message_receipts(received);
      CREATE TABLE IF NOT EXISTS achievements (
        user_id TEXT NOT NULL, achievement TEXT NOT NULL, unlocked INTEGER NOT NULL, PRIMARY KEY(user_id,achievement)
      );
      CREATE TABLE IF NOT EXISTS game_milestones (
        user_id TEXT NOT NULL, kind TEXT NOT NULL, first_completed INTEGER NOT NULL,
        PRIMARY KEY(user_id,kind)
      );
      CREATE TABLE IF NOT EXISTS group_automessages (
        group_id TEXT PRIMARY KEY, body TEXT NOT NULL, minute INTEGER NOT NULL CHECK(minute BETWEEN 0 AND 1439),
        enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), last_day TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS party_sessions (
        group_id TEXT NOT NULL, kind TEXT NOT NULL, code TEXT NOT NULL UNIQUE, state TEXT NOT NULL, expires INTEGER NOT NULL,
        PRIMARY KEY(group_id,kind)
      );
      CREATE INDEX IF NOT EXISTS party_sessions_expires ON party_sessions(expires);
      CREATE TABLE IF NOT EXISTS detective_rewards (group_id TEXT NOT NULL, user_id TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY(group_id,user_id,day));
      CREATE INDEX IF NOT EXISTS detective_rewards_day ON detective_rewards(day);
      CREATE TABLE IF NOT EXISTS guilds (
        id INTEGER PRIMARY KEY AUTOINCREMENT, group_id TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
        leader TEXT NOT NULL, created INTEGER NOT NULL, treasury INTEGER NOT NULL DEFAULT 0 CHECK(treasury>=0),
        UNIQUE(group_id,name)
      );
      CREATE TABLE IF NOT EXISTS guild_ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
        actor TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('deposit','withdraw')),
        amount INTEGER NOT NULL CHECK(amount>0),created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS guild_ledger_guild_id ON guild_ledger(guild_id,id DESC);
      CREATE TABLE IF NOT EXISTS guild_members (
        guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE, group_id TEXT NOT NULL, user_id TEXT NOT NULL,
        joined INTEGER NOT NULL, PRIMARY KEY(group_id,user_id), UNIQUE(guild_id,user_id)
      );
      CREATE TABLE IF NOT EXISTS guild_invites (
        guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE, group_id TEXT NOT NULL, user_id TEXT NOT NULL,
        expires INTEGER NOT NULL, PRIMARY KEY(group_id,user_id)
      );
      CREATE INDEX IF NOT EXISTS guild_invites_expires ON guild_invites(expires);
      CREATE TABLE IF NOT EXISTS guild_raids (
        guild_id INTEGER PRIMARY KEY REFERENCES guilds(id) ON DELETE CASCADE, state TEXT NOT NULL, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS guild_raid_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
        dungeon TEXT NOT NULL, result TEXT NOT NULL CHECK(result IN ('won','lost','cancelled')),
        players INTEGER NOT NULL, reward INTEGER NOT NULL, xp INTEGER NOT NULL, completed INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS guild_raid_history_guild ON guild_raid_history(guild_id,id DESC);
      CREATE TABLE IF NOT EXISTS market_listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT, group_id TEXT NOT NULL, seller TEXT NOT NULL, item TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK(quantity>0), kind TEXT NOT NULL CHECK(kind IN ('sale','auction')),
        price INTEGER NOT NULL CHECK(price>0), highest_bidder TEXT, expires INTEGER NOT NULL,
        state TEXT NOT NULL CHECK(state IN ('open','sold','cancelled','expired')),
        CHECK(highest_bidder IS NULL OR kind='auction')
      );
      CREATE TABLE IF NOT EXISTS market_transactions (
        listing_id INTEGER PRIMARY KEY REFERENCES market_listings(id),
        group_id TEXT NOT NULL, seller TEXT NOT NULL, buyer TEXT NOT NULL,
        gross INTEGER NOT NULL CHECK(gross>0), tax INTEGER NOT NULL CHECK(tax>=0), completed INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS market_history_seller ON market_transactions(group_id,seller,completed DESC);
      CREATE INDEX IF NOT EXISTS market_history_buyer ON market_transactions(group_id,buyer,completed DESC);
      CREATE INDEX IF NOT EXISTS market_group_status ON market_listings(group_id,state,expires);
      CREATE INDEX IF NOT EXISTS market_group_latest ON market_listings(group_id,state,id DESC);
      CREATE TABLE IF NOT EXISTS investments (user_id TEXT PRIMARY KEY, principal INTEGER NOT NULL CHECK(principal BETWEEN 100 AND 5000), maturity INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS group_duels (chat_id TEXT PRIMARY KEY, state TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS group_duels_expires ON group_duels(expires);
      CREATE TABLE IF NOT EXISTS game_sessions (chat_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY(chat_id,user_id,kind));
      CREATE TABLE IF NOT EXISTS game_recent_results (chat_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, result TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(chat_id,user_id,kind));
      CREATE INDEX IF NOT EXISTS game_recent_results_expires ON game_recent_results(expires);
      CREATE TABLE IF NOT EXISTS game_session_expiry (
        chat_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, expires INTEGER NOT NULL,
        PRIMARY KEY(chat_id,user_id,kind),
        FOREIGN KEY(chat_id,user_id,kind) REFERENCES game_sessions(chat_id,user_id,kind) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS game_session_expiry_time ON game_session_expiry(expires);
      CREATE TABLE IF NOT EXISTS story_sessions (chat_id TEXT NOT NULL, user_id TEXT NOT NULL, node TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(chat_id,user_id));
      CREATE INDEX IF NOT EXISTS story_sessions_expires ON story_sessions(expires);
      CREATE TABLE IF NOT EXISTS story_endings (chat_id TEXT NOT NULL, user_id TEXT NOT NULL, node TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(chat_id,user_id));
      CREATE INDEX IF NOT EXISTS story_endings_expires ON story_endings(expires);
      CREATE TABLE IF NOT EXISTS game_scores (chat_id TEXT NOT NULL, user_id TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(chat_id,user_id));
      CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, user_id TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS report_sequence (singleton INTEGER PRIMARY KEY CHECK(singleton=1), last_id INTEGER NOT NULL CHECK(last_id>=0));
      INSERT OR IGNORE INTO report_sequence(singleton,last_id) VALUES(1,0);
      UPDATE report_sequence SET last_id=MAX(last_id,COALESCE((SELECT MAX(id) FROM reports),0)) WHERE singleton=1;
      CREATE INDEX IF NOT EXISTS reports_user_id ON reports(user_id,id DESC);
      CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY, chat_id TEXT NOT NULL, user_id TEXT NOT NULL, body TEXT NOT NULL, due INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS reminders_user_chat ON reminders(user_id,chat_id,due,id);
      CREATE INDEX IF NOT EXISTS reminders_due ON reminders(due,id);
      CREATE TABLE IF NOT EXISTS reminder_holds (reminder_id INTEGER PRIMARY KEY REFERENCES reminders(id) ON DELETE CASCADE, since INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS command_history (user_id TEXT NOT NULL, chat_id TEXT NOT NULL, command TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS command_milestones (user_id TEXT PRIMARY KEY, total INTEGER NOT NULL CHECK(total BETWEEN 0 AND 5));
      CREATE TRIGGER IF NOT EXISTS command_milestone_insert AFTER INSERT ON command_history BEGIN
        INSERT INTO command_milestones(user_id,total) VALUES(NEW.user_id,1)
        ON CONFLICT(user_id) DO UPDATE SET total=MIN(5,command_milestones.total+1);
      END;
      CREATE TABLE IF NOT EXISTS moderation_history (id INTEGER PRIMARY KEY, chat_id TEXT NOT NULL, actor_id TEXT, action TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS moderation_history_chat_id ON moderation_history(chat_id, id DESC);
      CREATE TRIGGER IF NOT EXISTS season_points_insert AFTER INSERT ON game_scores WHEN NEW.points>0 BEGIN
        INSERT INTO season_scores VALUES(NEW.chat_id,NEW.user_id,strftime('%Y-%m','now'),NEW.points)
        ON CONFLICT(group_id,user_id,month) DO UPDATE SET points=points+excluded.points;
      END;
      CREATE TRIGGER IF NOT EXISTS season_points_update AFTER UPDATE OF points ON game_scores WHEN NEW.points>OLD.points BEGIN
        INSERT INTO season_scores VALUES(NEW.chat_id,NEW.user_id,strftime('%Y-%m','now'),NEW.points-OLD.points)
        ON CONFLICT(group_id,user_id,month) DO UPDATE SET points=points+excluded.points;
      END;
      CREATE INDEX IF NOT EXISTS market_due ON market_listings(state,expires,id);
      CREATE INDEX IF NOT EXISTS auto_message_due ON group_automessages(enabled,minute);
      CREATE INDEX IF NOT EXISTS game_scores_user ON game_scores(user_id);
      CREATE INDEX IF NOT EXISTS history_user_at ON command_history(user_id,at);
      CREATE INDEX IF NOT EXISTS command_history_at ON command_history(at);
      CREATE INDEX IF NOT EXISTS moderation_history_at ON moderation_history(at);
      CREATE INDEX IF NOT EXISTS season_rank ON season_scores(group_id,month,points DESC,user_id);
      CREATE INDEX IF NOT EXISTS social_by_recipient ON social_links(group_id,kind,b);
      CREATE INDEX IF NOT EXISTS market_seller_state ON market_listings(seller,state);
      CREATE INDEX IF NOT EXISTS market_bidder_state ON market_listings(highest_bidder,state);
      CREATE INDEX IF NOT EXISTS guild_members_user ON guild_members(user_id);
      CREATE INDEX IF NOT EXISTS proposals_created ON proposals(created);
      CREATE INDEX IF NOT EXISTS proposals_sender ON proposals(sender);
      CREATE INDEX IF NOT EXISTS proposals_recipient ON proposals(recipient);
      CREATE INDEX IF NOT EXISTS relationships_a ON relationships(a);
      CREATE INDEX IF NOT EXISTS relationships_b ON relationships(b);
      CREATE INDEX IF NOT EXISTS command_history_chat_at ON command_history(chat_id, at);
      CREATE TRIGGER IF NOT EXISTS protected_relationship_insert BEFORE INSERT ON relationships WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.a,NEW.b)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
      CREATE TRIGGER IF NOT EXISTS protected_relationship_update BEFORE UPDATE ON relationships WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.a,NEW.b)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
      CREATE TRIGGER IF NOT EXISTS protected_proposal_insert BEFORE INSERT ON proposals WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.sender,NEW.recipient)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
      CREATE TRIGGER IF NOT EXISTS protected_proposal_update BEFORE UPDATE ON proposals WHEN EXISTS (SELECT 1 FROM protected_ids WHERE id IN (NEW.sender,NEW.recipient)) BEGIN SELECT RAISE(ABORT,'protected identity'); END;
    `);
      if (!hadCommandMilestones)
        this.db.exec(`
        INSERT INTO command_milestones(user_id,total)
          SELECT user_id,MIN(COUNT(*),5) FROM command_history GROUP BY user_id;
        INSERT INTO command_milestones(user_id,total)
          SELECT user_id,5 FROM achievements WHERE achievement='primeiro_passo'
          ON CONFLICT(user_id) DO UPDATE SET total=5;
      `);
      if (
        !hadArmorTable &&
        this.db
          .prepare("PRAGMA table_info(rpg_traits)")
          .all()
          .some((column) => column.name === "armor")
      )
        this.db.exec(`
        INSERT OR IGNORE INTO rpg_armor(user_id,armor)
          SELECT t.user_id,t.armor FROM rpg_traits t
          JOIN rpg_players p ON p.user_id=t.user_id
          JOIN inventory i ON i.user_id=t.user_id AND i.item='armadura' AND i.quantity>0
          WHERE t.armor='armadura';
        UPDATE rpg_traits SET armor='nenhuma' WHERE armor='armadura';
      `);
      this.db.exec("COMMIT");
      transactionStarted = false;
    } catch (error) {
      if (transactionStarted) {
        try {
          this.db.exec("ROLLBACK");
        } catch {
          /* Preserve the original error. */
        }
      }
      try {
        this.db.close();
      } catch {
        /* Preserve the original error. */
      }
      throw error;
    }
  }
  run(sql, ...args) {
    return this.db.prepare(sql).run(...args);
  }
  get(sql, ...args) {
    return this.db.prepare(sql).get(...args);
  }
  all(sql, ...args) {
    return this.db.prepare(sql).all(...args);
  }
  tx(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  setting(scope, key, fallback = "") {
    return (
      this.get("SELECT value FROM settings WHERE scope=? AND key=?", scope, key)
        ?.value ?? fallback
    );
  }
  setSetting(scope, key, value) {
    this.run(
      "INSERT INTO settings VALUES(?,?,?) ON CONFLICT(scope,key) DO UPDATE SET value=excluded.value",
      scope,
      key,
      value,
    );
  }
  user(id) {
    this.run("INSERT OR IGNORE INTO users(id) VALUES(?)", id);
    return this.get("SELECT * FROM users WHERE id=?", id);
  }
  protected(id) {
    return !!this.get("SELECT id FROM protected_ids WHERE id=?", id);
  }
  protect(id) {
    if (!id) return;
    this.tx(() => {
      this.run("INSERT OR IGNORE INTO protected_ids VALUES(?)", id);
      this.run("DELETE FROM proposals WHERE sender=? OR recipient=?", id, id);
      this.run("DELETE FROM relationships WHERE a=? OR b=?", id, id);
      this.run(
        "DELETE FROM social_requests WHERE sender=? OR recipient=?",
        id,
        id,
      );
      this.run("DELETE FROM social_links WHERE a=? OR b=?", id, id);
      this.run("DELETE FROM social_history WHERE a=? OR b=?", id, id);
    });
  }
  partner(group, id) {
    return this.get(
      "SELECT * FROM relationships WHERE group_id=? AND (a=? OR b=?)",
      group,
      id,
      id,
    );
  }
  propose(group, sender, recipient) {
    return this.tx(() => {
      if (this.protected(sender) || this.protected(recipient))
        throw new RuleError("protected");
      if (sender === recipient) throw new RuleError("self");
      if (this.partner(group, sender) || this.partner(group, recipient))
        throw new RuleError("married");
      const cutoff = Date.now() - 86400000;
      // Remove the requested recipient first, even if there is a large backlog.
      this.run(
        "DELETE FROM proposals WHERE group_id=? AND recipient=? AND created<?",
        group,
        recipient,
        cutoff,
      );
      this.run(
        "DELETE FROM proposals WHERE rowid IN (SELECT rowid FROM proposals WHERE created<? ORDER BY created LIMIT 100)",
        cutoff,
      );
      if (
        this.get(
          "SELECT 1 FROM proposals WHERE group_id=? AND recipient=?",
          group,
          recipient,
        )
      )
        throw new RuleError("pending");
      this.run(
        "INSERT INTO proposals VALUES(?,?,?,?)",
        group,
        sender,
        recipient,
        Date.now(),
      );
    });
  }
  respond(group, recipient, accept) {
    return this.tx(() => {
      const p = this.get(
        "SELECT * FROM proposals WHERE group_id=? AND recipient=? AND created>=?",
        group,
        recipient,
        Date.now() - 86400000,
      );
      if (!p) throw new RuleError("no proposal");
      if (accept) {
        if (this.protected(p.sender) || this.protected(p.recipient))
          throw new RuleError("protected");
        if (this.partner(group, p.sender) || this.partner(group, p.recipient))
          throw new RuleError("married");
        const [a, b] = [p.sender, p.recipient].sort();
        this.run(
          "INSERT INTO relationships VALUES(?,?,?,?)",
          group,
          a,
          b,
          Date.now(),
        );
        this.run(
          "INSERT INTO relationship_history VALUES(?,?,?,?,?)",
          group,
          a,
          b,
          "casamento",
          Date.now(),
        );
        this.run(
          "DELETE FROM proposals WHERE group_id=? AND (sender IN (?,?) OR recipient IN (?,?))",
          group,
          a,
          b,
          a,
          b,
        );
      } else {
        this.run(
          "DELETE FROM proposals WHERE group_id=? AND recipient=?",
          group,
          recipient,
        );
      }
      return p;
    });
  }
  divorce(group, id) {
    return this.tx(() => {
      const p = this.partner(group, id);
      if (!p) throw new RuleError("single");
      this.run(
        "DELETE FROM relationships WHERE group_id=? AND a=? AND b=?",
        group,
        p.a,
        p.b,
      );
      this.run(
        "INSERT INTO relationship_history VALUES(?,?,?,?,?)",
        group,
        p.a,
        p.b,
        "divórcio",
        Date.now(),
      );
    });
  }
  claim(id, action, wait, amount) {
    return this.tx(() => {
      this.user(id);
      const now = Date.now();
      const next =
        this.get(
          "SELECT until FROM cooldowns WHERE user_id=? AND action=?",
          id,
          action,
        )?.until ?? 0;
      if (next > now) return next - now;
      this.run("UPDATE users SET wallet=wallet+? WHERE id=?", amount, id);
      if (action === "work")
        require("../systems/missions").record(this, id, "work", now);
      this.run(
        "INSERT INTO cooldowns VALUES(?,?,?) ON CONFLICT(user_id,action) DO UPDATE SET until=excluded.until",
        id,
        action,
        now + wait,
      );
      return 0;
    });
  }
  transfer(from, to, amount, source = "wallet", destination = "wallet") {
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > 1000000000 ||
      !["wallet", "bank"].includes(source) ||
      !["wallet", "bank"].includes(destination)
    )
      throw new RuleError("invalid amount");
    return this.tx(() => {
      this.user(from);
      this.user(to);
      const result = this.run(
        `UPDATE users SET ${source}=${source}-? WHERE id=? AND ${source}>=?`,
        amount,
        from,
        amount,
      );
      if (!result.changes) throw new RuleError("insufficient");
      this.run(
        `UPDATE users SET ${destination}=${destination}+? WHERE id=?`,
        amount,
        to,
      );
    });
  }
  async backup(file, { rate } = {}) {
    if (this.backupAbort.signal.aborted) throw Error("Banco em encerramento.");
    const job = atomicBackup(this.db, file, undefined, {
      signal: this.backupAbort.signal,
      rate,
    });
    this.pendingBackups.add(job);
    try {
      await job;
    } finally {
      this.pendingBackups.delete(job);
    }
  }
  async stopBackups() {
    this.backupAbort.abort();
    await Promise.allSettled([...this.pendingBackups]);
  }
  close() {
    this.db.close();
  }
}
module.exports = { Store };
