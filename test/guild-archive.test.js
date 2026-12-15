"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg");
const guild = require("../src/systems/guilds");

function prepare(store, now = 100) {
  for (const id of ["1@c.us", "2@c.us"]) rpg.join(store, id, "cacador");
  guild.create(store, "g@g.us", "1@c.us", "Vigias", now);
  guild.invite(store, "g@g.us", "1@c.us", "2@c.us", now);
  guild.accept(store, "g@g.us", "2@c.us", now + 1);
  guild.openRaid(store, "g@g.us", "1@c.us", now + 2, "arquivo");
  guild.joinRaid(store, "g@g.us", "2@c.us", now + 3);
  guild.startRaid(store, "g@g.us", "1@c.us", now + 4);
}
const minimum = (min) => min;

test("arquivo prepara bônus cooperativo, preserva após reinício e aplica uma vez", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-archive-"));
  const file = path.join(dir, "state.sqlite");
  let store = new Store(file);
  try {
    prepare(store);
    const guard = guild.raidTurn(
      store,
      "g@g.us",
      "1@c.us",
      "proteger",
      105,
      minimum,
    );
    assert.equal(guard.damage, 4);
    assert.equal(guard.focusReady, true);
    store.close();
    store = new Store(file);
    assert.equal(
      guild.raidStatus(store, "g@g.us", "2@c.us", 106).focusReady,
      true,
    );
    store.run("INSERT INTO inventory VALUES(?,?,?)", "2@c.us", "pocao", 1);
    const heal = guild.raidTurn(
      store,
      "g@g.us",
      "2@c.us",
      "curar",
      107,
      minimum,
    );
    assert.equal(heal.focusReady, true);
    const hit = guild.raidTurn(
      store,
      "g@g.us",
      "1@c.us",
      "atacar",
      108,
      minimum,
    );
    assert.equal(hit.damage, 18);
    assert.equal(hit.focusUsed, true);
    assert.equal(hit.focusReady, false);
    const next = guild.raidTurn(
      store,
      "g@g.us",
      "2@c.us",
      "atacar",
      109,
      minimum,
    );
    assert.equal(next.damage, 12);
    assert.equal(next.focusUsed, false);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("bônus não acumula, sobrevive a turno passado e reverte em falha de gravação", () => {
  const store = new Store(":memory:");
  try {
    prepare(store);
    guild.raidTurn(store, "g@g.us", "1@c.us", "proteger", 105, minimum);
    guild.raidTurn(store, "g@g.us", "2@c.us", "proteger", 106, minimum);
    const before = store.get("SELECT state FROM guild_raids").state;
    store.db.exec(
      "CREATE TRIGGER fail_archive BEFORE UPDATE ON guild_raids BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => guild.raidTurn(store, "g@g.us", "1@c.us", "atacar", 107, minimum),
      /synthetic/,
    );
    assert.equal(store.get("SELECT state FROM guild_raids").state, before);
    store.db.exec("DROP TRIGGER fail_archive");
    guild.skipRaidTurn(store, "g@g.us", "1@c.us", 120106);
    const hit = guild.raidTurn(
      store,
      "g@g.us",
      "2@c.us",
      "atacar",
      120107,
      minimum,
    );
    assert.equal(hit.damage, 18);
    assert.equal(hit.focusReady, false);
  } finally {
    store.close();
  }
});

test("falha na premiação reverte toda a vitória e preserva o bônus para nova tentativa", () => {
  const store = new Store(":memory:");
  try {
    prepare(store);
    store.user("1@c.us");
    store.user("2@c.us");
    guild.raidTurn(store, "g@g.us", "1@c.us", "proteger", 105, minimum);
    const state = JSON.parse(store.get("SELECT state FROM guild_raids").state);
    state.boss = 1;
    store.run("UPDATE guild_raids SET state=?", JSON.stringify(state));
    const before = store.get("SELECT state FROM guild_raids").state;
    store.db.exec(
      "CREATE TRIGGER fail_prize BEFORE UPDATE OF wallet ON users WHEN OLD.id='2@c.us' BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => guild.raidTurn(store, "g@g.us", "2@c.us", "atacar", 106, minimum),
      /synthetic/,
    );
    assert.equal(store.user("1@c.us").wallet, 0);
    assert.equal(store.user("2@c.us").wallet, 0);
    assert.equal(store.get("SELECT state FROM guild_raids").state, before);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM guild_raid_history").n,
      0,
    );
    store.db.exec("DROP TRIGGER fail_prize");
    assert.equal(
      guild.raidTurn(store, "g@g.us", "2@c.us", "atacar", 107, minimum).result,
      "won",
    );
    assert.equal(store.user("1@c.us").wallet, 70);
    assert.equal(store.user("2@c.us").wallet, 70);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM guild_raid_history").n,
      1,
    );
  } finally {
    store.close();
  }
});

test("rota pelo roteador explica coordenação e registra vitória uma só vez", async () => {
  const store = new Store(":memory:");
  const group = "g@g.us",
    a = "1@c.us",
    b = "2@c.us";
  try {
    for (const id of [a, b]) rpg.join(store, id, "cacador");
    guild.create(store, group, a, "Vigias");
    guild.invite(store, group, a, b);
    guild.accept(store, group, b);
    store.setSetting("global", "antispam", "off");
    const participants = [a, b].map((id) => ({ id: { _serialized: id } }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const send = async (actor, body) => {
      let response;
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    };
    assert.match(await send(a, "!expedicao arquivo"), /Arquivo do Eclipse/);
    assert.match(await send(b, "!entraexpedicao"), /entrou/);
    assert.match(
      await send(a, "!iniciaexpedicao"),
      /proteger.*próximo ataque/i,
    );
    assert.match(await send(a, "!turno proteger"), /bônus.*próximo ataque/i);
    assert.match(await send(b, "!expedicaoatual"), /bônus preparado/i);
    const state = JSON.parse(store.get("SELECT state FROM guild_raids").state);
    state.boss = 1;
    store.run("UPDATE guild_raids SET state=?", JSON.stringify(state));
    assert.match(
      await send(b, "!turno atacar"),
      /vitória.*70 lâminas e 45 XP/i,
    );
    assert.equal(store.user(a).wallet, 70);
    assert.equal(store.user(b).wallet, 70);
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM guild_raid_history WHERE dungeon='arquivo' AND result='won'",
      ).n,
      1,
    );
    assert.match(await send(b, "!turno atacar"), /não há combate/);
    assert.equal(store.user(a).wallet, 70);
    assert.match(
      await send(a, "!historicoexpedicao"),
      /Arquivo do Eclipse.*vitória/,
    );
  } finally {
    store.close();
  }
});
