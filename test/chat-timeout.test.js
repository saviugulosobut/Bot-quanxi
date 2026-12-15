"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter } = require("../src/core/router");
const { createModeration } = require("../src/core/moderation");
const { lookupChat } = require("../src/core/chat-lookup");

test("conversa que não responde encerra o comando sem executar ação administrativa", async () => {
  const store = new Store(":memory:"),
    registry = new Registry();
  let action = 0,
    response,
    release;
  registry.add({
    name: "teste",
    category: "Grupo",
    permission: "admin",
    description: "Teste",
    run: async () => {
      action++;
    },
  });
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    chatTimeoutMs: 10,
    logger: { info() {}, error() {} },
  });
  try {
    const job = route({
      from: "g@g.us",
      author: "1@c.us",
      body: "!teste",
      getChat: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
      reply: async (text) => {
        response = text;
      },
    });
    const result = await Promise.race([
      job.then(() => "encerrado"),
      new Promise((resolve) => setTimeout(() => resolve("travado"), 100)),
    ]);
    assert.equal(result, "encerrado");
    assert.match(response, /não foi possível verificar esta conversa/i);
    assert.equal(action, 0);
    release({
      isGroup: true,
      participants: [{ id: { _serialized: "1@c.us" }, isAdmin: true }],
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(action, 0);
  } finally {
    store.close();
  }
});

test("moderação não apaga nem encaminha quando a conversa não pode ser verificada", async () => {
  const store = new Store(":memory:");
  let release,
    deleted = 0;
  store.setSetting("g@g.us", "antilink", "on");
  const moderate = createModeration({
    store,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    chatTimeoutMs: 10,
  });
  try {
    const result = await moderate({
      from: "g@g.us",
      author: "1@c.us",
      body: "https://example.com",
      getChat: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
      delete: async () => {
        deleted++;
      },
    });
    assert.equal(result, true);
    assert.equal(deleted, 0);
    release({
      participants: [
        { id: { _serialized: "1@c.us" } },
        { id: { _serialized: "9@c.us" }, isAdmin: true },
      ],
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(deleted, 0);
  } finally {
    store.close();
  }
});

test("consultas pendentes têm limite e recuperam vaga quando terminam", async () => {
  const client = {},
    pending = [];
  const message = {
    getChat: () =>
      new Promise((resolve, reject) => pending.push({ resolve, reject })),
  };
  const jobs = Array.from({ length: 8 + 1024 }, () =>
    lookupChat(client, message, { timeoutMs: 200 }),
  );
  assert.equal(
    (await lookupChat(client, message, { timeoutMs: 10 })).status,
    "busy",
  );
  assert.deepEqual(
    (await Promise.all(jobs)).map((x) => x.status),
    Array(8 + 1024).fill("timeout"),
  );
  assert.equal(pending.length, 8);
  pending[0].reject(Error("late"));
  await new Promise((resolve) => setImmediate(resolve));
  const next = lookupChat(client, message, { timeoutMs: 100 });
  pending[8].resolve({ isGroup: false });
  assert.deepEqual(await next, { status: "ok", chat: { isGroup: false } });
});

test("consulta em espera não inicia após encerramento da conexão", async () => {
  const client = {},
    pending = [];
  const message = {
    getChat: () => new Promise((resolve) => pending.push(resolve)),
  };
  const jobs = Array.from({ length: 8 }, () =>
    lookupChat(client, message, { timeoutMs: 100 }),
  );
  let active = true,
    started = 0;
  const queued = lookupChat(
    client,
    {
      getChat: () => {
        started++;
        return {};
      },
    },
    { timeoutMs: 100, isActive: () => active },
  );
  active = false;
  pending[0]({ isGroup: false });
  assert.equal((await queued).status, "stopped");
  assert.equal(started, 0);
  pending.slice(1).forEach((resolve) => resolve({ isGroup: false }));
  await Promise.all(jobs);
});

test("falha síncrona não bloqueia consultas futuras", async () => {
  const client = {};
  for (let i = 0; i < 10; i++)
    assert.equal(
      (
        await lookupChat(
          client,
          {
            getChat() {
              throw Error("offline");
            },
          },
          { timeoutMs: 10 },
        )
      ).status,
      "failed",
    );
  assert.equal(
    (
      await lookupChat(
        client,
        { getChat: () => ({ isGroup: false }) },
        { timeoutMs: 10 },
      )
    ).status,
    "ok",
  );
});
