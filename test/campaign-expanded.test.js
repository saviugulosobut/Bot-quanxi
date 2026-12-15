"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const rpg = require("../src/systems/rpg");
const achievements = require("../src/systems/achievements");

test("novos capítulos exigem sequência e nível, concedem progresso e conquista uma vez", () => {
  const s = new Store(":memory:");
  rpg.join(s, "a", "espadachim");
  s.user("a");
  s.setSetting("a", "campaign:torre", "on");
  s.run("UPDATE rpg_players SET level=4 WHERE user_id=?", "a");
  assert.throws(
    () => rpg.begin(s, "a", false, undefined, "farol"),
    /bloqueada/,
  );
  s.run("UPDATE rpg_players SET level=7 WHERE user_id=?", "a");
  assert.throws(
    () => rpg.begin(s, "a", false, undefined, "subsolo"),
    /bloqueada/,
  );
  assert.throws(
    () => achievements.claim(s, "a", "horizonte"),
    /não foi alcançada/,
  );
  s.run("INSERT INTO inventory VALUES(?,?,?)", "a", "pocao", 20);
  for (const chapter of ["farol", "subsolo", "horizonte"]) {
    const enemy = rpg.begin(s, "a", false, undefined, chapter);
    assert.equal(enemy.name, rpg.REGIONS[chapter].enemy.name);
    assert.equal(s.setting("a", "campaign:" + chapter), "");
    let result;
    for (let i = 0; i < 40; i++) {
      const battle = s.get(
        "SELECT player_hp FROM rpg_battles WHERE user_id=?",
        "a",
      );
      result = rpg.turn(
        s,
        "a",
        battle.player_hp < 50 ? "curar" : "atacar",
        (min) => min,
      );
      if (result.result !== "continua") break;
    }
    assert.equal(result.result, "vitoria", chapter);
    assert.equal(result.chapter, chapter);
    assert.equal(s.setting("a", "campaign:" + chapter), "on");
  }
  assert.equal(s.user("a").wallet, 290 + 350 + 430);
  assert.equal(achievements.claim(s, "a", "horizonte").reward, 100);
  assert.throws(
    () => achievements.claim(s, "a", "horizonte"),
    /já foi resgatada/,
  );
  s.close();
});

test("mapa apresenta as novas regiões sem perder a campanha anterior", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const s = new Store(":memory:");
  rpg.join(s, "a", "cacador");
  const r = buildRegistry();
  const map = await r
    .get("campanha")
    .run({ store: s, actor: "a", prefix: "!" });
  for (const name of [
    "Docas de Vidro",
    "Torre do Último Sino",
    "Farol da Maré Cega",
    "Arquivo Submerso",
    "Jardim do Horizonte",
  ])
    assert.ok(map.includes(name), name);
  assert.match(r.get("explorar").usage, /horizonte/);
  s.close();
});
