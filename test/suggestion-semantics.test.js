"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Registry } = require("../src/core/registry");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const { Store } = require("../src/database/store");

test("sugestões toleram erro em categorias e palavras da descrição", () => {
  const registry = buildRegistry();
  assert.deepEqual(registry.suggest("youutube"), [
    "play",
    "yt",
    "ytsearch",
    "ytinfo",
    "menuyt",
  ]);
  assert.ok(registry.suggest("economai").includes("saldo"));
  assert.ok(registry.suggest("jogoss").includes("jokenpo"));
  assert.deepEqual(registry.suggest("aventurra"), ["aventura"]);
  assert.deepEqual(registry.suggest("a".repeat(80)), []);

  const small = new Registry();
  small.add({
    name: "vigia",
    category: "Aventura",
    description: "Explora a montanha",
    run() {},
  });
  assert.deepEqual(small.suggest("montanhha"), ["vigia"]);
  small.add({
    name: "abrigo",
    category: "Aventura",
    description: "Descanso na montanha",
    run() {},
  });
  assert.deepEqual(small.suggest("montanhha"), ["vigia", "abrigo"]);
});

test("roteador apresenta sugestões sem alterar o prefixo do grupo", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("10@g.us", "group:prefix", "?");
    let response;
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "1@c.us",
      botId: "2@c.us",
    });
    await route({
      from: "10@g.us",
      author: "3@c.us",
      body: "?youutube",
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => {
        response = text;
      },
    });
    assert.match(response, /COMANDO NÃO ENCONTRADO/);
    assert.match(response, /\?ytsearch/);
    assert.match(response, /\?menuyt/);
  } finally {
    store.close();
  }
});
