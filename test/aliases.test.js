"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("todos os aliases registrados passam pelo roteador e respondem ao uso sem argumentos", async () => {
  const registry = buildRegistry(),
    errors = [];
  const oldFetch = global.fetch;
  global.fetch = async () => {
    throw Error("network disabled in test");
  };
  let count = 0;
  try {
    for (const command of registry.commands.values())
      for (const alias of command.aliases || []) {
        count++;
        assert.equal(registry.get(alias), command);
        const store = new Store(":memory:"),
          responses = [],
          logged = [];
        const owner = "1@c.us",
          bot = "9@c.us";
        const chat = {
          isGroup: !command.private,
          participants: [owner, bot].map((id) => ({
            id: { _serialized: id },
            isAdmin: true,
          })),
          getInviteCode: async () => "synthetic",
        };
        const client = {
          sendMessage: async (...args) => responses.push(args),
          getContactLidAndPhone: async () => [],
        };
        const route = createRouter({
          store,
          registry,
          client,
          ownerId: owner,
          botId: bot,
          backupDir: "/tmp/quanxi-alias-audit",
          lifecycle: { restart() {}, shutdown() {} },
          logger: {
            info() {},
            error(e) {
              logged.push(e);
            },
          },
        });
        try {
          await route({
            from: command.private ? owner : "g@g.us",
            author: command.private ? undefined : owner,
            body: "!" + alias,
            mentionedIds: [],
            getChat: async () => chat,
            reply: async (text) => responses.push(text),
          });
          if (logged.length || !responses.length)
            errors.push({ alias, logged, responses: responses.length });
        } catch (e) {
          errors.push({ alias, exception: e.message });
        } finally {
          store.close();
        }
      }
    assert.ok(count >= 40);
    assert.deepEqual(errors, []);
  } finally {
    global.fetch = oldFetch;
  }
});
