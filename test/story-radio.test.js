"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const story = require("../src/systems/story");

test("a rádio oferece dezesseis finais distintos e recuperáveis sem prêmios", () => {
  const store = new Store(":memory:"),
    endings = new Set();
  try {
    for (let i = 0; i < 16; i++) {
      const actor = String(i);
      assert.match(
        story.advance(store, "g", actor, "radio", 100).book,
        /rádio/i,
      );
      let result;
      for (const bit of [3, 2, 1, 0])
        result = story.advance(
          store,
          "g",
          actor,
          (i >> bit) & 1 ? "2" : "1",
          104 - bit,
        );
      assert.equal(result.ended, true);
      endings.add(result.node.text);
      assert.equal(
        story.recentEnding(store, "g", actor, 105).node.text,
        result.node.text,
      );
      assert.equal(story.recentEnding(store, "outro", actor, 105), null);
    }
    assert.equal(endings.size, 16);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM story_sessions").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM users").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    store.close();
  }
});

test("rádio preserva sessões antigas, retoma após reinício e expira por conversa", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story-radio-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    story.advance(store, "g", "a", "mapa", 100);
    assert.throws(
      () => story.advance(store, "g", "a", "radio", 101),
      /história ativa/,
    );
    story.advance(store, "h", "a", "radio", 102);
    const scene = story.advance(store, "h", "a", "2", 103).node.title;
    store.close();
    store = new Store(file);
    assert.equal(story.advance(store, "h", "a", "", 104).node.title, scene);
    assert.match(story.advance(store, "g", "a", "", 104).book, /mapa/i);
    assert.throws(
      () => story.advance(store, "h", "a", "1", 103 + story.DURATION),
      /não há história/,
    );
    assert.match(
      story.advance(store, "h", "a", "radio", 104 + story.DURATION).book,
      /rádio/i,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("catálogo, ajuda e menu mostram a nova história e preservam as anteriores", async () => {
  const store = new Store(":memory:");
  try {
    const reg = buildRegistry(),
      c = { store, chatId: "g", actor: "a", prefix: "?", args: [] };
    const catalog = await reg.get("historias").run(c);
    for (const command of [
      "?historia",
      "?historia farol",
      "?historia mapa",
      "?historia radio",
    ])
      assert.ok(catalog.includes(command));
    assert.match(
      await reg.get("historia").run({ ...c, args: ["radio"] }),
      /rádio/i,
    );
    for (const choice of ["1", "1", "1", "1"])
      await reg.get("historia").run({ ...c, args: [choice] });
    assert.match(await reg.get("finalhistoria").run(c), /FINAL · .*rádio/i);
    assert.match(
      await reg.get("ajuda").run({ ...c, args: ["historia"] }),
      /radio/,
    );
    assert.match(
      await reg.get("menudiv").run({ prefix: "?", language: "en" }),
      /historia \[farol\|mapa\|radio\|1\|2\|sair\]/,
    );
  } finally {
    store.close();
  }
});
