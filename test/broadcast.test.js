"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { createBroadcaster } = require("../src/systems/broadcast");
const { createRouter } = require("../src/core/router");
const { buildRegistry } = require("../src/core/build-registry");

test("comunicado percorre mais de 20 grupos, respeita cancelamento e registra falha", async () => {
  const store = new Store(":memory:");
  for (let n = 1; n <= 25; n++)
    store.setSetting(`${String(n).padStart(2, "0")}@g.us`, "broadcast", "on");
  store.setSetting("outro@g.us", "broadcast", "off");
  const sent = [];
  const client = {
    sendMessage: async (id, text) => {
      sent.push(id);
      assert.match(text, /Comunicado do bot/);
      if (id === "01@g.us") store.setSetting("05@g.us", "broadcast", "off");
      if (id === "06@g.us") throw Error("inacessível");
    },
  };
  const run = createBroadcaster({ pause: async () => {} });
  const r = await run({ store, client, text: "Olá!" });
  assert.deepEqual(r, {
    sent: 23,
    failed: 1,
    skipped: 1,
    uncertain: false,
    stopped: false,
    pending: 0,
  });
  assert.equal(sent.length, 24);
  assert.ok(sent.includes("25@g.us"));
  assert.ok(!sent.includes("05@g.us"));
  assert.ok(!sent.includes("outro@g.us"));
  store.close();
});

test("envio incerto interrompe a distribuição, não repete e impede execução concorrente", async () => {
  const store = new Store(":memory:");
  for (const group of ["a@g.us", "b@g.us", "c@g.us"])
    store.setSetting(group, "broadcast", "on");
  let calls = 0;
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const client = {
    sendMessage: async () => {
      calls++;
      return pending;
    },
  };
  const run = createBroadcaster({ timeoutMs: 20, pause: async () => {} });
  const first = run({ store, client, text: "Teste" });
  await assert.rejects(run({ store, client, text: "Outro" }), /andamento/);
  const result = await first;
  assert.equal(calls, 1);
  assert.equal(result.uncertain, true);
  assert.equal(result.pending, 2);
  release();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  store.close();
});

test("interrupção não consulta banco após fim da conexão", async () => {
  const store = new Store(":memory:");
  store.setSetting("a@g.us", "broadcast", "on");
  store.setSetting("b@g.us", "broadcast", "on");
  let active = true,
    calls = 0;
  const run = createBroadcaster({ pause: async () => {} });
  const result = await run({
    store,
    client: {
      sendMessage: async () => {
        calls++;
        active = false;
        store.close();
      },
    },
    text: "Teste",
    active: () => active,
  });
  assert.equal(result.stopped, true);
  assert.equal(result.pending, 1);
  assert.equal(calls, 1);
});

test("comunicado exige dono principal, confirmação e inscrição de grupo", async () => {
  const store = new Store(":memory:");
  store.setSetting("a@g.us", "broadcast", "on");
  let tick = Date.now(),
    calls = 0;
  const route = createRouter({
    client: {
      sendMessage: async () => {
        calls++;
      },
    },
    store,
    registry: buildRegistry(),
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: () => (tick += 2000),
    logger: { info() {}, error() {} },
  });
  async function send(body, from = "1@c.us") {
    let reply;
    await route({
      from,
      body,
      getChat: async () => ({ isGroup: false }),
      reply: async (value) => {
        reply = value;
      },
    });
    return reply;
  }
  assert.match(await send("!broadcast Olá", "2@c.us"), /proprietário/);
  assert.match(await send("!broadcast Olá"), /confirmação/);
  assert.equal(calls, 0);
  assert.match(await send("!confirmar"), /Solicitações de envio concluídas: 1/);
  assert.equal(calls, 1);
  store.close();
});

test("falha depois de enviar a um grupo informa distribuição parcial sem expor erro", async () => {
  const store = new Store(":memory:"), reg = buildRegistry(), pending = new Map();
  store.setSetting("a@g.us", "broadcast", "on");
  store.setSetting("b@g.us", "broadcast", "on");
  const originalSetting = store.setting.bind(store);
  let calls = 0;
  const c = {
    store, pending, chatId: "1@c.us", actor: "1@c.us", text: "Olá", prefix: "!",
    client: { sendMessage: async () => {
      calls++;
      store.setting = (scope, key, fallback) => {
        if (scope === "b@g.us" && key === "broadcast") throw Error("private broadcast detail");
        return originalSetting(scope, key, fallback);
      };
    } },
  };
  try {
    assert.match(await reg.get("broadcast").run(c), /Confirme/);
    const response = await pending.get("1@c.us:1@c.us").action();
    assert.match(response, /alguns grupos podem já ter recebido/i);
    assert.doesNotMatch(response, /private broadcast detail/);
    assert.equal(calls, 1);
  } finally { store.close(); }
});
