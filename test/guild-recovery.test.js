"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg");
const guild = require("../src/systems/guilds");

function setup() {
  const s = new Store(":memory:");
  for (const id of ["111@c.us", "222@c.us", "333@c.us", "444@c.us"])
    rpg.join(s, id, "cacador");
  guild.create(s, "g@g.us", "111@c.us", "Aurora", 0);
  guild.invite(s, "g@g.us", "111@c.us", "222@c.us", 0);
  guild.accept(s, "g@g.us", "222@c.us", 1);
  guild.create(s, "g@g.us", "333@c.us", "Sombra", 0);
  guild.invite(s, "g@g.us", "333@c.us", "444@c.us", 0);
  guild.accept(s, "g@g.us", "444@c.us", 1);
  return s;
}

test("consulta e passagem de turno isolam guildas e preservam vida e intervalos", () => {
  const s = setup(),
    group = "g@g.us",
    a = "111@c.us",
    b = "222@c.us",
    x = "333@c.us";
  try {
    assert.throws(() => guild.raidStatus(s, group, a, 2), /não há expedição/);
    guild.openRaid(s, group, a, 3, "jardim");
    guild.joinRaid(s, group, b, 4);
    guild.openRaid(s, group, x, 3, "estacao");
    assert.deepEqual(guild.raidStatus(s, group, a, 5), {
      phase: "joining",
      dungeon: "jardim",
      players: 2,
    });
    assert.equal(guild.raidStatus(s, group, x, 5).dungeon, "estacao");
    guild.startRaid(s, group, a, 6);
    const before = guild.raidStatus(s, group, a, 7);
    assert.equal(before.next, a);
    assert.throws(() => guild.skipRaidTurn(s, group, b, 120006), /líder/);
    assert.throws(
      () => guild.skipRaidTurn(s, group, a, 120005),
      /dois minutos/,
    );
    s.db.exec(
      "CREATE TRIGGER fail_skip BEFORE UPDATE ON guild_raids BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => guild.skipRaidTurn(s, group, a, 120006), /synthetic/);
    assert.deepEqual(guild.raidStatus(s, group, a, 120006), before);
    s.db.exec("DROP TRIGGER fail_skip");
    const after = guild.skipRaidTurn(s, group, a, 120006);
    assert.equal(after.next, b);
    assert.equal(after.boss, before.boss);
    assert.equal(after.team, before.team);
    assert.equal(
      s.get(
        "SELECT until FROM cooldowns WHERE user_id=? AND action='guildraid'",
        a,
      ).until,
      86400006,
    );
    assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_raid_history").n, 0);
    assert.equal(guild.raidStatus(s, group, x, 120006).phase, "joining");
    assert.throws(
      () => guild.raidStatus(s, group, a, 120006 + 900000),
      /não há expedição/,
    );
  } finally {
    s.close();
  }
});

test("expedição antiga sem horário mantém espera antes de passar turno", () => {
  const s = setup(),
    group = "g@g.us",
    a = "111@c.us",
    b = "222@c.us";
  try {
    guild.openRaid(s, group, a, 100);
    guild.joinRaid(s, group, b, 100);
    guild.startRaid(s, group, a, 100);
    const row = s.get("SELECT * FROM guild_raids");
    const state = JSON.parse(row.state);
    delete state.turnStarted;
    delete state.dungeon;
    s.run(
      "UPDATE guild_raids SET state=? WHERE guild_id=?",
      JSON.stringify(state),
      row.guild_id,
    );
    assert.equal(guild.raidStatus(s, group, a, 101).dungeon, "cisterna");
    assert.throws(
      () => guild.skipRaidTurn(s, group, a, 120099),
      /dois minutos/,
    );
    assert.equal(guild.skipRaidTurn(s, group, a, 120100).next, b);
  } finally {
    s.close();
  }
});

test("consulta recupera próximo turno após falha de resposta e protege dono", async () => {
  const s = setup(),
    group = "g@g.us",
    owner = "111@c.us",
    other = "222@c.us";
  s.setSetting("global", "antispam", "off");
  guild.openRaid(s, group, owner);
  guild.joinRaid(s, group, other);
  guild.startRaid(s, group, owner);
  const participants = [owner, other].map((id) => ({
    id: { _serialized: id },
  }));
  const route = createRouter({
    store: s,
    registry: buildRegistry(),
    client: {},
    ownerId: owner,
    botId: "999@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, body, failFirst = false) => {
    let response,
      calls = 0;
    await route({
      from: group,
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (failFirst && calls++ === 0) throw Error("network");
        response = text;
      },
    });
    return response;
  };
  try {
    const initial = await send(other, "!expedicaoatual");
    assert.match(initial, /Próximo turno: Integrante/);
    assert.doesNotMatch(initial, /111/);
    assert.match(
      await send(owner, "!turno atacar", true),
      /Não foi possível confirmar/,
    );
    const recovered = await send(other, "!expedicaoatual");
    assert.match(recovered, /Próximo turno: @222/);
    assert.match(await send(owner, "!passarexpedicao"), /aguarde dois minutos/);
    assert.equal(guild.raidStatus(s, group, owner).next, other);
  } finally {
    s.close();
  }
});
