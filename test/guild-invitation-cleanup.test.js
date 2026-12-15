"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const rpg = require("../src/systems/rpg");
const guild = require("../src/systems/guilds");

test("convites vencidos são limpos em lotes e falha reverte limpeza", () => {
  const s = new Store(":memory:"), group = "g@g.us", now = 100000000;
  try {
    for (const id of ["a", "b", "c"]) rpg.join(s, id, "cacador");
    const guildId = guild.create(s, group, "a", "Aurora", 0);
    guild.invite(s, group, "a", "b", 0);
    s.tx(() => {
      for (let i = 0; i < 250; i++)
        s.run("INSERT INTO guild_invites VALUES(?,?,?,?)", guildId, group, `old-${i}`, 1000 + i);
      s.run("INSERT INTO guild_invites VALUES(?,?,?,?)", guildId, group, "valid", now + 1000);
    });
    s.db.exec("CREATE TRIGGER fail_guild_invite BEFORE INSERT ON guild_invites BEGIN SELECT RAISE(ABORT,'synthetic'); END");
    assert.throws(() => guild.invite(s, group, "a", "b", now), /synthetic/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE expires<=?", now).n, 251);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE user_id='b'").n, 1);
    s.db.exec("DROP TRIGGER fail_guild_invite");
    guild.invite(s, group, "a", "b", now);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE expires<=?", now).n, 150);
    assert.ok(s.get("SELECT 1 FROM guild_invites WHERE user_id='valid' AND expires>?", now));
    assert.ok(s.get("SELECT 1 FROM guild_invites WHERE user_id='b' AND expires>?", now));
    guild.invite(s, group, "a", "c", now + 1);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE expires<=?", now + 1).n, 50);
    assert.ok(s.get("SELECT 1 FROM guild_invites WHERE user_id='valid' AND expires>?", now + 1));
    assert.ok(s.get("SELECT name FROM sqlite_master WHERE type='index' AND name='guild_invites_expires'"));
    const plan = s.all("EXPLAIN QUERY PLAN SELECT rowid FROM guild_invites WHERE expires<=? ORDER BY expires LIMIT 100", now).map((row) => row.detail).join(" ");
    assert.match(plan, /guild_invites_expires/);
  } finally { s.close(); }
});
