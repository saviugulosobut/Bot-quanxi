"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter } = require("../src/core/router");
const { resolveRecords } = require("../src/systems/public-network");

test("consultas compartilham limite de execução e espera, sem bloquear comandos locais", async () => {
  const store = new Store(":memory:"), registry = new Registry();
  store.setSetting("global", "antispam", "off");
  let started = 0, running = 0, peak = 0;
  const releases = [], responses = [];
  const run = () => {
    started++; running++; peak = Math.max(peak, running);
    if (started <= 4) return new Promise((resolve) => releases.push(() => { running--; resolve("resultado"); }));
    running--;
    return "resultado";
  };
  for (const [name, category] of [["buscar", "Pesquisa"], ["rede", "Internet"], ["video", "YouTube"]])
    registry.add({ name, category, description: "teste", run });
  registry.add({ name: "local", category: "Geral", description: "teste", run: () => "local funciona" });
  const route = createRouter({ store, registry, client: {}, ownerId: "999@c.us", botId: "998@c.us", logger: { info() {}, error() {} } });
  const message = (n, name) => ({ from: `${n}@c.us`, body: `!${name}`, getChat: async () => ({ isGroup: false }), reply: async (text) => responses.push({ n, text }) });
  try {
    const jobs = Array.from({ length: 21 }, (_, i) => route(message(i + 1, ["buscar", "rede", "video"][i % 3])));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(started, 4);
    assert.equal(responses.length, 1);
    assert.match(responses[0].text, /fila de consultas está cheia/);
    await route(message(100, "local"));
    assert.ok(responses.some((x) => x.text === "local funciona"));
    releases.forEach((release) => release());
    await Promise.all(jobs);
    assert.equal(started, 20);
    assert.equal(peak, 4);
    assert.equal(responses.filter((x) => x.text === "resultado").length, 20);
  } finally { releases.forEach((release) => release()); store.close(); }
});

test("consulta DNS cancela resolução sem resposta e aceita registros concluídos", async () => {
  let cancelled = 0;
  const never = () => new Promise(() => {});
  const slow = { resolve4: never, resolve6: never, resolveMx: never, cancel() { cancelled++; } };
  assert.deepEqual(await resolveRecords("example.com", { resolver: slow, timeoutMs: 20 }), []);
  assert.equal(cancelled, 1);
  const ready = { resolve4: async () => ["8.8.8.8"], resolve6: async () => [], resolveMx: async () => [{ priority: 1, exchange: "mail.example.com" }], cancel() { assert.fail("não deve cancelar"); } };
  const result = await resolveRecords("example.com", { resolver: ready, timeoutMs: 20 });
  assert.deepEqual(result.map((x) => x.status), ["fulfilled", "fulfilled", "fulfilled"]);
  assert.deepEqual(result[0].value, ["8.8.8.8"]);
});
