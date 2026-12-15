"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const detective = require("../src/systems/detective");

// Solutions are worked out independently from the published clues.
const solutions = ["Sol", "Caio", "Lina", "Ivo", "Yara", "Hugo"];
test("seis novos casos são dedutíveis, retomam após reinício e premiam uma vez", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-deduction-"));
  const file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    const titles = new Set();
    for (let i = 0; i < solutions.length; i++) {
      const item = detective.CASES[12 + i];
      assert.equal(item.solution, solutions[i]);
      assert.equal(item.clues.length, 3);
      assert.match(item.clues[2], new RegExp(solutions[i], "i"));
      titles.add(item.title);
      const group = `g${i}@g.us`;
      detective.open(store, group, "a", 100);
      detective.join(store, group, "b", 101);
      const initial = detective.start(store, group, "a", 102, () => 12 + i);
      assert.equal(initial.title, item.title);
      assert.equal(initial.clues.length, 0);
      assert.ok(!Object.hasOwn(initial, "solution"));
    }
    assert.equal(titles.size, solutions.length);
    store.close();
    store = new Store(file);
    for (let i = 0; i < solutions.length; i++) {
      const group = `g${i}@g.us`;
      let state = detective.status(store, group, 103);
      for (let clue = 0; clue < 3; clue++)
        state = detective.clue(store, group, state.player, 104 + clue).next;
      const result = detective.accuse(
        store,
        group,
        state.player,
        solutions[i],
        107,
      );
      assert.equal(result.won, true);
      assert.equal(result.rewarded, 2);
      assert.equal(
        store.get(
          "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
          group,
        ).n,
        2,
      );
      assert.throws(
        () => detective.accuse(store, group, state.player, solutions[i], 108),
        /não há/,
      );
      assert.equal(
        store.get(
          "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
          group,
        ).n,
        2,
      );
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
