"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("comandos de grupo com argumentos ausentes respondem sem falha interna", async () => {
  const registry = buildRegistry();
  const categories = new Set([
    "Geral",
    "Economia",
    "RPG",
    "Jogos",
    "Grupo",
    "Amor",
    "Diversão",
    "VIP",
  ]);
  const commands = [...registry.commands.values()].filter(
    (c) =>
      categories.has(c.category) &&
      c.usage &&
      !c.usage.startsWith("[") &&
      !c.private &&
      c.permission !== "dono",
  );
  assert.ok(commands.length >= 70);
  const failures = [];
  for (const cmd of commands) {
    const store = new Store(":memory:");
    const errors = [],
      replies = [];
    const participants = ["1@c.us", "9@c.us"].map((id) => ({
      id: { _serialized: id },
      isAdmin: true,
    }));
    const chat = { isGroup: true, participants };
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error: (e) => errors.push(e) },
    });
    try {
      await route({
        body: "!" + cmd.name,
        from: "1@g.us",
        author: "1@c.us",
        mentionedIds: [],
        getChat: async () => chat,
        reply: async (text) => replies.push(text),
      });
      if (errors.length || !replies.length)
        failures.push({ command: cmd.name, errors, replies: replies.length });
    } catch (e) {
      failures.push({
        command: cmd.name,
        exception: e.name + ": " + e.message,
      });
    } finally {
      store.close();
    }
  }
  assert.deepEqual(failures, []);
});
