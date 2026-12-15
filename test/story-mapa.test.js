"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const story = require("../src/systems/story");

test("all eight routes lead to distinct recoverable endings without rewards", () => {
  const store = new Store(":memory:");
  const endings = new Set();
  try {
    for (let i = 0; i < 8; i++) {
      const user = String(i);
      assert.match(
        story.advance(store, "g", user, "mapa", 100).book,
        /mapa das janelas/,
      );
      let result;
      for (const bit of [2, 1, 0])
        result = story.advance(
          store,
          "g",
          user,
          (i >> bit) & 1 ? "2" : "1",
          101 + 2 - bit,
        );
      assert.equal(result.ended, true);
      endings.add(result.node.text);
      assert.equal(
        story.recentEnding(store, "g", user, 104).node.text,
        result.node.text,
      );
      assert.equal(story.recentEnding(store, "other", user, 104), null);
    }
    assert.equal(endings.size, 8);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM story_sessions").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM users").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    store.close();
  }
});

test("the new book preserves existing sessions, resumes after restart and expires", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story-map-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    story.advance(store, "g", "a", "farol", 100);
    assert.throws(
      () => story.advance(store, "g", "a", "mapa", 101),
      /história ativa/,
    );
    assert.match(story.advance(store, "g", "a", "", 102).book, /carta/);
    story.advance(store, "g", "a", "sair", 103);
    story.advance(store, "g", "a", "mapa", 104);
    assert.match(story.advance(store, "g", "a", "2", 105).node.title, /cais/);
    story.advance(store, "g", "b", "", 106);
    store.close();
    store = new Store(file);
    assert.match(story.advance(store, "g", "a", "", 107).node.title, /cais/);
    assert.match(story.advance(store, "g", "b", "", 107).book, /sino/);
    assert.throws(
      () => story.advance(store, "g", "a", "farol", 108),
      /história ativa/,
    );
    assert.throws(
      () => story.advance(store, "g", "a", "1", 105 + story.DURATION),
      /não há história/,
    );
    assert.match(
      story.advance(store, "g", "a", "mapa", 106 + story.DURATION).book,
      /mapa das janelas/,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("catalog, help and recent ending use the current prefix and correct book", async () => {
  const store = new Store(":memory:");
  try {
    const reg = buildRegistry();
    const c = { store, chatId: "g", actor: "a", prefix: "?", args: [] };
    assert.match(await reg.get("historias").run(c), /\?historia mapa/);
    assert.match(
      await reg.get("historia").run({ ...c, args: ["mapa"] }),
      /mapa das janelas/i,
    );
    assert.match(
      await reg.get("historia").run({ ...c, args: ["mapa"] }),
      /história ativa/,
    );
    for (const choice of ["1", "1", "1"])
      await reg.get("historia").run({ ...c, args: [choice] });
    assert.match(
      await reg.get("finalhistoria").run(c),
      /FINAL · O mapa das janelas apagadas/,
    );
    assert.match(
      await reg.get("ajuda").run({ ...c, args: ["historia"] }),
      /mapa/,
    );
    assert.match(
      await reg.get("menudiv").run({ prefix: "?", language: "en" }),
      /\?historia \[farol\|mapa\|radio\|1\|2\|sair\]/,
    );
    assert.match(
      await reg.get("finalhistoria").run({ ...c, args: ["apagar"] }),
      /removido/,
    );
    assert.match(await reg.get("finalhistoria").run(c), /não há final/i);
  } finally {
    store.close();
  }
});
