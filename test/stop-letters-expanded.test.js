"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const stop = require("../src/systems/group-stop");
const rounds = {
  b: [
    ["baleia", "banana", "branco"],
    ["búfalo", "bacuri", "bege"],
  ],
  c: [
    ["cachorro", "caju", "cinza"],
    ["coruja", "cereja", "coral"],
  ],
  l: [
    ["leão", "laranja", "lilás"],
    ["lobo", "limão", "lima"],
  ],
};
const fold = (text) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

test("new Stop letters offer distinct valid choices and finish once after restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stop-letters-"));
  let store = new Store(path.join(dir, "test.sqlite"));
  try {
    const codes = {};
    for (const [letter, answers] of Object.entries(rounds)) {
      for (const category of ["animal", "fruta", "cor"]) {
        const words = stop.DICTIONARY[letter][category].map(fold);
        assert.ok(words.length >= 3);
        assert.equal(new Set(words).size, words.length);
        assert.ok(words.every((word) => word.startsWith(letter)));
      }
      stop.open(store, letter, "a", 0);
      stop.join(store, letter, "b", 1);
      const index = Object.keys(stop.DICTIONARY).indexOf(letter);
      const round = stop.start(store, letter, "a", 2, () => index);
      assert.equal(round.letter, letter);
      codes[letter] = round.code;
      assert.equal(answers.length, 2);
    }
    store.close();
    store = new Store(path.join(dir, "test.sqlite"));
    for (const [letter, answers] of Object.entries(rounds)) {
      for (const [i, words] of answers.entries())
        stop.submit(
          store,
          i ? "b" : "a",
          codes[letter],
          words.map((x) => x.toUpperCase()),
          3 + i,
        );
      const result = stop.finish(store, letter, "b", 5);
      assert.deepEqual(
        result.results.map((x) => x.points),
        [6, 6],
      );
      assert.equal(
        store.get(
          "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
          letter,
        ).n,
        12,
      );
      assert.throws(() => stop.finish(store, letter, "a", 6), /não há/);
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Stop word list and usage expose all supported letters in both languages", async () => {
  const reg = buildRegistry();
  for (const letter of Object.keys(rounds)) {
    const text = await reg
      .get("stoplista")
      .run({ args: [letter], prefix: "?", language: "en" });
    assert.match(text, /Fruit:.*Color:/s);
    for (const words of rounds[letter])
      for (const word of words) assert.ok(text.includes(word));
  }
  assert.match(
    await reg
      .get("stoplista")
      .run({ args: ["z"], prefix: "!", language: "pt" }),
    /a, b, c, l, m ou p/,
  );
  assert.match(
    await reg
      .get("stoplista")
      .run({ args: ["z"], prefix: "!", language: "en" }),
    /a, b, c, l, m or p/,
  );
  assert.equal(reg.get("stoplista").usage, "a|b|c|l|m|p");
});
