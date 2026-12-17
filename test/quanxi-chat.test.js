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

test("ela lembra da conversa por pessoa e esquece depois de meia hora", async () => {
  const { remember, recall } = require("../src/commands/quanxi-chat");
  remember("a", "meu nome é Zé", "Tá, Zé.", 1000);
  assert.deepEqual(recall("a", 2000), ["meu nome é Zé", "Tá, Zé."]);
  assert.deepEqual(recall("b", 2000), []);
  assert.deepEqual(recall("a", 1000 + 31 * 60000), []);
  let body;
  await ask("e essa foto?", {
    env: {}, turns: ["oi", "fala"], image: { mimetype: "image/png", data: "eA==" },
    call: async (url, o) => ((body = JSON.parse(o.body)), {}),
  });
  assert.deepEqual(body.contents.map((x) => x.role), ["user", "model", "user"]);
  assert.equal(body.contents[2].parts[1].inlineData.mimeType, "image/png");
});

test("responder a uma fala dela continua a conversa; responder a outra coisa não", async () => {
  const { track } = require("../src/commands/quanxi-chat");
  const store = new Store(":memory:"), registry = new Registry(), asked = [];
  store.setSetting("global", "antispam", "off");
  registry.add({ name: "ia", category: "x", description: "x", run: async (c) => { asked.push(c.text); } });
  const route = createRouter({
    store, registry, client: {}, ownerId: "8@c.us", botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  track({ key: { id: "fala-dela" } });
  for (const [body, quotedId] of [["por quê?", "fala-dela"], ["kkk", "outra"]])
    await route({
      from: "2@c.us", body, quotedId, mentionedIds: [],
      getChat: async () => ({ isGroup: false, participants: [] }), reply: async () => {},
    });
  assert.deepEqual(asked, ["por quê?"]);
  store.close();
});
