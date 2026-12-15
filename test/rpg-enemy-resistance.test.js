"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const rpg = require("../src/systems/rpg");

const enemies = [
  {
    index: 2,
    name: "Sentinela do Espelho",
    resist: "atacar",
    other: "habilidade",
    reward: 55,
    xp: 40,
  },
  {
    index: 3,
    name: "Ouvinte do Subsolo",
    resist: "habilidade",
    other: "atacar",
    reward: 60,
    xp: 40,
  },
];
const fixed = (min) => min;

test("new enemies resist only the announced action and retain their rules across restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rpg-enemies-"));
  let store = new Store(path.join(dir, "test.sqlite"));
  try {
    for (const [i, enemy] of enemies.entries()) {
      const id = `player-${i}`;
      rpg.join(store, id, "cacador");
      const started = rpg.begin(
        store,
        id,
        false,
        () => enemy.index,
        undefined,
        { now: 1000 },
      );
      assert.equal(started.name, enemy.name);
      assert.match(started.hint, new RegExp(enemy.resist));
      assert.ok(started.reward >= 50 && started.reward <= 65);
      assert.ok(started.xp >= 35 && started.xp <= 45);
    }
    store.close();
    store = new Store(path.join(dir, "test.sqlite"));
    for (const [i, enemy] of enemies.entries()) {
      const id = `player-${i}`,
        player = store.get("SELECT * FROM rpg_players WHERE user_id=?", id),
        stats = rpg.attributes(player);
      assert.match(rpg.battleStatus(store, id).hint, new RegExp(enemy.resist));
      const resisted = rpg.turn(store, id, enemy.resist, fixed, 1001);
      const expected =
        enemy.resist === "atacar"
          ? 8 + stats.attackBonus
          : 5 + stats.skillBonus;
      assert.equal(resisted.damage, expected - 3);
      assert.match(resisted.status, /reduziu o dano em 3/);
      const unresisted = rpg.turn(store, id, enemy.other, fixed, 1002);
      assert.equal(
        unresisted.damage,
        enemy.other === "atacar" ? 8 + stats.attackBonus : 5 + stats.skillBonus,
      );
      assert.doesNotMatch(unresisted.status, /resistência/);
      let result = unresisted;
      while (result.result === "continua")
        result = rpg.turn(store, id, "atacar", fixed, 1003);
      assert.equal(result.result, "vitoria");
      assert.equal(result.reward, enemy.reward);
      assert.equal(result.xp, enemy.xp);
      assert.equal(store.user(id).wallet, enemy.reward);
      assert.equal(
        store.get("SELECT wins FROM rpg_players WHERE user_id=?", id).wins,
        1,
      );
      assert.equal(rpg.recentResult(store, id, 1004).enemy, enemy.name);
      assert.throws(
        () => rpg.turn(store, id, "atacar", fixed, 1004),
        /não há combate/,
      );
      assert.equal(store.user(id).wallet, enemy.reward);
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("mission and combat status show the resistance clue, while old enemies remain unchanged", async () => {
  const store = new Store(":memory:"),
    original = crypto.randomInt;
  try {
    rpg.join(store, "a", "cacador");
    const registry = buildRegistry(),
      context = { store, actor: "a", chatId: "g@g.us", prefix: "?", args: [] };
    crypto.randomInt = () => 2;
    const intro = await registry.get("missao").run(context);
    assert.match(intro, /Sentinela do Espelho/);
    assert.match(intro, /atacar causa 3 de dano a menos/);
    assert.match(
      await registry.get("combate").run(context),
      /atacar causa 3 de dano a menos/,
    );
    rpg.flee(store, "a");
    const old = rpg.begin(store, "a", false, () => 0);
    assert.equal(old.name, "Demônio da Névoa");
    const stats = rpg.attributes(
      store.get("SELECT * FROM rpg_players WHERE user_id='a'"),
    );
    const attack = rpg.turn(store, "a", "atacar", fixed);
    assert.equal(attack.damage, 8 + stats.attackBonus);
    assert.doesNotMatch(attack.status, /resistência/);
  } finally {
    crypto.randomInt = original;
    store.close();
  }
});
