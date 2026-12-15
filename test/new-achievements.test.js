"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const achievements = require("../src/systems/achievements"),
  rpg = require("../src/systems/rpg"),
  dungeon = require("../src/systems/dungeon"),
  naval = require("../src/systems/group-naval"),
  events = require("../src/systems/events");
const eligible = (s, id, key) =>
  achievements.status(s, id).find((item) => item.key === key)?.eligible;
function nearDungeonWin(store, user) {
  const state = JSON.parse(
    store.get("SELECT state FROM rpg_dungeons WHERE user_id=?", user).state,
  );
  state.enemyHp = 1;
  store.run(
    "UPDATE rpg_dungeons SET state=? WHERE user_id=?",
    JSON.stringify(state),
    user,
  );
}
function setupNaval(store, group, a, b) {
  naval.open(store, group, a);
  naval.join(store, group, b);
  naval.start(store, group, a, Date.now(), (n) => n - 1);
  for (const [id, coord] of [
    [a, "A1"],
    [b, "B1"],
    [a, "A2"],
    [b, "B2"],
  ])
    naval.attack(store, group, id, coord);
}

test("atividades desbloqueiam conquistas uma vez sem inferir vitória naval antiga", () => {
  const store = new Store(":memory:"),
    group = "g@g.us",
    a = "a",
    b = "b";
  try {
    store.run("INSERT INTO game_scores VALUES('old@g.us','legacy',3)");
    assert.equal(eligible(store, "legacy", "navegante"), false);
    assert.equal(eligible(store, a, "faroleiro"), false);
    assert.equal(eligible(store, a, "celebrante"), false);
    rpg.join(store, a, "cacador");
    store.run("UPDATE rpg_players SET level=2 WHERE user_id=?", a);
    dungeon.start(store, a);
    for (let i = 0; i < 3; i++) {
      nearDungeonWin(store, a);
      dungeon.act(store, a, "atacar");
    }
    assert.equal(eligible(store, a, "faroleiro"), true);
    store.run("INSERT INTO game_scores VALUES(?,?,27)", group, b);
    setupNaval(store, group, a, b);
    naval.attack(store, group, a, "A3");
    assert.equal(eligible(store, a, "navegante"), true);
    assert.equal(eligible(store, b, "navegante"), false);
    store.setSetting(group, "event:festival", "on");
    events.claimFestival(store, group, a);
    assert.equal(eligible(store, a, "celebrante"), true);
    assert.equal(achievements.claim(store, a, "faroleiro").reward, 55);
    assert.equal(achievements.claim(store, a, "navegante").reward, 60);
    assert.equal(achievements.claim(store, a, "celebrante").reward, 40);
    assert.equal(store.user(a).wallet, 385);
    assert.throws(() => achievements.claim(store, a, "navegante"), /já/);
    assert.equal(
      achievements.title(store, a, "navegante"),
      "Navegante da Névoa",
    );
    const plan = store
      .all(
        "EXPLAIN QUERY PLAN SELECT 1 FROM mission_claims WHERE user_id=? AND mission=? LIMIT 1",
        a,
        "masmorra_lanternas",
      )
      .map((row) => row.detail)
      .join(" ");
    assert.match(plan, /mission_claims_user_mission/);
  } finally {
    store.close();
  }
});

test("falha ao registrar marco naval reverte vitória e pontos", () => {
  const store = new Store(":memory:");
  try {
    setupNaval(store, "g@g.us", "a", "b");
    store.db.exec(
      "CREATE TRIGGER fail_naval_milestone BEFORE INSERT ON game_milestones BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => naval.attack(store, "g@g.us", "a", "A3"), /synthetic/);
    assert.equal(naval.status(store, "g@g.us").done, false);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.equal(eligible(store, "a", "navegante"), false);
    store.db.exec("DROP TRIGGER fail_naval_milestone");
    assert.equal(naval.attack(store, "g@g.us", "a", "A3").done, true);
    assert.equal(eligible(store, "a", "navegante"), true);
  } finally {
    store.close();
  }
});

test("banco anterior ganha índice e marcos sem perder resgates existentes", () => {
  const dir = fs.mkdtempSync(
      path.join(os.tmpdir(), "quanxi-achievement-migration-"),
    ),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    store.run(
      "INSERT INTO mission_claims VALUES('a','2026-12-01','masmorra_lanternas',1)",
    );
    store.run(
      "INSERT INTO mission_claims VALUES('a','2026-12','festival_nevoa',1)",
    );
    store.run("DROP TABLE game_milestones");
    store.run("DROP INDEX mission_claims_user_mission");
    store.close();
    store = new Store(file);
    assert.equal(eligible(store, "a", "faroleiro"), true);
    assert.equal(eligible(store, "a", "celebrante"), true);
    assert.equal(eligible(store, "a", "navegante"), false);
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='mission_claims_user_mission'",
      ),
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
