"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const rpg = require("../src/systems/rpg"),
  economy = require("../src/systems/economy"),
  market = require("../src/systems/market");
function setup() {
  const store = new Store(":memory:");
  rpg.join(store, "a", "cacador");
  store.user("a");
  store.run("UPDATE users SET wallet=5000 WHERE id='a'");
  return store;
}
function attributes(store) {
  const player = store.get("SELECT * FROM rpg_players WHERE user_id='a'");
  const armor = store.get(
    "SELECT armor FROM rpg_armor WHERE user_id='a'",
  )?.armor;
  return rpg.attributes(player, null, armor);
}

test("armas favorecem ataque ou habilidade e couraça aumenta defesa", async () => {
  const store = setup();
  try {
    for (const item of [
      "lamina",
      "lanca",
      "catalisador",
      "armadura",
      "couraca",
    ])
      economy.trade(store, "a", item, 1);
    rpg.equip(store, "a", "lamina");
    assert.deepEqual(
      [attributes(store).attackBonus, attributes(store).skillBonus],
      [9, 10],
    );
    rpg.equip(store, "a", "lanca");
    assert.deepEqual(
      [attributes(store).attackBonus, attributes(store).skillBonus],
      [12, 7],
    );
    rpg.equip(store, "a", "catalisador");
    assert.deepEqual(
      [attributes(store).attackBonus, attributes(store).skillBonus],
      [6, 13],
    );
    rpg.equip(store, "a", "couraca");
    assert.equal(attributes(store).defense, 5);
    const registry = buildRegistry(),
      ctx = { store, actor: "a", prefix: "!" };
    assert.match(await registry.get("rpg").run(ctx), /Catalisador do Eco/);
    assert.match(await registry.get("rpg").run(ctx), /Couraça do Sino/);
    assert.match(await registry.get("loja").run(ctx), /lanca:.*\[raro\]/);
    assert.match(
      await registry.get("ajuda").run({ ...ctx, args: ["equipar"] }),
      /lanca/,
    );
  } finally {
    store.close();
  }
});

test("venda, presente e custódia removem somente o equipamento transferido", () => {
  const store = setup();
  try {
    for (const item of [
      "lamina",
      "lanca",
      "catalisador",
      "armadura",
      "couraca",
    ])
      economy.trade(store, "a", item, 1);
    rpg.equip(store, "a", "lanca");
    rpg.equip(store, "a", "couraca");
    economy.trade(store, "a", "lamina", 1, true);
    economy.giveItem(store, "a", "b", "armadura", 1);
    assert.equal(attributes(store).attackBonus, 12);
    assert.equal(attributes(store).defense, 5);
    market.list(store, "g", "a", "catalisador", 1, "sale", 100, 1, 0);
    assert.equal(attributes(store).attackBonus, 12);
    economy.giveItem(store, "a", "b", "lanca", 1);
    assert.equal(attributes(store).attackBonus, 5);
    market.list(store, "g", "a", "couraca", 1, "sale", 100, 1, 0);
    assert.equal(attributes(store).defense, 0);
  } finally {
    store.close();
  }
});

test("falha em anúncio reverte remoção de equipamento", () => {
  const store = setup();
  try {
    economy.trade(store, "a", "lanca", 1);
    rpg.equip(store, "a", "lanca");
    store.db.exec(
      "CREATE TRIGGER fail_listing BEFORE INSERT ON market_listings BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => market.list(store, "g", "a", "lanca", 1, "sale", 100, 1, 0),
      /synthetic/,
    );
    assert.equal(attributes(store).attackBonus, 12);
    assert.equal(
      store.get(
        "SELECT quantity FROM inventory WHERE user_id='a' AND item='lanca'",
      ).quantity,
      1,
    );
  } finally {
    store.close();
  }
});

test("bônus de armas são aplicados aos ataques reais e cópias restantes mantêm o equipamento", () => {
  const store = setup();
  try {
    economy.trade(store, "a", "lanca", 2);
    rpg.equip(store, "a", "lanca");
    economy.giveItem(store, "a", "b", "lanca", 1);
    assert.equal(attributes(store).attackBonus, 12);
    rpg.begin(store, "a", false, () => 0);
    const attack = rpg.turn(store, "a", "atacar", (min) => min);
    assert.equal(attack.damage, 20);
    rpg.flee(store, "a");
    economy.trade(store, "a", "catalisador", 1);
    rpg.equip(store, "a", "catalisador");
    rpg.begin(store, "a", false, () => 0);
    const skill = rpg.turn(store, "a", "habilidade", (min) => min);
    assert.equal(skill.damage, 18);
  } finally {
    store.close();
  }
});

test("desconto da feira não permite lucro imediato ao revender equipamentos", () => {
  const store = setup(),
    group = "g@g.us",
    saturday = Date.parse("2026-12-19T12:00:00Z");
  try {
    store.setSetting(group, "event:economy", "on");
    for (const item of ["lanca", "catalisador", "couraca"]) {
      const paid = economy.trade(store, "a", item, 1, false, {
        group,
        now: saturday,
      });
      const recovered = economy.trade(store, "a", item, 1, true, {
        group,
        now: saturday,
      });
      assert.ok(recovered < paid);
    }
  } finally {
    store.close();
  }
});
