"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { probe } = require("../src/systems/public-network");

test("DNS que não responde expira e não inicia conexão depois de retornar tarde", async () => {
  let resolveDns, requests = 0;
  const lookup = () => new Promise((resolve) => { resolveDns = resolve; });
  const transport = { request() { requests++; throw Error("não deveria conectar"); } };
  const result = probe("https://public.example.org", { lookup, transport, timeoutMs: 20 });
  await assert.rejects(result, /Tempo de consulta excedido/);
  resolveDns([{ address: "8.8.8.8", family: 4 }]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(requests, 0);
});

test("conexão sem resposta tem prazo absoluto e encerra o socket", async () => {
  let destroyed = 0;
  const req = new EventEmitter();
  req.end = () => {};
  req.setTimeout = () => {};
  req.destroy = () => { destroyed++; };
  const transport = { request() { return req; } };
  await assert.rejects(probe("https://public.example.org", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }], transport, timeoutMs: 20,
  }), /Tempo de consulta excedido/);
  assert.equal(destroyed, 1);
});

test("resolução mista com endereço privado continua bloqueada", async () => {
  let requests = 0;
  await assert.rejects(probe("https://public.example.org", {
    lookup: async () => [{ address: "8.8.8.8", family: 4 }, { address: "127.0.0.1", family: 4 }],
    transport: { request() { requests++; } }, timeoutMs: 20,
  }), /exclusivamente para endereços públicos/);
  assert.equal(requests, 0);
});
