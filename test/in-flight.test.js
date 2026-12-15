"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createInFlight } = require("../src/core/in-flight");
const { drain } = require("../src/core/drain");
const { Store } = require("../src/database/store");

test("parada rejeita novos trabalhos e aguarda os anteriores, inclusive falhas", async () => {
  const tracker = createInFlight();
  let release, calls = 0;
  const active = tracker.run(() => new Promise((resolve) => { release = resolve; }));
  const failed = tracker.run(() => { throw Error("synthetic"); });
  await new Promise((resolve) => setImmediate(resolve));
  const stopped = tracker.stop();
  await tracker.run(() => { calls++; });
  assert.equal(calls, 0);
  assert.equal((await drain(stopped, 10)).settled, false);
  release(42);
  assert.equal(await active, 42);
  await assert.rejects(failed, /synthetic/);
  const results = await stopped;
  assert.equal(results.length, 1); // A falha já havia sido removida antes de parar.
  assert.equal(results[0].status, "fulfilled");
});

test("fechamento tardio preserva banco até o manipulador pendente terminar", async () => {
  const store = new Store(":memory:");
  const tracker = createInFlight();
  let release;
  const job = tracker.run(async () => {
    await new Promise((resolve) => { release = resolve; });
    store.setSetting("teste", "valor", "ok");
  });
  await new Promise((resolve) => setImmediate(resolve));
  const pending = tracker.stop();
  assert.equal((await drain(pending, 10)).settled, false);
  assert.equal(store.setting("teste", "valor", "pendente"), "pendente");
  const close = pending.then(() => store.close());
  release();
  await job;
  assert.equal(store.setting("teste", "valor"), "ok");
  await close;
  assert.throws(() => store.setting("teste", "valor"));
});
