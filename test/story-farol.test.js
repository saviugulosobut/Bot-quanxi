"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const story = require("../src/systems/story");

test("nova história preserva progresso e não substitui uma aventura ativa", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-story-farol-")),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    assert.match(
      story.advance(store, "g", "a", "farol", 1).node.title,
      /carta/,
    );
    assert.throws(() => story.advance(store, "g", "a", "farol", 2), /ativa/);
    assert.match(story.advance(store, "g", "a", "1", 3).node.title, /chegadas/);
    story.advance(store, "g", "b", "", 3);
    store.close();
    store = new Store(file);
    assert.match(story.advance(store, "g", "a", "", 4).node.title, /chegadas/);
    assert.match(story.advance(store, "g", "b", "", 4).node.title, /sino/);
    assert.match(story.advance(store, "other", "a", "", 4).node.title, /sino/);
    assert.equal(story.advance(store, "g", "a", "sair", 5).closed, true);
    assert.match(
      story.advance(store, "g", "a", "farol", 6).node.title,
      /carta/,
    );
    assert.throws(
      () => story.advance(store, "g", "a", "1", 6 + story.DURATION),
      /não há/,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("oito finais da segunda história são distintos e não concedem recompensas", () => {
  const store = new Store(":memory:"),
    endings = new Set();
  try {
    for (let i = 0; i < 8; i++) {
      const user = String(i);
      story.advance(store, "g", user, "farol", 100);
      for (const bit of [2, 1, 0]) {
        const result = story.advance(
          store,
          "g",
          user,
          (i >> bit) & 1 ? "2" : "1",
          101,
        );
        if (result.ended) {
          endings.add(result.node.text);
          assert.match(result.book, /carta/);
        }
      }
    }
    assert.equal(endings.size, 8);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM story_sessions").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM users").n, 0);
  } finally {
    store.close();
  }
});

test("catálogo e final usam nome e prefixo corretos", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const store = new Store(":memory:"),
    reg = buildRegistry();
  const c = { store, chatId: "g", actor: "a", prefix: "?", args: [] };
  try {
    assert.match(await reg.get("historias").run(c), /\?historia farol/);
    assert.match(
      await reg.get("historia").run({ ...c, args: ["farol"] }),
      /carta que chegou amanhã/i,
    );
    await reg.get("historia").run({ ...c, args: ["1"] });
    await reg.get("historia").run({ ...c, args: ["1"] });
    assert.match(
      await reg.get("historia").run({ ...c, args: ["1"] }),
      /FINAL · A carta que chegou amanhã/,
    );
    assert.match(await reg.get("menudiv").run({ prefix: "?" }), /\?historias/);
    assert.match(
      await reg.get("menudiv").run({ prefix: "?", language: "en" }),
      /\?historia \[farol\|mapa\|radio\|1\|2\|sair\]/,
    );
  } finally {
    store.close();
  }
});
