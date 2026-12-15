"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("lista global de VIPs fica no privado e é dividida em páginas", async () => {
  const store = new Store(":memory:");
  for (let n = 1; n <= 25; n++) {
    const id = `${100 + n}@c.us`;
    store.user(id);
    store.run("UPDATE users SET vip=1 WHERE id=?", id);
  }
  store.setSetting("owners", "102@c.us", "on");
  let tick = Date.now();
  const route = createRouter({
    client: {},
    store,
    registry: buildRegistry(),
    ownerId: "101@c.us",
    botId: "999@c.us",
    now: () => (tick += 2000),
    logger: { info() {}, error() {} },
  });
  async function send(body, group = false) {
    let reply;
    await route({
      from: group ? "1@g.us" : "101@c.us",
      author: group ? "101@c.us" : undefined,
      body,
      getChat: async () => ({ isGroup: group, participants: [] }),
      reply: async (value) => {
        reply = value;
      },
    });
    return reply;
  }
  assert.match(await send("!listvip", true), /conversa privada/);
  const first = await send("!listvip");
  assert.match(first, /página 1/);
  assert.match(first, /!listvip 2/);
  assert.doesNotMatch(first, /101|102/);
  assert.equal((first.match(/Proprietário/g) || []).length, 2);
  const second = await send("!listvip 2");
  assert.match(second, /página 2/);
  assert.match(second, /125/);
  assert.doesNotMatch(second, /Próxima/);
  assert.match(await send("!listvip 0"), /página/);
  store.close();
});
