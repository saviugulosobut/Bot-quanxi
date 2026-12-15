"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const rpg = require("../src/systems/rpg");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("estado mostra combate e efeitos, inclusive partidas antigas sem estado adicional", () => {
  const s = new Store(":memory:");
  try {
    rpg.join(s, "1@c.us", "cacador");
    rpg.begin(s, "1@c.us", false, () => 0);
    rpg.turn(s, "1@c.us", "talento", (min) => min);
    s.run(
      "UPDATE rpg_combat_state SET bleed=2,focus=1 WHERE user_id=?",
      "1@c.us",
    );
    const status = rpg.battleStatus(s, "1@c.us");
    assert.equal(status.rounds, 1);
    assert.equal(status.bleed, 2);
    assert.equal(status.focused, true);
    assert.equal(status.talentWait, 2);
    assert.ok(status.playerHp < status.maxHp);
    s.run("DELETE FROM rpg_combat_state WHERE user_id=?", "1@c.us");
    s.run("DELETE FROM rpg_talent_state WHERE user_id=?", "1@c.us");
    const legacy = rpg.battleStatus(s, "1@c.us");
    assert.equal(legacy.rounds, 0);
    assert.equal(legacy.talentWait, 0);
    assert.equal(legacy.bleed, 0);
  } finally {
    s.close();
  }
});

test("fuga limpa apenas o próprio combate sem prêmio, progresso ou consumo de itens", () => {
  const s = new Store(":memory:"),
    actor = "1@c.us",
    other = "2@c.us";
  try {
    for (const id of [actor, other]) {
      rpg.join(s, id, "cacador");
      s.user(id);
      rpg.begin(s, id, false, () => 0);
    }
    s.run("INSERT INTO inventory VALUES(?,?,?)", actor, "pocao", 2);
    rpg.turn(s, actor, "talento", (min) => min);
    const before = s.get(
      "SELECT level,xp,wins FROM rpg_players WHERE user_id=?",
      actor,
    );
    rpg.flee(s, actor);
    for (const table of [
      "rpg_battles",
      "rpg_combat_state",
      "rpg_battle_bonus",
      "rpg_talent_state",
    ])
      assert.equal(
        s.get(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id=?`, actor).n,
        0,
      );
    assert.deepEqual(
      s.get("SELECT level,xp,wins FROM rpg_players WHERE user_id=?", actor),
      before,
    );
    assert.equal(s.user(actor).wallet, 0);
    assert.equal(
      s.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'",
        actor,
      ).quantity,
      2,
    );
    assert.ok(s.get("SELECT user_id FROM rpg_battles WHERE user_id=?", other));
    assert.throws(() => rpg.flee(s, actor), /não há combate/);
    rpg.begin(s, actor, false, () => 0);
    const fresh = rpg.battleStatus(s, actor);
    assert.equal(fresh.playerHp, fresh.maxHp);
  } finally {
    s.close();
  }
});

test("falha durante fuga reverte todas as exclusões", () => {
  const s = new Store(":memory:");
  try {
    rpg.join(s, "a", "cacador");
    rpg.begin(s, "a", false, () => 0);
    s.db.exec(
      "CREATE TRIGGER fail_flee BEFORE DELETE ON rpg_combat_state BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => rpg.flee(s, "a"), /synthetic/);
    for (const table of [
      "rpg_battles",
      "rpg_combat_state",
      "rpg_battle_bonus",
      "rpg_talent_state",
    ])
      assert.equal(
        s.get(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id='a'`).n,
        1,
      );
  } finally {
    s.close();
  }
});

test("comandos retomam e encerram somente a partida da pessoa pelo roteador", async () => {
  const s = new Store(":memory:"),
    actor = "1@c.us",
    registry = buildRegistry(),
    responses = [];
  s.setSetting("global", "antispam", "off");
  rpg.join(s, actor, "cacador");
  rpg.begin(s, actor, false, () => 0);
  const route = createRouter({
    store: s,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = (who, body) =>
    route({
      from: "g@g.us",
      author: who,
      body,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => responses.push(text),
    });
  try {
    await send(actor, "!combate");
    assert.match(responses.at(-1), /COMBATE ATUAL/);
    await send("2@c.us", "!fugir");
    assert.match(responses.at(-1), /não há combate/);
    assert.ok(s.get("SELECT user_id FROM rpg_battles WHERE user_id=?", actor));
    await send(actor, "!fugir");
    assert.match(responses.at(-1), /sem recompensa/);
    assert.match(
      await registry.get("menurpg").run({ prefix: "!" }),
      /!combate/,
    );
  } finally {
    s.close();
  }
});
