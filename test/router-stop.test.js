"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter } = require("../src/core/router");

function setup({ client = {}, run = async () => "ok", category = "Geral" } = {}) {
  const store = new Store(":memory:"), registry = new Registry();
  store.setSetting("global", "antispam", "off");
  registry.add({ name: "teste", category, description: "teste", run });
  let active = true;
  const replies = [], errors = [];
  const route = createRouter({ store, registry, client, ownerId: "8@c.us", botId: "9@c.us", isActive: () => active, logger: { info() {}, error(e) { errors.push(e); } } });
  const message = (author, getChat = async () => ({ isGroup: true, participants: [] })) => ({
    from: "g@g.us", author, body: "!teste", getChat,
    reply: async (text) => replies.push(text),
  });
  return { store, route, message, replies, errors, stop: () => { active = false; store.close(); } };
}

test("tarefas de mídia aguardando não iniciam depois da parada", async () => {
  let started = 0;
  const release = [];
  const f = setup({ category: "Figurinhas", run: () => { started++; return new Promise((resolve) => release.push(resolve)); } });
  const jobs = [f.route(f.message("1@c.us")), f.route(f.message("2@c.us")), f.route(f.message("3@c.us"))];
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(started, 2);
  f.stop();
  for (const resolve of release) resolve("concluído");
  await Promise.all(jobs);
  assert.equal(started, 2);
  assert.deepEqual(f.replies, []);
  assert.deepEqual(f.errors, []);
});

test("retorno tardio da identidade não acessa banco fechado", async () => {
  let resolveLid;
  const client = { getContactLidAndPhone: () => new Promise((resolve) => { resolveLid = resolve; }) };
  const f = setup({ client });
  const job = f.route(f.message("1@lid"));
  f.stop();
  resolveLid([{ lid: "1@lid", pn: "1@c.us" }]);
  await job;
  assert.deepEqual(f.replies, []);
  assert.deepEqual(f.errors, []);
});

test("retorno tardio da conversa não acessa banco fechado", async () => {
  let resolveChat;
  const f = setup({ category: "Utilidades" });
  const job = f.route(f.message("1@c.us", () => new Promise((resolve) => { resolveChat = resolve; })));
  await new Promise((resolve) => setImmediate(resolve));
  f.stop();
  resolveChat({ isGroup: true, participants: [] });
  await job;
  assert.deepEqual(f.replies, []);
  assert.deepEqual(f.errors, []);
});

test("alvo resolvido após parada não inicia alteração do comando", async () => {
  let resolveLid, mutated = false;
  const client = { getContactLidAndPhone: () => new Promise((resolve) => { resolveLid = resolve; }) };
  const f = setup({ client, run: async (c) => { await c.target(); mutated = true; c.store.user("2@c.us"); } });
  const msg = f.message("1@c.us");
  msg.mentionedIds = ["2@lid"];
  const job = f.route(msg);
  await new Promise((resolve) => setImmediate(resolve));
  f.stop();
  resolveLid([{ lid: "2@lid", pn: "2@c.us" }]);
  await job;
  assert.equal(mutated, false);
  assert.deepEqual(f.replies, []);
  assert.deepEqual(f.errors, []);
});
