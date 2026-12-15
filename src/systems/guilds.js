"use strict";
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const LIMIT = 20,
  INVITE_LIFE = 86400000,
  RAID_LIFE = 900000,
  TURN_WAIT = 120000,
  DAY = 86400000;
const DUNGEONS = Object.freeze({
  cisterna: {
    title: "Cisterna Rubra",
    enemy: "Vigia Afogado",
    boss: 140,
    team: 100,
    reward: 60,
    xp: 40,
  },
  jardim: {
    title: "Jardim dos Sinos",
    enemy: "Jardineiro de Vidro",
    boss: 110,
    team: 90,
    reward: 45,
    xp: 30,
  },
  estacao: {
    title: "Estação Sem Retorno",
    enemy: "Condutor da Névoa",
    boss: 190,
    team: 130,
    reward: 90,
    xp: 60,
  },
  arquivo: {
    title: "Arquivo do Eclipse",
    enemy: "Arquivista de Vidro",
    boss: 155,
    team: 110,
    reward: 70,
    xp: 45,
    cooperation: true,
  },
});
function getMembership(store, group, user) {
  return store.get(
    "SELECT g.* FROM guilds g JOIN guild_members m ON m.guild_id=g.id WHERE m.group_id=? AND m.user_id=?",
    group,
    user,
  );
}
function requirePlayer(store, user) {
  if (store.protected(user)) throw new RuleError("identidade protegida");
  if (!store.get("SELECT user_id FROM rpg_players WHERE user_id=?", user))
    throw new RuleError("crie sua ficha de RPG primeiro");
}
function create(store, group, user, name, now = Date.now()) {
  name = String(name || "")
    .trim()
    .replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 30 || !/^[\p{L}\p{N} ]+$/u.test(name))
    throw new RuleError("nome deve ter 3 a 30 letras ou números");
  return store.tx(() => {
    requirePlayer(store, user);
    if (getMembership(store, group, user))
      throw new RuleError("você já participa de uma guilda neste grupo");
    if (
      store.get(
        "SELECT id FROM guilds WHERE group_id=? AND name=? COLLATE NOCASE",
        group,
        name,
      )
    )
      throw new RuleError("já existe uma guilda com esse nome");
    const id = Number(
      store.run(
        "INSERT INTO guilds(group_id,name,leader,created) VALUES(?,?,?,?)",
        group,
        name,
        user,
        now,
      ).lastInsertRowid,
    );
    store.run(
      "INSERT INTO guild_members VALUES(?,?,?,?)",
      id,
      group,
      user,
      now,
    );
    return id;
  });
}
function invite(store, group, leader, target, now = Date.now()) {
  return store.tx(() => {
    const g = getMembership(store, group, leader);
    if (!g || g.leader !== leader)
      throw new RuleError("apenas o líder pode convidar");
    if (target === leader || store.protected(target))
      throw new RuleError("pessoa não disponível");
    requirePlayer(store, target);
    if (getMembership(store, group, target))
      throw new RuleError("a pessoa já pertence a uma guilda");
    if (
      store.get(
        "SELECT COUNT(*) AS n FROM guild_members WHERE guild_id=?",
        g.id,
      ).n >= LIMIT
    )
      throw new RuleError("guilda cheia");
    if (
      store.get(
        "SELECT 1 FROM guild_invites WHERE group_id=? AND user_id=? AND expires>?",
        group,
        target,
        now,
      )
    )
      throw new RuleError("a pessoa já tem um convite pendente");
    store.run(
      "DELETE FROM guild_invites WHERE group_id=? AND user_id=?",
      group,
      target,
    );
    store.run(
      "DELETE FROM guild_invites WHERE rowid IN (SELECT rowid FROM guild_invites WHERE expires<=? ORDER BY expires LIMIT 100)",
      now,
    );
    store.run(
      "INSERT INTO guild_invites VALUES(?,?,?,?)",
      g.id,
      group,
      target,
      now + INVITE_LIFE,
    );
    return g.name;
  });
}
function accept(store, group, user, now = Date.now()) {
  return store.tx(() => {
    requirePlayer(store, user);
    if (getMembership(store, group, user))
      throw new RuleError("você já participa de uma guilda");
    const i = store.get(
      "SELECT * FROM guild_invites WHERE group_id=? AND user_id=? AND expires>?",
      group,
      user,
      now,
    );
    if (!i) throw new RuleError("não há convite válido");
    if (
      store.get(
        "SELECT COUNT(*) AS n FROM guild_members WHERE guild_id=?",
        i.guild_id,
      ).n >= LIMIT
    )
      throw new RuleError("guilda cheia");
    store.run(
      "INSERT INTO guild_members VALUES(?,?,?,?)",
      i.guild_id,
      group,
      user,
      now,
    );
    store.run(
      "DELETE FROM guild_invites WHERE group_id=? AND user_id=?",
      group,
      user,
    );
    return store.get("SELECT name FROM guilds WHERE id=?", i.guild_id).name;
  });
}
function declineInvite(store, group, user, now = Date.now()) {
  return !!store.run(
    "DELETE FROM guild_invites WHERE group_id=? AND user_id=? AND expires>?",
    group,
    user,
    now,
  ).changes;
}
function withdrawInvite(store, group, leader, target, now = Date.now()) {
  return store.tx(() => {
    const guild = getMembership(store, group, leader);
    if (!guild || guild.leader !== leader)
      throw new RuleError("apenas o líder pode retirar convites");
    return !!store.run(
      "DELETE FROM guild_invites WHERE guild_id=? AND group_id=? AND user_id=? AND expires>?",
      guild.id,
      group,
      target,
      now,
    ).changes;
  });
}
function leave(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const g = getMembership(store, group, user);
    if (!g) throw new RuleError("você não pertence a uma guilda");
    const raid = store.get(
      "SELECT expires FROM guild_raids WHERE guild_id=?",
      g.id,
    );
    if (raid && raid.expires > now)
      throw new RuleError("encerre a expedição antes de sair");
    if (g.leader === user) {
      if (
        store.get(
          "SELECT COUNT(*) AS n FROM guild_members WHERE guild_id=?",
          g.id,
        ).n > 1
      )
        throw new RuleError("transfira a liderança antes de sair");
      if (g.treasury > 0)
        throw new RuleError("retire o saldo do cofre antes de encerrar");
      store.run("DELETE FROM guilds WHERE id=?", g.id);
    } else
      store.run(
        "DELETE FROM guild_members WHERE guild_id=? AND user_id=?",
        g.id,
        user,
      );
  });
}
function transferLeadership(store, group, leader, target) {
  return store.tx(() => {
    const g = getMembership(store, group, leader),
      t = getMembership(store, group, target);
    if (!g || g.leader !== leader)
      throw new RuleError("apenas o líder pode transferir");
    if (!t || t.id !== g.id || target === leader)
      throw new RuleError("escolha outro membro da guilda");
    store.run("UPDATE guilds SET leader=? WHERE id=?", target, g.id);
  });
}
function deposit(store, group, user, amount) {
  const n = Number(amount);
  if (
    !/^\d+$/.test(String(amount || "")) ||
    !Number.isSafeInteger(n) ||
    n < 1 ||
    n > 1000000
  )
    throw new RuleError("valor inválido");
  return store.tx(() => {
    const g = getMembership(store, group, user);
    if (!g) throw new RuleError("você não pertence a uma guilda");
    if (
      !store.run(
        "UPDATE users SET wallet=wallet-? WHERE id=? AND wallet>=?",
        n,
        user,
        n,
      ).changes
    )
      throw new RuleError("saldo insuficiente");
    store.run("UPDATE guilds SET treasury=treasury+? WHERE id=?", n, g.id);
    store.run(
      "INSERT INTO guild_ledger(guild_id,actor,action,amount,created) VALUES(?,?,?,?,?)",
      g.id,
      user,
      "deposit",
      n,
      Date.now(),
    );
    return g.treasury + n;
  });
}
function withdraw(store, group, user, amount) {
  const n = Number(amount);
  if (
    !/^\d+$/.test(String(amount || "")) ||
    !Number.isSafeInteger(n) ||
    n < 1 ||
    n > 1000000
  )
    throw new RuleError("valor inválido");
  return store.tx(() => {
    const g = getMembership(store, group, user);
    if (!g || g.leader !== user)
      throw new RuleError("apenas o líder pode retirar do cofre");
    if (
      !store.run(
        "UPDATE guilds SET treasury=treasury-? WHERE id=? AND treasury>=?",
        n,
        g.id,
        n,
      ).changes
    )
      throw new RuleError("cofre insuficiente");
    store.run("UPDATE users SET wallet=wallet+? WHERE id=?", n, user);
    store.run(
      "INSERT INTO guild_ledger(guild_id,actor,action,amount,created) VALUES(?,?,?,?,?)",
      g.id,
      user,
      "withdraw",
      n,
      Date.now(),
    );
    return g.treasury - n;
  });
}
function raidState(store, g, now) {
  const r = store.get("SELECT * FROM guild_raids WHERE guild_id=?", g.id);
  return r && r.expires > now ? JSON.parse(r.state) : null;
}
function saveRaid(store, g, state, now) {
  store.run(
    "INSERT INTO guild_raids VALUES(?,?,?) ON CONFLICT(guild_id) DO UPDATE SET state=excluded.state,expires=excluded.expires",
    g.id,
    JSON.stringify(state),
    now + RAID_LIFE,
  );
}
function openRaid(
  store,
  group,
  leader,
  now = Date.now(),
  dungeon = "cisterna",
) {
  if (!Object.hasOwn(DUNGEONS, dungeon))
    throw new RuleError("local desconhecido");
  return store.tx(() => {
    const g = getMembership(store, group, leader);
    if (!g || g.leader !== leader)
      throw new RuleError("apenas o líder pode abrir a expedição");
    if (raidState(store, g, now))
      throw new RuleError("já há uma expedição ativa");
    const until =
      store.get(
        "SELECT until FROM cooldowns WHERE user_id=? AND action=?",
        "guild:" + g.id,
        "raid",
      )?.until || 0;
    if (until > now)
      throw new RuleError("a próxima expedição abre após 24 horas");
    saveRaid(
      store,
      g,
      {
        phase: "joining",
        dungeon,
        players: [leader],
        turn: 0,
        boss: DUNGEONS[dungeon].boss,
        team: DUNGEONS[dungeon].team,
        round: 1,
      },
      now,
    );
    return g.name;
  });
}
function joinRaid(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const g = getMembership(store, group, user);
    if (!g) throw new RuleError("você não pertence a uma guilda");
    const r = raidState(store, g, now);
    if (!r || r.phase !== "joining")
      throw new RuleError("não há expedição recebendo participantes");
    if (r.players.includes(user)) throw new RuleError("você já entrou");
    if (r.players.length >= 5) throw new RuleError("equipe completa");
    r.players.push(user);
    saveRaid(store, g, r, now);
    return r.players.length;
  });
}
function startRaid(store, group, leader, now = Date.now()) {
  return store.tx(() => {
    const g = getMembership(store, group, leader);
    if (!g || g.leader !== leader)
      throw new RuleError("apenas o líder pode iniciar");
    const r = raidState(store, g, now);
    if (!r || r.phase !== "joining")
      throw new RuleError("não há expedição aguardando");
    if (r.players.length < 2)
      throw new RuleError("a equipe precisa de pelo menos duas pessoas");
    for (const player of r.players) {
      const until =
        store.get(
          "SELECT until FROM cooldowns WHERE user_id=? AND action=?",
          player,
          "guildraid",
        )?.until || 0;
      if (until > now)
        throw new RuleError(
          "um participante ainda está no intervalo pessoal de expedição",
        );
    }
    for (const player of r.players)
      store.run(
        "INSERT INTO cooldowns VALUES(?,?,?) ON CONFLICT(user_id,action) DO UPDATE SET until=excluded.until",
        player,
        "guildraid",
        now + DAY,
      );
    r.phase = "fighting";
    r.turnStarted = now;
    store.run(
      "INSERT INTO cooldowns VALUES(?,?,?) ON CONFLICT(user_id,action) DO UPDATE SET until=excluded.until",
      "guild:" + g.id,
      "raid",
      now + DAY,
    );
    saveRaid(store, g, r, now);
    return r;
  });
}
function raidTurn(
  store,
  group,
  user,
  move,
  now = Date.now(),
  random = crypto.randomInt,
) {
  return store.tx(() => {
    const g = getMembership(store, group, user);
    if (!g) throw new RuleError("você não pertence a uma guilda");
    const r = raidState(store, g, now);
    if (!r || r.phase !== "fighting")
      throw new RuleError("não há combate ativo");
    if (r.players[r.turn] !== user) throw new RuleError("aguarde seu turno");
    const dungeon = Object.hasOwn(DUNGEONS, r.dungeon) ? r.dungeon : "cisterna";
    const prize = DUNGEONS[dungeon];
    if (!["atacar", "proteger", "curar"].includes(move))
      throw new RuleError("escolha atacar, proteger ou curar");
    let healed = 0;
    if (move === "curar") {
      if (r.team >= prize.team)
        throw new RuleError("a equipe já está com vida cheia");
      if (
        !store.run(
          "UPDATE inventory SET quantity=quantity-1 WHERE user_id=? AND item='pocao' AND quantity>0",
          user,
        ).changes
      )
        throw new RuleError("você precisa de uma poção");
      healed = Math.min(25, prize.team - r.team);
      r.team += healed;
    }
    const focusUsed = !!(
      prize.cooperation &&
      move === "atacar" &&
      r.focusReady
    );
    const damage =
        move === "atacar"
          ? random(12, 23) + (focusUsed ? 6 : 0)
          : move === "proteger"
            ? random(4, 9)
            : 0,
      incoming = move === "proteger" ? random(1, 5) : random(5, 10);
    if (prize.cooperation) {
      if (move === "proteger") r.focusReady = true;
      else if (move === "atacar") r.focusReady = false;
    }
    r.boss -= damage;
    r.team -= incoming;
    if (r.boss <= 0) {
      for (const id of r.players) {
        store.user(id);
        store.run(
          "UPDATE users SET wallet=wallet+? WHERE id=?",
          prize.reward,
          id,
        );
        const p = store.get(
          "SELECT level,xp FROM rpg_players WHERE user_id=?",
          id,
        );
        let level = p.level,
          xp = p.xp + prize.xp;
        while (xp >= level * 100) {
          xp -= level * 100;
          level++;
        }
        store.run(
          "UPDATE rpg_players SET xp=?,level=? WHERE user_id=?",
          xp,
          level,
          id,
        );
      }
      store.run(
        "INSERT INTO guild_raid_history(guild_id,dungeon,result,players,reward,xp,completed) VALUES(?,?,?,?,?,?,?)",
        g.id,
        dungeon,
        "won",
        r.players.length,
        prize.reward,
        prize.xp,
        now,
      );
      store.run("DELETE FROM guild_raids WHERE guild_id=?", g.id);
      return {
        result: "won",
        damage,
        players: r.players.length,
        dungeon,
        reward: prize.reward,
        xp: prize.xp,
      };
    }
    if (r.team <= 0) {
      store.run(
        "INSERT INTO guild_raid_history(guild_id,dungeon,result,players,reward,xp,completed) VALUES(?,?,?,?,?,?,?)",
        g.id,
        dungeon,
        "lost",
        r.players.length,
        0,
        0,
        now,
      );
      store.run("DELETE FROM guild_raids WHERE guild_id=?", g.id);
      return { result: "lost", damage };
    }
    r.turn = (r.turn + 1) % r.players.length;
    if (r.turn === 0) r.round++;
    r.turnStarted = now;
    saveRaid(store, g, r, now);
    return {
      result: "active",
      damage,
      healed,
      incoming,
      boss: r.boss,
      team: r.team,
      next: r.players[r.turn],
      round: r.round,
      ...(prize.cooperation ? { focusReady: !!r.focusReady, focusUsed } : {}),
    };
  });
}
function raidStatus(store, group, user, now = Date.now()) {
  const guild = getMembership(store, group, user);
  if (!guild) throw new RuleError("você não pertence a uma guilda");
  const raid = raidState(store, guild, now);
  if (!raid) throw new RuleError("não há expedição ativa");
  const dungeon = Object.hasOwn(DUNGEONS, raid.dungeon)
    ? raid.dungeon
    : "cisterna";
  return {
    phase: raid.phase,
    dungeon,
    players: raid.players.length,
    ...(raid.phase === "fighting"
      ? {
          boss: raid.boss,
          team: raid.team,
          round: raid.round,
          next: raid.players[raid.turn],
          ...(DUNGEONS[dungeon].cooperation
            ? { focusReady: !!raid.focusReady }
            : {}),
        }
      : {}),
  };
}
function skipRaidTurn(store, group, leader, now = Date.now()) {
  return store.tx(() => {
    const guild = getMembership(store, group, leader);
    if (!guild || guild.leader !== leader)
      throw new RuleError("apenas o líder pode passar o turno");
    const row = store.get(
      "SELECT state,expires FROM guild_raids WHERE guild_id=?",
      guild.id,
    );
    if (!row || row.expires <= now) throw new RuleError("não há combate ativo");
    const raid = JSON.parse(row.state);
    if (raid.phase !== "fighting") throw new RuleError("não há combate ativo");
    const turnStarted = Number.isFinite(raid.turnStarted)
      ? raid.turnStarted
      : row.expires - RAID_LIFE;
    if (now - turnStarted < TURN_WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    raid.turn = (raid.turn + 1) % raid.players.length;
    if (raid.turn === 0) raid.round++;
    raid.turnStarted = now;
    saveRaid(store, guild, raid, now);
    return {
      next: raid.players[raid.turn],
      round: raid.round,
      boss: raid.boss,
      team: raid.team,
    };
  });
}
function endRaid(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const g = getMembership(store, group, user);
    if (!g || g.leader !== user)
      throw new RuleError("apenas o líder pode encerrar");
    const row = store.get(
      "SELECT state FROM guild_raids WHERE guild_id=?",
      g.id,
    );
    if (row) {
      const raid = JSON.parse(row.state);
      if (raid.phase === "fighting")
        store.run(
          "INSERT INTO guild_raid_history(guild_id,dungeon,result,players,reward,xp,completed) VALUES(?,?,?,?,?,?,?)",
          g.id,
          Object.hasOwn(DUNGEONS, raid.dungeon) ? raid.dungeon : "cisterna",
          "cancelled",
          raid.players.length,
          0,
          0,
          now,
        );
    }
    if (!store.run("DELETE FROM guild_raids WHERE guild_id=?", g.id).changes)
      throw new RuleError("não há expedição");
  });
}
module.exports = {
  DUNGEONS,
  getMembership,
  create,
  invite,
  accept,
  declineInvite,
  withdrawInvite,
  leave,
  transferLeadership,
  deposit,
  withdraw,
  openRaid,
  joinRaid,
  startRaid,
  raidTurn,
  raidStatus,
  skipRaidTurn,
  endRaid,
};
