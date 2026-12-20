"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { generateWithTools, GeminiError } = require("../src/systems/gemini");

const env = { GEMINI_API_KEY: "k", GEMINI_MODEL: "modelo-teste" };
const declarations = [{ name: "set_own_custom_name", description: "x", parameters: { type: "OBJECT", properties: { name: { type: "STRING" } } } }];
const reply = (parts, status = 200) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts } }] }), { status });

function fakeFetch(...responses) {
  const bodies = [];
  const fn = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return responses[Math.min(bodies.length - 1, responses.length - 1)]();
  };
  fn.bodies = bodies;
  return fn;
}
const base = { system: "s", turns: [{ role: "user", text: "salve meu nome como Denji" }], declarations, env };

test("executa a ferramenta pedida e devolve o resultado ao modelo", async () => {
  const fetchImpl = fakeFetch(
    () => reply([{ functionCall: { name: "set_own_custom_name", args: { name: "Denji" } } }]),
    () => reply([{ text: "Salvo." }]),
  );
  const seen = [];
  const out = await generateWithTools({
    ...base, fetchImpl,
    execute: async (name, args) => { seen.push([name, args]); return { ok: true, name: "Denji" }; },
  });
  assert.equal(out.text, "Salvo.");
  assert.deepEqual(seen, [["set_own_custom_name", { name: "Denji" }]]);
  assert.deepEqual(out.calls.map((c) => [c.name, c.ok]), [["set_own_custom_name", true]]);
  assert.ok(fetchImpl.bodies[0].tools[0].functionDeclarations);
  const last = fetchImpl.bodies[1].contents.at(-1);
  assert.equal(last.parts[0].functionResponse.response.ok, true);
  assert.equal(fetchImpl.bodies[1].contents.at(-2).role, "model");
});

test("erro na execução vira ok:false para o modelo, sem derrubar a conversa", async () => {
  const fetchImpl = fakeFetch(
    () => reply([{ functionCall: { name: "set_own_custom_name", args: {} } }]),
    () => reply([{ text: "Não deu." }]),
  );
  const out = await generateWithTools({ ...base, fetchImpl, execute: async () => { throw new Error("boom"); } });
  assert.equal(out.text, "Não deu.");
  assert.equal(out.calls[0].ok, false);
  assert.equal(out.calls[0].code, "INTERNAL");
});

test("limita as rodadas: modelo que não para de pedir ferramenta é interrompido", async () => {
  const fetchImpl = fakeFetch(() => reply([{ functionCall: { name: "set_own_custom_name", args: { name: "A1" } } }]));
  const out = await generateWithTools({ ...base, fetchImpl, maxSteps: 3, execute: async () => ({ ok: true }) });
  assert.equal(fetchImpl.bodies.length, 3);
  assert.equal(out.text, "");
  assert.equal(out.calls.length, 3);
});

test("chamadas além do limite por rodada são recusadas", async () => {
  const call = { functionCall: { name: "set_own_custom_name", args: { name: "A1" } } };
  const fetchImpl = fakeFetch(
    () => reply([call, call, call, call]),
    () => reply([{ text: "ok" }]),
  );
  let executed = 0;
  const out = await generateWithTools({ ...base, fetchImpl, maxCallsPerStep: 3, execute: async () => { executed++; return { ok: true }; } });
  assert.equal(executed, 3);
  assert.equal(out.calls[3].code, "TOO_MANY_CALLS");
});

test("erro HTTP vira GeminiError sem vazar a chave", async () => {
  const fetchImpl = fakeFetch(() => new Response("segredo", { status: 500 }));
  await assert.rejects(
    generateWithTools({ ...base, fetchImpl, execute: async () => ({}) }),
    (e) => e instanceof GeminiError && e.status === 500 && !/k\b|segredo/.test(e.message),
  );
});

test("sem chave não chama a rede", async () => {
  await assert.rejects(
    generateWithTools({ ...base, env: {}, fetchImpl: () => { throw new Error("não devia chamar"); }, execute: async () => ({}) }),
    (e) => e.code === "NO_KEY",
  );
});
