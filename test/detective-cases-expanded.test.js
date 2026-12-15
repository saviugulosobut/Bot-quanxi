"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const detective = require("../src/systems/detective");

const cases = [
  ["A fita do bonde", "Bruno"],
  ["O envelope da torre", "Íris"],
  ["A bússola do jardim", "Davi"],
  ["A cortina azul", "Gabi"],
  ["A chave do armário de música", "Joel"],
  ["A caixa do telhado", "Luna"],
];

test("new cooperative cases keep their clues and correct outcomes after restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "detective-cases-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  const now = Date.UTC(2026, 11, 15);
  try {
    for (const [i, [title]] of cases.entries()) {
      const group = `g${i}@g.us`;
      detective.open(store, group, "a", now);
      detective.join(store, group, "b", now + 1);
      const opening = detective.start(store, group, "a", now + 2, (max) => {
        assert.ok(i + 6 < max);
        return i + 6;
      });
      assert.equal(opening.title, title);
      assert.equal(opening.clues.length, 0);
      assert.ok(!Object.hasOwn(opening, "solution"));
      detective.clue(store, group, "a", now + 3);
    }
    store.close();
    store = new Store(file);
    for (const [i, [title, solution]] of cases.entries()) {
      const group = `g${i}@g.us`;
      const resumed = detective.status(store, group, now + 4);
      assert.equal(resumed.title, title);
      assert.equal(resumed.clues.length, 1);
      detective.clue(store, group, "b", now + 5);
      const third = detective.clue(store, group, "a", now + 6);
      assert.match(third.text, new RegExp(solution, "i"));
      const result = detective.accuse(
        store,
        group,
        "b",
        solution.normalize("NFD").replace(/\p{M}/gu, ""),
        now + 7,
      );
      assert.equal(result.won, true);
      assert.equal(result.answer, solution);
      assert.equal(result.rewarded, 2);
      assert.equal(
        detective.status(store, group, now + 8).ending,
        result.ending,
      );
      assert.throws(
        () => detective.accuse(store, group, "b", solution, now + 9),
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
