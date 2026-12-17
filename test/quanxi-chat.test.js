"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter } = require("../src/core/router");
const { ask } = require("../src/commands/quanxi-chat");

test("chamar a Quanxi pelo nome vira pergunta; conversa comum é ignorada", async () => {
  const store = new Store(":memory:"), registry = new Registry(), asked = [];
  store.setSetting("global", "antispam", "off");
  registry.add({ name: "ia", category: "x", description: "x", run: async (c) => { asked.push(c.text); } });
  const route = createRouter({
    store, registry, client: {}, ownerId: "8@c.us", botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  for (const body of [
    "quanxi bot qual a capital do Japão?", "Quanxi, me dá um conselho",
    "QUANXI quem é tu", "quanxibot oi", "eu gosto da quanxi", "bom dia",
  ])
    await route({ from: "2@c.us", body, mentionedIds: [], getChat: async () => ({ isGroup: false, participants: [] }), reply: async () => {} });
  assert.deepEqual(asked, ["qual a capital do Japão?", "me dá um conselho", "quem é tu"]);
  store.close();
});

test("a chave vai no cabeçalho e a resposta é extraída", async () => {
  let seen;
  const text = await ask("oi", {
    env: { GEMINI_API_KEY: "segredo" },
    call: async (url, options) => {
      seen = { url, options };
      return { candidates: [{ content: { parts: [{ text: "Fala." }] } }] };
    },
  });
  assert.equal(text, "Fala.");
  assert.ok(!seen.url.includes("segredo"));
  assert.equal(seen.options.headers["x-goog-api-key"], "segredo");
});
