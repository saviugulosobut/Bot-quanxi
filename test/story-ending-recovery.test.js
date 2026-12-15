"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const story = require("../src/systems/story");

test("final perdido é consultável após reinício sem expor outra pessoa", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-story-ending-")),
    file = path.join(dir, "db.sqlite"),
    actor = "1@c.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    story.advance(store, actor, actor, "farol");
    story.advance(store, actor, actor, "1");
    story.advance(store, actor, actor, "1");
    const registry = buildRegistry();
    let route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let text,
      calls = 0;
    await route({
      from: actor,
      body: "!historia 1",
      getChat: async () => ({ isGroup: false }),
      reply: async (value) => {
        if (calls++ === 0) throw Error("network");
        text = value;
      },
    });
    assert.match(text, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, body) {
      let response;
      await route({
        from,
        body,
        getChat: async () => ({ isGroup: false }),
        reply: async (value) => {
          response = value;
        },
      });
      return response;
    }
    assert.match(
      await send(actor, "!finalhistoria"),
      /FINAL · A carta que chegou amanhã/,
    );
    assert.match(await send("2@c.us", "!finalhistoria"), /não há final/i);
    assert.match(await send(actor, "!finalhistoria apagar"), /removido/);
    assert.match(await send(actor, "!finalhistoria"), /não há final/i);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resultados de histórias expiram, são isolados por chat e substituídos ao recomeçar", () => {
  const store = new Store(":memory:");
  try {
    story.advance(store, "g", "a", "", 100);
    for (const choice of ["1", "1", "1"])
      story.advance(store, "g", "a", choice, 101);
    assert.match(story.recentEnding(store, "g", "a", 102).book, /sino/);
    assert.equal(story.recentEnding(store, "other", "a", 102), null);
    assert.equal(story.recentEnding(store, "g", "other", 102), null);
    assert.equal(
      story.recentEnding(store, "g", "a", 101 + story.DURATION),
      null,
    );
    story.advance(store, "g", "a", "farol", 103);
    assert.equal(story.recentEnding(store, "g", "a", 104), null);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM users").n, 0);
  } finally {
    store.close();
  }
});

test("falhas ao salvar o final ou iniciar outra história preservam a página e o resultado", () => {
  const store = new Store(":memory:");
  try {
    story.advance(store, "g", "a", "", 1);
    story.advance(store, "g", "a", "1", 2);
    story.advance(store, "g", "a", "1", 3);
    store.db.exec(
      "CREATE TRIGGER fail_story_end BEFORE INSERT ON story_endings BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => story.advance(store, "g", "a", "1", 4), /synthetic/);
    assert.match(
      story.advance(store, "g", "a", "", 5).node.title,
      /Partituras/,
    );
    assert.equal(story.recentEnding(store, "g", "a", 5), null);
    store.db.exec("DROP TRIGGER fail_story_end");
    assert.equal(story.advance(store, "g", "a", "1", 6).ended, true);
    store.db.exec(
      "CREATE TRIGGER fail_story_start BEFORE INSERT ON story_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => story.advance(store, "g", "a", "farol", 7),
      /synthetic/,
    );
    assert.match(story.recentEnding(store, "g", "a", 8).book, /sino/);
  } finally {
    store.close();
  }
});

test("banco anterior recebe tabela de finais sem perder página atual", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-story-migration-")),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    story.advance(store, "g", "a", "", 1);
    story.advance(store, "g", "a", "1", 2);
    store.run("DROP TABLE story_endings");
    store.close();
    store = new Store(file);
    assert.match(
      story.advance(store, "g", "a", "", 3).node.title,
      /plataforma/,
    );
    assert.equal(story.recentEnding(store, "g", "a", 3), null);
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='story_endings_expires'",
      ),
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
