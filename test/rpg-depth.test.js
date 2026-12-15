"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const rpg = require("../src/systems/rpg");
const economy = require("../src/systems/economy");
const market = require("../src/systems/market");
function setup() {
  const s = new Store(":memory:");
  rpg.join(s, "a", "cacador");
  s.user("a");
  s.run("UPDATE users SET wallet=1000 WHERE id='a'");
  economy.trade(s, "a", "armadura", 1);
  return s;
}
test("escolha de origem funciona após equipar armadura e só ocorre fora de combate", () => {
  const s = setup();
  rpg.equip(s, "a", "armadura");
  rpg.chooseOrigin(s, "a", "guardiao");
  assert.equal(
    s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "a").armor,
    "armadura",
  );
  assert.throws(() => rpg.chooseOrigin(s, "a", "humano"), /já foi escolhida/);
  rpg.begin(s, "a", false, () => 0);
  assert.throws(() => rpg.chooseOrigin(s, "a", "humano"), /fora de combate/);
  s.close();
});
test("vender ou anunciar último colete remove bônus de defesa", () => {
  const s = setup();
  rpg.equip(s, "a", "armadura");
  economy.trade(s, "a", "armadura", 1, true);
  assert.equal(
    s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "a"),
    undefined,
  );
  economy.trade(s, "a", "armadura", 1);
  rpg.equip(s, "a", "armadura");
  market.list(s, "g", "a", "armadura", 1, "sale", 100, 1, 0);
  assert.equal(
    s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "a"),
    undefined,
  );
  s.close();
});
test("foco e defesa funcionam e efeitos não sobrevivem ao combate", () => {
  const s = setup();
  rpg.chooseOrigin(s, "a", "guardiao");
  rpg.equip(s, "a", "armadura");
  rpg.begin(s, "a", false, () => 0);
  const fixed = (min) => min;
  const defense = rpg.turn(s, "a", "defender", fixed);
  assert.equal(defense.incoming, 1);
  rpg.turn(s, "a", "foco", fixed);
  assert.throws(() => rpg.turn(s, "a", "foco", fixed), /concentrado/);
  const hit = rpg.turn(s, "a", "atacar", fixed);
  assert.equal(hit.damage, 18);
  assert.equal(
    s.get("SELECT focus FROM rpg_combat_state WHERE user_id=?", "a").focus,
    0,
  );
  let result = hit;
  while (result.result === "continua")
    result = rpg.turn(s, "a", "atacar", fixed);
  assert.equal(result.result, "vitoria");
  assert.equal(
    s.get("SELECT * FROM rpg_combat_state WHERE user_id=?", "a"),
    undefined,
  );
  s.close();
});

test("perfil mostra origem, equipamento e atributos usados pelo combate", async () => {
  const s = setup();
  const reg = require("../src/core/build-registry").buildRegistry();
  const c = { store: s, actor: "a", prefix: "!" };
  assert.match(await reg.get("rpg").run(c), /Origem: não escolhida/);
  assert.equal(
    s.get("SELECT * FROM rpg_traits WHERE user_id=?", "a"),
    undefined,
  );
  rpg.chooseOrigin(s, "a", "guardiao");
  rpg.equip(s, "a", "armadura");
  const profile = await reg.get("rpg").run(c);
  assert.match(profile, /Origem: Guardião/);
  assert.match(profile, /Colete da Vigília/);
  assert.match(profile, /Vida máxima: 82 · Defesa: 4/);
  assert.match(profile, /Bônus de ataque: \+4 · Bônus de habilidade: \+5/);
  rpg.begin(s, "a", false, () => 0);
  const hit = rpg.turn(s, "a", "atacar", (min) => min);
  assert.equal(hit.damage, 12);
  assert.equal(hit.incoming, 1);
  s.close();
});

test("poção não é consumida com vida cheia e permanece disponível para curar dano", () => {
  const s = setup();
  economy.trade(s, "a", "pocao", 1);
  rpg.begin(s, "a", false, () => 0);
  const before = s.get("SELECT * FROM rpg_battles WHERE user_id=?", "a");
  assert.throws(
    () => rpg.turn(s, "a", "curar", (min) => min),
    /vida já está cheia/,
  );
  assert.equal(
    s.get("SELECT quantity FROM inventory WHERE user_id='a' AND item='pocao'")
      .quantity,
    1,
  );
  assert.deepEqual(
    s.get("SELECT * FROM rpg_battles WHERE user_id=?", "a"),
    before,
  );
  rpg.turn(s, "a", "atacar", (min) => min);
  assert.equal(rpg.turn(s, "a", "curar", (min) => min).result, "continua");
  assert.equal(
    s.get("SELECT quantity FROM inventory WHERE user_id='a' AND item='pocao'")
      .quantity,
    0,
  );
  s.close();
});

test("ações inválidas não aplicam sangramento nem encerram o combate", () => {
  const s = setup();
  rpg.begin(s, "a", false, () => 0);
  s.run("UPDATE rpg_battles SET player_hp=2 WHERE user_id=?", "a");
  s.run("UPDATE rpg_combat_state SET bleed=1,focus=1 WHERE user_id=?", "a");
  const battle = s.get("SELECT * FROM rpg_battles WHERE user_id=?", "a");
  const state = s.get("SELECT * FROM rpg_combat_state WHERE user_id=?", "a");
  assert.throws(() => rpg.turn(s, "a", "curar", (min) => min), /poção/);
  assert.throws(() => rpg.turn(s, "a", "antidoto", (min) => min), /antídoto/);
  assert.throws(() => rpg.turn(s, "a", "foco", (min) => min), /concentrado/);
  assert.throws(
    () => rpg.turn(s, "a", "inexistente", (min) => min),
    /inválida/,
  );
  assert.deepEqual(
    s.get("SELECT * FROM rpg_battles WHERE user_id=?", "a"),
    battle,
  );
  assert.deepEqual(
    s.get("SELECT * FROM rpg_combat_state WHERE user_id=?", "a"),
    state,
  );
  assert.equal(rpg.turn(s, "a", "atacar", (min) => min).result, "derrota");
  s.close();
});
