"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const { Store } = require("../src/database/store");

test("todos os nomes e aliases que exigem argumentos recebem orientação antes da execução", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.user("1@c.us");
    store.run("UPDATE users SET vip=1 WHERE id=?", "1@c.us");
    const registry = buildRegistry();
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "1@c.us",
      botId: "2@c.us",
      logger: { info() {}, error() {} },
    });
    const participants = [
      { id: { _serialized: "1@c.us" }, isAdmin: true },
      { id: { _serialized: "2@c.us" }, isAdmin: true },
    ];
    let checked = 0;
    for (const command of registry.commands.values()) {
      if (!command.required) continue;
      for (const name of [command.name, ...(command.aliases || [])]) {
        const group = !command.private;
        let response;
        await route({
          from: group ? "10@g.us" : "1@c.us",
          author: group ? "1@c.us" : undefined,
          body: `!${name}`,
          getChat: async () => ({ isGroup: group, participants }),
          reply: async (text) => {
            response = text;
          },
        });
        assert.match(response, /Faltam argumentos/, name);
        assert.ok(response.includes(`!${command.name}`), name);
        assert.match(response, /Exemplo:/, name);
        checked++;
      }
    }
    assert.ok(checked > 100);
    assert.equal(
      store.db.prepare("SELECT COUNT(*) AS n FROM command_history").get().n,
      0,
    );
  } finally {
    store.close();
  }
});
