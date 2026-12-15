"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const rpg = require("../src/systems/rpg");
const { buildRegistry } = require("../src/core/build-registry");

for (const role of Object.keys(rpg.CLASSES)) {
  test(`talento de ${role} tem efeito próprio e exige duas ações entre usos`, () => {
    const s = new Store(":memory:");
    rpg.join(s, "a", role);
    s.run("UPDATE rpg_players SET level=3 WHERE user_id=?", "a");
    rpg.begin(s, "a", true, () => 0);
    const hp = s.get(
      "SELECT player_hp FROM rpg_battles WHERE user_id=?",
      "a",
    ).player_hp;
    s.run(
      "UPDATE rpg_battles SET enemy_hp=500,enemy_attack=3,player_hp=? WHERE user_id=?",
      hp - 20,
      "a",
    );
    const first = rpg.turn(s, "a", "talento", (min) => min);
    assert.equal(first.result, "continua");
    assert.match(first.status, new RegExp(rpg.TALENTS[role].name));
    assert.ok(first.damage > 0);
    if (role === "hibrido") assert.match(first.status, /Recuperação: 10 HP/);
    const before = s.get("SELECT * FROM rpg_battles WHERE user_id=?", "a");
    assert.throws(() => rpg.turn(s, "a", "talento", (min) => min), /2 turno/);
    assert.deepEqual(
      s.get("SELECT * FROM rpg_battles WHERE user_id=?", "a"),
      before,
    );
    rpg.turn(s, "a", "atacar", (min) => min);
    assert.throws(() => rpg.turn(s, "a", "talento", (min) => min), /1 turno/);
    rpg.turn(s, "a", "atacar", (min) => min);
    const second = rpg.turn(s, "a", "talento", (min) => min);
    assert.equal(second.result, "continua");
    if (role === "especial") {
      assert.match(second.status, /sangramento foi interrompido/);
      assert.equal(
        s.get("SELECT bleed FROM rpg_combat_state WHERE user_id=?", "a").bleed,
        0,
      );
    }
    s.close();
  });
}

test("talento funciona em batalha antiga e não persiste após vitória ou derrota", () => {
  const s = new Store(":memory:");
  rpg.join(s, "a", "cacador");
  rpg.begin(s, "a", false, () => 0);
  s.run("DELETE FROM rpg_talent_state WHERE user_id=?", "a");
  s.run("UPDATE rpg_battles SET enemy_hp=1 WHERE user_id=?", "a");
  const win = rpg.turn(s, "a", "talento", (min) => min);
  assert.equal(win.result, "vitoria");
  assert.match(win.status, /Mira da Vigília/);
  assert.equal(
    s.get("SELECT 1 FROM rpg_talent_state WHERE user_id=?", "a"),
    undefined,
  );
  rpg.begin(s, "a", false, () => 0);
  s.run(
    "UPDATE rpg_battles SET enemy_hp=500,player_hp=1,enemy_attack=10 WHERE user_id=?",
    "a",
  );
  const loss = rpg.turn(s, "a", "talento", (min) => min);
  assert.equal(loss.result, "derrota");
  assert.equal(
    s.get("SELECT 1 FROM rpg_talent_state WHERE user_id=?", "a"),
    undefined,
  );
  s.close();
});

test("talentos são explicados e habilidade anterior preserva seu dano", async () => {
  const s = new Store(":memory:");
  rpg.join(s, "a", "cacador");
  const reg = buildRegistry();
  const profile = await reg
    .get("rpg")
    .run({ store: s, actor: "a", prefix: "!" });
  assert.match(profile, /Mira da Vigília/);
  assert.match(profile, /duas ações entre usos/);
  const classes = await reg.get("classes").run({});
  for (const skill of Object.values(rpg.TALENTS))
    assert.ok(classes.includes(skill.name));
  assert.match(await reg.get("menurpg").run({ prefix: "!" }), /!talento/);
  rpg.begin(s, "a", false, () => 0);
  assert.equal(rpg.turn(s, "a", "habilidade", (min) => min).damage, 11);
  s.close();
});

test("proteções de classe reduzem o dano recebido no turno de talento", () => {
  for (const [role, expectedIncoming] of [
    ["assassino", 5],
    ["especial", 4],
  ]) {
    const s = new Store(":memory:");
    rpg.join(s, "a", role);
    rpg.begin(s, "a", false, () => 0);
    s.run(
      "UPDATE rpg_battles SET enemy_hp=500,enemy_attack=10 WHERE user_id=?",
      "a",
    );
    const result = rpg.turn(s, "a", "talento", (min) => min);
    assert.equal(result.incoming, expectedIncoming, role);
    s.close();
  }
});
