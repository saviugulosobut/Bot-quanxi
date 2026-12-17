"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("menu secreto só responde ao dono e não aparece no catálogo", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry();
  store.setSetting("global", "antispam", "off");
  const out = [];
  const client = { sendMessage: async (id, media, o) => out.push(o.caption) };
  const route = createRouter({
    store,
    registry,
    client,
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = (from) =>
    route({
      from,
      body: "!???",
      mentionedIds: [],
      getChat: async () => ({ isGroup: false, participants: [] }),
      reply: async (text) => out.push(text),
    });
  await send("2@c.us");
  assert.deepEqual(out, []);
  await send("8@c.us");
  assert.equal(out.length, 1);
  assert.match(out[0], /SÓ NÓS DOIS/);
  assert.doesNotMatch(registry.menu(null, "!"), /!\?\?\?/);
  assert.ok(registry.suggest("???").every((n) => n !== "???"));
  store.close();
});
