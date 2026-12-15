"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const prettier = require("prettier");
const { formatCode } = require("../src/systems/format-code");
const { buildRegistry } = require("../src/core/build-registry");

test("formatador usa o mesmo resultado de JS e CSS e rejeita sintaxe inválida", async () => {
  for (const [parser, input] of [
    ["babel", "const obj={a:1,b:[2,3]}"],
    ["css", ".box{color:red;margin:0}"],
  ]) {
    assert.equal(
      await formatCode(input, parser),
      (await prettier.format(input, { parser })).slice(0, 3500),
    );
  }
  assert.equal(await formatCode("const =", "babel"), null);
  assert.equal(await formatCode("x".repeat(4001), "babel"), null);
  assert.equal(await formatCode("x", "unknown"), null);
});

test("fila limita formatações, mantém o processo responsivo e dispensa trabalho após parada", async () => {
  const registry = buildRegistry();
  const command = registry.get("js");
  const context = {
    text: "const rows=[" + "{a:1,b:2},".repeat(300) + "]",
    isActive: () => true,
  };
  const pending = Array.from({ length: 5 }, () => command.run(context));
  const overflow = await command.run(context);
  assert.match(overflow, /fila de formatação está cheia/);
  const englishOverflow = await command.run({ ...context, language: "en" });
  assert.match(englishOverflow, /formatting queue is full/);
  let heartbeat = false;
  setImmediate(() => {
    heartbeat = true;
  });
  const responses = await Promise.all(pending);
  assert.equal(heartbeat, true);
  assert.ok(responses.every((value) => value.startsWith("~~~\nconst rows")));
  assert.ok(responses.every((value) => value.length <= 3507));
  assert.equal(
    await command.run({ ...context, isActive: () => false }),
    undefined,
  );
});

test("worker preso é terminado no prazo e erros internos permanecem erros", async () => {
  let instance;
  class HungWorker extends EventEmitter {
    constructor() {
      super();
      instance = this;
    }
    terminate() {
      this.terminated = true;
      return Promise.resolve();
    }
  }
  await assert.rejects(
    formatCode("x", "babel", { WorkerType: HungWorker, timeoutMs: 10 }),
    { code: "FORMAT_TIMEOUT" },
  );
  assert.equal(instance.terminated, true);
  class BrokenWorker extends EventEmitter {
    constructor() {
      super();
      queueMicrotask(() =>
        this.emit("error", new Error("synthetic worker failure")),
      );
    }
    terminate() {
      return Promise.resolve();
    }
  }
  await assert.rejects(
    formatCode("x", "babel", { WorkerType: BrokenWorker }),
    /synthetic worker failure/,
  );
});

test("fila não libera a tarefa até confirmar encerramento do worker", async () => {
  let release;
  class ClosingWorker extends EventEmitter {
    constructor() {
      super();
      queueMicrotask(() => this.emit("message", { ok: true, text: "ok" }));
    }
    terminate() {
      return new Promise((resolve) => {
        release = resolve;
      });
    }
  }
  let finished = false;
  const result = formatCode("x", "babel", { WorkerType: ClosingWorker }).then(
    (value) => {
      finished = true;
      return value;
    },
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(finished, false);
  release();
  assert.equal(await result, "ok");
});
