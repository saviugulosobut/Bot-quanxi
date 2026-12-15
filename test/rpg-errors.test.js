"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg");

test("falha interna na vitória não expõe erro e mantém combate recuperável", async () => {
  const store = new Store(":memory:");
  const actor = "1@c.us";
  store.setSetting("global", "antispam", "off");
  let response;
  const route = createRouter({
    store,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (body) => {
    response = undefined;
    await route({
      from: actor,
      body,
      getChat: async () => ({ isGroup: false }),
      reply: async (text) => {
        response = text;
      },
    });
    return response;
  };
  try {
    assert.match(await send("!atacar"), /não há combate/);
    rpg.join(store, actor, "cacador");
    rpg.begin(store, actor, false, () => 0);
    store.run("UPDATE rpg_battles SET enemy_hp=1 WHERE user_id=?", actor);
    const battle = store.get(
      "SELECT * FROM rpg_battles WHERE user_id=?",
      actor,
    );
    store.db.exec(
      "CREATE TRIGGER fail_rpg BEFORE UPDATE OF wins ON rpg_players BEGIN SELECT RAISE(ABORT,'private combat detail'); END",
    );
    const failure = await send("!atacar");
    assert.match(failure, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(failure, /private combat detail/);
    assert.deepEqual(
      store.get("SELECT * FROM rpg_battles WHERE user_id=?", actor),
      battle,
    );
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id=?", actor).wins,
      0,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_progress").n, 0);
    assert.equal(store.user(actor).wallet, 0);
    store.db.exec("DROP TRIGGER fail_rpg");
    assert.match(await send("!atacar"), /caiu/);
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id=?", actor).wins,
      1,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_progress").n, 1);
    assert.ok(store.user(actor).wallet > 0);
  } finally {
    store.close();
  }
});
