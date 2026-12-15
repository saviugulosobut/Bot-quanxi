"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter, phoneId } = require("../src/core/router");

test("conversa privada usa remetente da conversa e ignora autor de grupo", async () => {
  const store = new Store(":memory:");
  const registry = new Registry();
  let invoked = 0;
  registry.add({
    name: "owneronly",
    category: "Dono",
    description: "Teste",
    permission: "dono",
    run: async () => {
      invoked++;
      return "ok";
    },
  });
  const route = createRouter({
    client: {},
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  let result;
  await route({
    from: "2@c.us",
    author: "1@c.us",
    body: "!owneronly",
    getChat: async () => ({ isGroup: false }),
    reply: async (value) => {
      result = value;
    },
  });
  assert.equal(invoked, 0);
  assert.match(result, /proprietário/);
  await route({
    from: "1@c.us",
    author: "2@c.us",
    body: "!owneronly",
    getChat: async () => ({ isGroup: false }),
    reply: async (value) => {
      result = value;
    },
  });
  assert.equal(invoked, 1);
  assert.equal(result, "ok");
  store.close();
});

test("identidade LID divergente e tipo de conversa inconsistente são recusados", async () => {
  const wrong = {
    getContactLidAndPhone: async () => [{ lid: "2@lid", pn: "1@c.us" }],
  };
  assert.equal(await phoneId(wrong, "3@lid"), null);
  assert.equal(
    await phoneId(
      { getContactLidAndPhone: async () => [{ pn: "1@c.us" }] },
      "3@lid",
    ),
    null,
  );
  const right = {
    getContactLidAndPhone: async () => [{ lid: "3@lid", pn: "1@c.us" }],
  };
  assert.equal(await phoneId(right, "3@lid"), "1@c.us");
  const store = new Store(":memory:");
  const registry = new Registry();
  let invoked = 0;
  registry.add({
    name: "owneronly",
    category: "Dono",
    description: "Teste",
    permission: "dono",
    private: true,
    run: async () => {
      invoked++;
    },
  });
  const route = createRouter({
    client: {},
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  let result;
  await route({
    from: "7@g.us",
    author: "1@c.us",
    body: "!owneronly",
    getChat: async () => ({ isGroup: false }),
    reply: async (value) => {
      result = value;
    },
  });
  assert.equal(invoked, 0);
  assert.match(result, /verificar esta conversa/);
  store.close();
});
