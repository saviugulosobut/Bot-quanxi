"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Registry } = require("../src/core/registry");

test("falha por alias duplicado não deixa comandos parcialmente registrados", () => {
  const registry = new Registry();
  const original = {
    name: "original",
    aliases: ["ocupado"],
    category: "Teste",
    description: "primeiro",
    run() {},
  };
  registry.add(original);
  const conflicting = {
    name: "novo",
    aliases: ["livre", "ocupado"],
    category: "Teste",
    description: "segundo",
    run() {},
  };
  assert.throws(() => registry.add(conflicting), /Duplicate command: ocupado/);
  assert.equal(registry.get("original"), original);
  assert.equal(registry.get("ocupado"), original);
  assert.equal(registry.get("novo"), undefined);
  assert.equal(registry.get("livre"), undefined);
  assert.equal(registry.commands.size, 1);
  assert.throws(
    () => registry.add({ ...conflicting, aliases: ["livre", "livre"] }),
    /Duplicate command: livre/,
  );
  assert.equal(registry.get("novo"), undefined);
  assert.equal(registry.get("livre"), undefined);
  registry.add({ ...conflicting, aliases: ["livre"] });
  assert.equal(registry.get("livre"), registry.get("novo"));
  assert.equal(registry.commands.size, 2);
});
