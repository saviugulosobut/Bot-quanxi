"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("crime fictício recusa texto extra antes de alterar saldo ou intervalo", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.user("1@c.us");
    store.run("UPDATE users SET wallet=100 WHERE id=?", "1@c.us");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const send = async (body) => {
      let response;
      await route({
        from: "1@c.us",
        body,
        getChat: async () => ({ isGroup: false }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    };
    assert.match(await send("!crime não"), /Use !crime/);
    assert.equal(store.user("1@c.us").wallet, 100);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM cooldowns WHERE action='crime'").n,
      0,
    );
    assert.match(await send("!crime"), /operação fictícia/);
    assert.ok([60, 180].includes(store.user("1@c.us").wallet));
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM cooldowns WHERE action='crime'").n,
      1,
    );
    const wallet = store.user("1@c.us").wallet;
    assert.match(await send("!crime"), /aguarde/);
    assert.equal(store.user("1@c.us").wallet, wallet);
  } finally {
    store.close();
  }
});
