"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createConnection } = require("../src/core/connection");

const tick = () => new Promise((resolve) => setImmediate(resolve));
function clock() {
  const timers = new Map();
  let next = 0;
  return {
    timers,
    setTimeout(fn) {
      const id = ++next;
      timers.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    async fire() {
      const [id, fn] = [...timers][0];
      timers.delete(id);
      await fn();
    },
  };
}

test("reinício aguarda inicialização atrasada e fecha navegador publicado depois de destroy", async () => {
  const timers = clock();
  const clients = [];
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const manager = createConnection({
    timers,
    makeClient(signal) {
      const c = new EventEmitter();
      c.signal = signal;
      c.initialize = async () => {
        if (clients.length === 1) {
          await gate;
          c.pupBrowser = {
            connected: true,
            close: async () => {
              c.pupBrowser.connected = false;
            },
          };
        }
      };
      c.destroy = async () => {};
      clients.push(c);
      return c;
    },
    configure() {},
  });
  manager.start();
  await tick();
  clients[0].emit("disconnected", "teste");
  await timers.fire();
  assert.equal(
    clients.length,
    1,
    "não inicia outro cliente enquanto a inicialização anterior não terminou",
  );
  assert.equal(clients[0].signal.aborted, true);
  release();
  await tick();
  await timers.fire();
  assert.equal(clients[0].pupBrowser.connected, false);
  assert.equal(clients.length, 2);
  await manager.stop();
});

test("parada reavalia navegador que apareceu após a primeira tentativa de limpeza", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const c = new EventEmitter();
  c.initialize = async () => {
    await gate;
    c.pupBrowser = {
      connected: true,
      close: async () => {
        c.pupBrowser.connected = false;
      },
    };
  };
  c.destroy = async () => {};
  let signal;
  const manager = createConnection({
    makeClient: (s) => {
      signal = s;
      return c;
    },
    configure() {},
  });
  manager.start();
  await tick();
  await manager.stop();
  assert.equal(signal.aborted, true);
  release();
  await tick();
  await tick();
  assert.equal(c.pupBrowser.connected, false);
});

test("parada antes do início não executa inicialização cancelada", async () => {
  const c = new EventEmitter();
  let started = 0;
  c.initialize = async () => {
    started++;
  };
  c.destroy = async () => {};
  const manager = createConnection({ makeClient: () => c, configure() {} });
  manager.start();
  await manager.stop();
  await tick();
  assert.equal(started, 0);
});

test("encerramento limitado aborta navegador quando destroy não responde", async () => {
  const c = new EventEmitter();
  let release, signal;
  const pendingDestroy = new Promise((resolve) => {
    release = resolve;
  });
  c.initialize = async () => {};
  c.destroy = () => pendingDestroy;
  const errors = [];
  const manager = createConnection({
    makeClient: (s) => {
      signal = s;
      return c;
    },
    configure() {},
    onError: (error) => errors.push(error.message),
    stopWaitMs: 10,
  });
  manager.start();
  await tick();
  await manager.stop();
  assert.equal(signal.aborted, true);
  assert.match(errors.join(" "), /não confirmado/);
  release();
  await tick();
});

test("falha ao configurar cliente agenda recuperação sem inicialização órfã", async () => {
  const timers = clock();
  let attempts = 0,
    initialized = 0,
    destroyed = 0;
  const errors = [];
  const manager = createConnection({
    timers,
    makeClient() {
      const c = new EventEmitter();
      c.initialize = async () => {
        initialized++;
      };
      c.destroy = async () => {
        destroyed++;
      };
      return c;
    },
    configure() {
      if (++attempts === 1) throw Error("configuração");
    },
    onError: (e) => errors.push(e.message),
  });
  manager.start();
  assert.equal(initialized, 0);
  assert.match(errors[0], /configuração/);
  await timers.fire();
  await tick();
  assert.equal(attempts, 2);
  assert.equal(destroyed, 1);
  assert.equal(initialized, 1);
  await manager.stop();
});

test("reconexão adia e volta a verificar cliente cujo encerramento não responde", async () => {
  const timers = clock(), clients = [], errors = [];
  let release;
  const manager = createConnection({
    timers,
    stopWaitMs: 10,
    makeClient() {
      const c = new EventEmitter();
      c.initialize = async () => {};
      c.destroy = clients.length === 0
        ? () => new Promise((resolve) => { release = resolve; })
        : async () => {};
      clients.push(c);
      return c;
    },
    configure() {},
    onError: (error) => errors.push(error.message),
  });
  manager.start();
  await tick();
  clients[0].emit("disconnected", "teste");
  await timers.fire();
  assert.equal(clients.length, 1);
  assert.match(errors.join(" "), /encerramento anterior ainda não confirmado/i);
  assert.equal(timers.timers.size, 1);
  release();
  await tick();
  await timers.fire();
  assert.equal(clients.length, 2);
  await manager.stop();
});
