"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { createRouter } = require("../src/core/router");
const { buildRegistry } = require("../src/core/build-registry");

test("revogação só é confirmada quando WhatsApp devolve novo código", async () => {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  const replies = [];
  let response, calls = 0;
  const chat = { isGroup: true, participants: [
    { id: { _serialized: "1@c.us" }, isAdmin: true },
    { id: { _serialized: "9@c.us" }, isAdmin: true },
  ], revokeInvite: async () => { calls++; return response; } };
  const route = createRouter({ store, registry: buildRegistry(), client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error() {} } });
  const send = (body) => route({ from: "g@g.us", author: "1@c.us", body, getChat: async () => chat, reply: async (text) => replies.push(text) });
  try {
    await send("!resetlink");
    assert.match(replies.at(-1), /confirmar/);
    await send("!confirmar");
    assert.match(replies.at(-1), /não confirmou o resultado/);
    assert.equal(calls, 1);
    response = "synthetic-new-code";
    await send("!resetlink");
    await send("!confirmar");
    assert.match(replies.at(-1), /Convite revogado/);
    assert.doesNotMatch(replies.at(-1), /synthetic-new-code/);
    assert.equal(calls, 2);
  } finally { store.close(); }
});
