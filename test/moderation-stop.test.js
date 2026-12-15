"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { createModeration } = require("../src/core/moderation");

function fixture(client = {}) {
  const store = new Store(":memory:");
  store.setSetting("g@g.us", "antilink", "on");
  let active = true;
  const moderate = createModeration({ store, client, ownerId: "8@c.us", botId: "9@c.us", isActive: () => active });
  const participants = [{ id: { _serialized: "1@c.us" } }, { id: { _serialized: "9@c.us" }, isAdmin: true }];
  const message = { from: "g@g.us", author: "1@c.us", body: "https://example.com", getChat: async () => ({ participants }), delete: async () => {} };
  return { store, moderate, message, participants, stop: () => { active = false; store.close(); } };
}

test("moderação para após resolução tardia de identidade", async () => {
  let resolveLid, accessedChat = false;
  const f = fixture({ getContactLidAndPhone: () => new Promise((resolve) => { resolveLid = resolve; }) });
  f.message.author = "1@lid";
  f.message.getChat = async () => { accessedChat = true; return { participants: f.participants }; };
  const job = f.moderate(f.message);
  f.stop();
  resolveLid([{ lid: "1@lid", pn: "1@c.us" }]);
  assert.equal(await job, true);
  assert.equal(accessedChat, false);
});

test("moderação não apaga mensagem após conversa retornar tarde", async () => {
  let resolveChat, deleted = false;
  const f = fixture();
  f.message.getChat = () => new Promise((resolve) => { resolveChat = resolve; });
  f.message.delete = async () => { deleted = true; };
  const job = f.moderate(f.message);
  await new Promise((resolve) => setImmediate(resolve));
  f.stop();
  resolveChat({ participants: f.participants });
  assert.equal(await job, true);
  assert.equal(deleted, false);
});

test("exclusão iniciada antes da parada pode terminar sem acessar banco fechado", async () => {
  let resolveDelete;
  const f = fixture();
  f.message.delete = () => new Promise((resolve) => { resolveDelete = resolve; });
  const job = f.moderate(f.message);
  await new Promise((resolve) => setImmediate(resolve));
  f.stop();
  resolveDelete();
  assert.equal(await job, true);
});
