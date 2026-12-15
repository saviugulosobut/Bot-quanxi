"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const story = require("../src/systems/story");

test("histórias preservam escolhas após reinício e isolam pessoas e grupos", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-story-"));
  const file = path.join(dir, "db.sqlite");
  try {
    let s = new Store(file);
    assert.match(story.advance(s, "g1", "a", "", 100).node.title, /sino/);
    assert.match(
      story.advance(s, "g1", "a", "1", 101).node.title,
      /plataforma/,
    );
    story.advance(s, "g1", "b", "", 102);
    story.advance(s, "g2", "a", "", 103);
    assert.throws(() => story.advance(s, "g1", "a", "3", 104), /escolha/);
    s.close();
    s = new Store(file);
    assert.match(story.advance(s, "g1", "a", "", 105).node.title, /plataforma/);
    assert.match(story.advance(s, "g1", "b", "", 105).node.title, /sino/);
    assert.match(story.advance(s, "g2", "a", "", 105).node.title, /sino/);
    story.advance(s, "g1", "a", "1", 106);
    const final = story.advance(s, "g1", "a", "1", 107);
    assert.equal(final.ended, true);
    assert.match(final.node.text, /partitura/i);
    assert.throws(
      () => story.advance(s, "g1", "a", "1", 108),
      /não há história/,
    );
    assert.equal(s.get("SELECT COUNT(*) AS n FROM story_sessions").n, 2);
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("oito rotas distintas terminam sem prêmio e sessões expiram", () => {
  const s = new Store(":memory:");
  const endings = new Set();
  for (let i = 0; i < 8; i++) {
    const user = String(i);
    story.advance(s, "g", user, "", 100);
    for (const shift of [2, 1, 0]) {
      const r = story.advance(s, "g", user, (i >> shift) & 1 ? "2" : "1", 101);
      if (r.ended) endings.add(r.node.text);
    }
  }
  assert.equal(endings.size, 8);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM story_sessions").n, 0);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM users").n, 0);
  story.advance(s, "g", "a", "", 100);
  assert.throws(
    () => story.advance(s, "g", "a", "1", 100 + story.DURATION),
    /não há história/,
  );
  assert.equal(
    story.advance(s, "g", "a", "", 101 + story.DURATION).started,
    true,
  );
  assert.equal(
    story.advance(s, "g", "a", "sair", 102 + story.DURATION).closed,
    true,
  );
  s.close();
});

test("catálogo oferece história e apresenta instruções com o prefixo do grupo", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const s = new Store(":memory:"),
    r = buildRegistry();
  const result = await r
    .get("historia")
    .run({ store: s, chatId: "g", actor: "a", args: [], prefix: "?" });
  assert.match(result, /\?historia 1/);
  assert.match(await r.get("menudiv").run({ prefix: "?" }), /\?historia/);
  s.close();
});
