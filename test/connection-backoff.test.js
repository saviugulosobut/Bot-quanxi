"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createConnection } = require("../src/core/connection");

const DEADLINE = 999999;
const tick = () => new Promise((resolve) => setImmediate(resolve));

function harness(options = {}) {
  const queue = [];
  const timers = {
    setTimeout(fn, ms) {
      const timer = { fn, ms, cancelled: false };
      queue.push(timer);
      return timer;
    },
    clearTimeout(timer) {
      if (timer) timer.cancelled = true;
    },
  };
  const clients = [];
  const connection = createConnection({
    makeClient() {
      const client = new EventEmitter();
      client.initialize = async () => {};
      client.destroy = async () => {};
      client.pupBrowser = null;
      clients.push(client);
      return client;
    },
    configure() {},
    delay: 100,
    deadline: DEADLINE,
    stopWaitMs: 50,
    timers,
    ...options,
  });
  const retry = () => queue.filter((t) => !t.cancelled && t.ms !== DEADLINE).at(-1);
  // Derruba o cliente atual, espera o tempo agendado e deixa a reconexão rodar.
  async function fail() {
    clients.at(-1).emit("disconnected", "queda");
    const timer = retry();
    timer.cancelled = true;
    await timer.fn();
    await tick();
    return timer.ms;
  }
  return { connection, clients, fail };
}

test("por padrão a espera entre reconexões continua fixa", async () => {
  const h = harness();
  h.connection.start();
  await tick();
  const waits = [await h.fail(), await h.fail(), await h.fail()];
  assert.deepEqual(waits, [100, 100, 100]);
  assert.equal(h.clients.length, 4);
});

test("com maxDelay a espera dobra a cada falha até o teto", async () => {
  const h = harness({ maxDelay: 450 });
  h.connection.start();
  await tick();
  const waits = [];
  for (let i = 0; i < 5; i++) waits.push(await h.fail());
  assert.deepEqual(waits, [100, 200, 400, 450, 450]);
});

test("ao ficar pronta a conexão a espera volta ao início", async () => {
  const h = harness({ maxDelay: 450 });
  h.connection.start();
  await tick();
  assert.deepEqual([await h.fail(), await h.fail(), await h.fail()], [100, 200, 400]);
  h.clients.at(-1).emit("ready");
  assert.equal(await h.fail(), 100);
});
