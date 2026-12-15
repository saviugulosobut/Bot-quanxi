"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { phoneId } = require("../src/core/router");
const { createRouter } = require("../src/core/router");
const { resolveContacts } = require("../src/core/contact-resolution");
const { resolvePhones } = require("../src/core/privacy");
const { Registry } = require("../src/core/registry");
const { Store } = require("../src/database/store");

test("rajada de identidades LID rápidas não descarta consultas válidas", async () => {
  const client = {
    getContactLidAndPhone: async ([lid]) => [
      { lid, pn: lid.replace("@lid", "@c.us") },
    ],
  };
  const results = await Promise.all(
    Array.from({ length: 100 }, (_, i) =>
      phoneId(client, `${i + 1}@lid`, { timeoutMs: 500 }),
    ),
  );
  assert.deepEqual(
    results,
    Array.from({ length: 100 }, (_, i) => `${i + 1}@c.us`),
  );
});

test("consulta LID travada termina sem confiar em uma identidade não confirmada", async () => {
  const client = { getContactLidAndPhone: () => new Promise(() => {}) };
  const result = await Promise.race([
    phoneId(client, "3@lid", { timeoutMs: 10 }),
    new Promise((resolve) => setTimeout(() => resolve("travada"), 100)),
  ]);
  assert.equal(result, null);
});

test("consultas travadas ocupam no máximo quatro vagas até realmente terminarem", async () => {
  const pending = [];
  const client = {
    getContactLidAndPhone: (ids) =>
      new Promise((resolve) => pending.push({ ids, resolve })),
  };
  const first = Array.from({ length: 4 + 1024 }, (_, i) =>
    resolveContacts(client, [`${i}@lid`], { timeoutMs: 200 }),
  );
  const extra = await resolveContacts(client, ["5@lid"], { timeoutMs: 10 });
  assert.equal(extra.status, "busy");
  assert.deepEqual(
    (await Promise.all(first)).map((x) => x.status),
    Array(4 + 1024).fill("timeout"),
  );
  assert.equal(pending.length, 4);
  assert.equal(
    (await resolveContacts(client, ["6@lid"], { timeoutMs: 10 })).status,
    "timeout",
  );
  pending[0].resolve([{ lid: "0@lid", pn: "1@c.us" }]);
  await new Promise((resolve) => setImmediate(resolve));
  const recovered = resolveContacts(client, ["7@lid"], { timeoutMs: 100 });
  await new Promise((resolve) => setImmediate(resolve));
  pending.at(-1).resolve([{ lid: "7@lid", pn: "2@c.us" }]);
  assert.deepEqual(await recovered, {
    status: "ok",
    contacts: [{ lid: "7@lid", pn: "2@c.us" }],
  });
});

test("identidade em espera não inicia após encerramento", async () => {
  const pending = [];
  const client = {
    getContactLidAndPhone: () =>
      new Promise((resolve) => pending.push(resolve)),
  };
  const jobs = Array.from({ length: 4 }, () =>
    resolveContacts(client, ["1@lid"], { timeoutMs: 100 }),
  );
  let active = true;
  const queued = resolveContacts(client, ["2@lid"], {
    timeoutMs: 100,
    isActive: () => active,
  });
  active = false;
  pending[0]([]);
  assert.equal((await queued).status, "stopped");
  assert.equal(pending.length, 4);
  pending.slice(1).forEach((resolve) => resolve([]));
  await Promise.all(jobs);
});

test("ship não acessa o banco após identidade retornar depois da parada", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const store = new Store(":memory:");
  let active = true,
    release;
  const context = {
    actor: "1@c.us",
    store,
    client: {
      getContactLidAndPhone: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    },
    message: { mentionedIds: ["2@lid"] },
    isActive: () => active,
  };
  const result = buildRegistry().get("ship").run(context);
  active = false;
  store.close();
  release([{ lid: "2@lid", pn: "2@c.us" }]);
  assert.equal(await result, undefined);
});

test("falha síncrona libera a vaga para uma nova consulta", async () => {
  let calls = 0;
  const client = {
    getContactLidAndPhone: ([lid]) => {
      if (calls++ < 5) throw Error("synthetic");
      return [{ lid, pn: "2@c.us" }];
    },
  };
  for (let i = 0; i < 5; i++)
    assert.equal(await phoneId(client, "7@lid", { timeoutMs: 10 }), null);
  assert.equal(await phoneId(client, "7@lid", { timeoutMs: 10 }), "2@c.us");
});

test("resolução em lote mantém identidades desconhecidas ocultas após tempo esgotado", async () => {
  let calls = 0;
  const client = {
    getContactLidAndPhone: () => {
      calls++;
      return new Promise(() => {});
    },
  };
  const lids = Array.from({ length: 70 }, (_, i) => `${i + 10}@lid`);
  const result = await resolvePhones(client, ["1@c.us", ...lids], {
    timeoutMs: 10,
  });
  assert.equal(result[0], "1@c.us");
  assert.ok(result.slice(1).every((item) => item === null));
  assert.equal(calls, 1);
});

test("resposta tardia de LID não autoriza comando de proprietário", async () => {
  const store = new Store(":memory:");
  let resolveLookup,
    called = 0,
    response;
  const client = {
    getContactLidAndPhone: () =>
      new Promise((resolve) => {
        resolveLookup = resolve;
      }),
  };
  const registry = new Registry();
  registry.add({
    name: "restrito",
    category: "Dono",
    description: "Teste",
    permission: "dono",
    run: async () => {
      called++;
    },
  });
  const route = createRouter({
    client,
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  try {
    await route({
      from: "3@lid",
      body: "!restrito",
      getChat: async () => ({ isGroup: false }),
      reply: async (text) => {
        response = text;
      },
    });
    assert.match(response, /não foi possível verificar sua identidade/i);
    assert.equal(called, 0);
    resolveLookup([{ lid: "3@lid", pn: "1@c.us" }]);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(called, 0);
  } finally {
    store.close();
  }
});
