"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter } = require("../src/core/router");

test("erro após ação informa resultado incerto em inglês sem repetir a operação", async () => {
  const store = new Store(":memory:");
  const registry = new Registry();
  let executions = 0;
  registry.add({ name: "sample", category: "Geral", description: "teste", run: async () => { executions++; throw Error("transport"); } });
  store.setSetting("g@g.us", "group:language", "en");
  store.setSetting("global", "antispam", "off");
  const responses = [], errors = [];
  const route = createRouter({ store, registry, client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error(e) { errors.push(e); } } });
  const message = { id: { _serialized: "test-id" }, from: "g@g.us", author: "1@c.us", body: "!sample", getChat: async () => ({ isGroup: true, participants: [] }), reply: async (text) => responses.push(text) };
  try {
    await route(message);
    await route(message);
    assert.equal(executions, 1);
    assert.match(responses[0], /could not confirm the result/i);
    assert.match(responses[0], /check the current state before repeating/i);
    assert.equal(errors.length, 1);
  } finally { store.close(); }
});
