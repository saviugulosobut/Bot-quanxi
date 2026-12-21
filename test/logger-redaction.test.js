"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createLogger, redact } = require("../src/core/logger");

test("redact remove chaves do ambiente e padrões conhecidos", () => {
  assert.equal(redact("erro com minha-chave-super-secreta no meio", { GEMINI_API_KEY: "minha-chave-super-secreta" }), "erro com [oculto] no meio");
  assert.doesNotMatch(redact("k=AIzaSyA1234567890abcdefghijklmnopqrstu", {}), /AIza/);
  assert.equal(redact("Authorization: Bearer abcdef1234567890XYZ", {}), "Authorization: Bearer [oculto]");
  assert.doesNotMatch(redact("sk-abcdefghijklmnopqrstuvwx", {}), /sk-/);
  assert.equal(redact("texto normal sem segredo", {}), "texto normal sem segredo");
  assert.equal(redact("curta", { BRAVE_API_KEY: "curta" }), "curta"); // valores muito curtos não são tratados como chave
});

test("o logger grava no console e no arquivo já sem segredos", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "log-"));
  const printed = [];
  t.mock.method(console, "error", (text) => printed.push(text));
  const before = process.env.TAVILY_API_KEY;
  process.env.TAVILY_API_KEY = "tavily-chave-de-teste-123";
  try {
    createLogger(dir).error("falha: tavily-chave-de-teste-123 e Bearer abcdef1234567890XYZ");
    const line = fs.readFileSync(path.join(dir, "logs", "quanxi.ndjson"), "utf8");
    assert.doesNotMatch(line, /tavily-chave|abcdef1234567890/);
    assert.match(line, /\[oculto\]/);
    assert.doesNotMatch(printed.join("\n"), /tavily-chave|abcdef1234567890/);
  } finally {
    if (before === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = before;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
