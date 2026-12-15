"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("ajuda contextual e argumentos ausentes usam exemplos concretos e prefixo do grupo", async () => {
  const s = new Store(":memory:"),
    registry = buildRegistry();
  s.setSetting("g@g.us", "group:prefix", "?");
  s.setSetting("global", "antispam", "off");
  const replies = [];
  const route = createRouter({
    store: s,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (body) =>
    route({
      from: "g@g.us",
      author: "1@c.us",
      body,
      mentionedIds: [],
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => replies.push(text),
    });
  await send("?leiloar");
  assert.match(replies.pop(), /Exemplo: \?leiloar pocao 1 80 2/);
  await send("?ajuda leiloar");
  const help = replies.pop();
  assert.match(help, /\?leiloar pocao 1 80 2/);
  assert.match(help, /custódia/);
  await send("?ajuda historia");
  assert.match(replies.pop(), /sem argumentos para começar/);
  await send("?ajuda ban");
  assert.match(replies.pop(), /bot administrador/);
  s.close();
});
