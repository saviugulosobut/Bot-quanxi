"use strict";
const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { createQuanxiAI, createState, WAKE } = require("../src/core/quanxi-ai");

const OWNER = "111@c.us";
const OTHER = "222@c.us";
const GROUP = "1@g.us";
const env = { ...process.env };
const realFetch = global.fetch;
let queue, bodies, clock, replies, sent, settings, ai;

function reply(text) {
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) };
}
function json(action, extra = {}) {
  return reply(JSON.stringify({ action, reply: "", ...extra }));
}
function message(body, author = OTHER, extra = {}) {
  return {
    body,
    author,
    from: GROUP,
    id: { _serialized: "m" + Math.random() },
    reply: async (text) => replies.push(text),
    ...extra,
  };
}
const tick = (ms = 11000) => (clock += ms);
const last = () => replies.at(-1);

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test";
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_FALLBACK_MODEL;
  delete process.env.AI_USER_LIMIT;
  delete process.env.AI_CHAT_LIMIT;
  queue = [];
  bodies = [];
  replies = [];
  sent = [];
  clock = 1_700_000_000_000;
  settings = {};
  global.fetch = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    const next = queue.shift();
    if (!next) throw new Error("fila de respostas vazia");
    return next;
  };
  const store = {
    setting: (scope, key, fallback = "") => settings[scope + "|" + key] ?? fallback,
    setSetting: (scope, key, value) => (settings[scope + "|" + key] = value),
    user: () => ({ banned: 0 }),
  };
  ai = createQuanxiAI({
    client: { sendMessage: async (to, text) => sent.push([to, text]) },
    store,
    ownerId: OWNER,
    logger: { error() {} },
    now: () => clock,
    state: createState(),
  });
});
afterEach(() => {
  global.fetch = realFetch;
  process.env = { ...env };
});

test("a palavra de chamada exige 'quanxi' inteiro no começo", () => {
  for (const ok of ["quanxi, oi", "Quanxi fala", "@quanxi: x"])
    assert.ok(WAKE.test(ok), ok);
  for (const no of ["quanxis x", "oi quanxi", "!quanxi"])
    assert.ok(!WAKE.test(no), no);
});

test("sem GEMINI_API_KEY o bot ignora a chamada", async () => {
  delete process.env.GEMINI_API_KEY;
  assert.equal(await ai.handle(message("quanxi, oi")), false);
  assert.equal(bodies.length, 0);
});

test("mensagem sem chamada segue para o roteador", async () => {
  assert.equal(await ai.handle(message("bom dia")), false);
});

test("responde e lembra da conversa", async () => {
  queue.push(reply("Oi!"), reply("Claro."));
  assert.equal(await ai.handle(message("quanxi, oi")), true);
  assert.equal(last(), "Oi!");
  tick();
  await ai.handle(message("quanxi e agora?"));
  assert.equal(last(), "Claro.");
  assert.equal(bodies[1].contents.length, 3);
  assert.equal(bodies[1].contents[1].role, "model");
});

test("'esquece' apaga a memória sem chamar a API", async () => {
  queue.push(reply("Oi!"));
  await ai.handle(message("quanxi, oi"));
  tick();
  await ai.handle(message("quanxi esquece"));
  assert.match(last(), /esqueci/);
  assert.equal(bodies.length, 1);
});

test("vigia: liga, guarda, avisa menção e resume", async () => {
  queue.push(json("watch_start", { reply: "Pode dormir!", notify: true }));
  await ai.handle(message("quanxi, fica de olho, vou dormir", OWNER));
  assert.match(last(), /Pode dormir!/);
  assert.match(last(), /Vigia ligada/);
  await ai.observe(message("alguém viu o jogo?", OTHER, { _data: { notifyName: "Bia" } }));
  await ai.observe(message("@111 tá aí?", OTHER, { mentionedIds: [OWNER] }));
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], OWNER);
  queue.push(json("watch_stop"), reply("- Bia perguntou do jogo"));
  tick();
  await ai.handle(message("quanxi voltei, o que rolou?", OWNER));
  assert.equal(last(), "- Bia perguntou do jogo");
  const prompt = bodies.at(-1).contents.at(-1).parts[0].text;
  assert.match(prompt, /Bia: alguém viu o jogo\?/);
  assert.match(prompt, /\(marcou o dono\)/);
  queue.push(json("summary"));
  tick();
  await ai.handle(message("quanxi resumo", OWNER));
  assert.match(last(), /Não estou de olho/);
});

test("quem não é dono não consegue ligar a vigia", async () => {
  queue.push(reply("não dá"));
  await ai.handle(message("quanxi, fica de olho no grupo", OTHER));
  assert.equal(bodies[0].generationConfig.responseMimeType, undefined);
  await ai.observe(message("oi"));
  queue.push(json("summary"));
  tick();
  await ai.handle(message("quanxi resumo", OWNER));
  assert.match(last(), /Não estou de olho/);
});

test("dono desliga a IA no grupo e os outros ficam sem resposta", async () => {
  queue.push(json("ai_off"));
  await ai.handle(message("quanxi, para de responder aqui", OWNER));
  assert.match(last(), /quieta/);
  const before = replies.length;
  assert.equal(await ai.handle(message("quanxi, oi", OTHER)), true);
  assert.equal(replies.length, before);
  assert.equal(bodies.length, 1);
  queue.push(json("ai_on"));
  tick();
  await ai.handle(message("quanxi, volta", OWNER));
  queue.push(reply("Oi!"));
  await ai.handle(message("quanxi, oi", OTHER));
  assert.equal(last(), "Oi!");
});

test("persona definida pelo dono entra nas respostas", async () => {
  queue.push(json("set_persona", { persona: "fale como pirata" }));
  await ai.handle(message("quanxi, fala como pirata", OWNER));
  assert.equal(settings["global|quanxi:persona"], "fale como pirata");
  queue.push(reply("Arr!"));
  await ai.handle(message("quanxi, oi", OTHER));
  assert.match(bodies.at(-1).systemInstruction.parts[0].text, /fale como pirata/);
});

test("limite por usuário avisa uma vez e depois silencia", async () => {
  process.env.AI_USER_LIMIT = "2";
  queue.push(reply("1"), reply("2"));
  await ai.handle(message("quanxi a"));
  tick();
  await ai.handle(message("quanxi b"));
  tick();
  await ai.handle(message("quanxi c"));
  assert.match(last(), /Muitos pedidos/);
  const count = replies.length;
  tick();
  await ai.handle(message("quanxi d"));
  assert.equal(replies.length, count);
  assert.equal(bodies.length, 2);
});

test("cooldown ignora pedidos em sequência do mesmo usuário", async () => {
  queue.push(reply("1"));
  await ai.handle(message("quanxi a"));
  await ai.handle(message("quanxi b"));
  assert.equal(bodies.length, 1);
});

test("conversa privada só para o dono", async () => {
  queue.push(reply("ok"));
  assert.equal(await ai.handle(message("quanxi oi", undefined, { from: OTHER })), true);
  assert.equal(bodies.length, 0);
});

test("erro 429 vira mensagem amigável e o dono vê o código de erros de chave", async () => {
  queue.push({ ok: false, status: 429 });
  await ai.handle(message("quanxi oi"));
  assert.match(last(), /limite/);
  tick();
  queue.push({ ok: false, status: 404 });
  await ai.handle(message("quanxi oi", OWNER));
  assert.match(last(), /HTTP 404/);
});

test("usa o modelo reserva quando o principal falha", async () => {
  process.env.GEMINI_MODEL = "a";
  process.env.GEMINI_FALLBACK_MODEL = "b";
  const urls = [];
  global.fetch = async (url, options) => {
    urls.push(url);
    return url.includes("/a:") ? { ok: false, status: 404 } : reply("vai de b");
  };
  await ai.handle(message("quanxi oi"));
  assert.equal(last(), "vai de b");
  assert.equal(urls.length, 2);
});

test("conteúdo bloqueado gera aviso próprio", async () => {
  queue.push({ ok: true, json: async () => ({ promptFeedback: { blockReason: "SAFETY" } }) });
  await ai.handle(message("quanxi oi"));
  assert.match(last(), /Não consigo responder/);
});
