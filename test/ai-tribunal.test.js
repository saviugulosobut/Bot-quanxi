"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const ai = require("../src/systems/ai-trial");
const gemini = require("../src/systems/gemini");
const register = require("../src/commands/ai-tribunal");

const GROUP = "10@g.us";
const ACCUSER = "1@c.us";
const DEFENDANT = "3@c.us";
function open(store, now = 1_000_000, extra = {}) {
  return ai.open(
    store,
    GROUP,
    {
      crime: "mandou áudio de 10 minutos às 3h da manhã",
      accuser: ACCUSER,
      defendant: DEFENDANT,
      defendantRaw: DEFENDANT,
      ...extra,
    },
    now,
  );
}
const fakeOutput = (o = {}) => ({
  verdict: "culpado",
  severity: 3,
  bad_faith: false,
  ruling: "Culpado. Áudios longos à noite são crime contra a paz.",
  reasoning: "Confissão e depoimentos coincidem.",
  ...o,
});
function setup() {
  const store = new Store(":memory:");
  store.user(ACCUSER);
  store.user(DEFENDANT);
  store.run("UPDATE users SET wallet=1000 WHERE id=?", DEFENDANT);
  store.run("UPDATE users SET wallet=100 WHERE id=?", ACCUSER);
  return store;
}

test("abertura valida crime, autoacusação, caso único, intervalo e limite diário", () => {
  const store = setup();
  try {
    assert.throws(() => open(store, 1, { crime: "curto" }), /8 caracteres/);
    assert.throws(() => open(store, 1, { defendant: ACCUSER }), /sozinho/);
    const state = open(store, 1_000_000);
    assert.equal(state.phase, "open");
    assert.throws(() => open(store, 1_000_001), /em andamento/);
    // expira após 30 minutos, mas o réu continua em intervalo de 6 horas
    assert.throws(() => open(store, 1_000_000 + ai.TTL + 1), /6 horas/);
    const later = 1_000_000 + 7 * 3600 * 1000;
    open(store, later);
    open(store, later + ai.TTL + 1, {
      defendant: "4@c.us",
      defendantRaw: "4@c.us",
    });
    assert.throws(
      () =>
        open(store, later + 2 * (ai.TTL + 1), {
          defendant: "6@c.us",
          defendantRaw: "6@c.us",
        }),
      /3 acusações/,
    );
  } finally {
    store.close();
  }
});

test("defesa, depoimentos e júri respeitam papéis e limites", () => {
  const store = setup();
  try {
    open(store, Date.now());
    assert.throws(
      () => ai.defend(store, GROUP, ACCUSER, "não fui eu"),
      /Somente o réu/,
    );
    ai.defend(store, GROUP, DEFENDANT, "estava dormindo");
    assert.throws(() => ai.defend(store, GROUP, DEFENDANT, "outra"), /já foi/);
    assert.throws(
      () => ai.testify(store, GROUP, DEFENDANT, "eu vi"),
      /réu usa a defesa/,
    );
    ai.testify(store, GROUP, "7@c.us", "vi o áudio");
    assert.throws(
      () => ai.testify(store, GROUP, "7@c.us", "de novo"),
      /já depôs/,
    );
    assert.throws(
      () => ai.vote(store, GROUP, ACCUSER, "culpado"),
      /não participam/,
    );
    assert.throws(
      () => ai.vote(store, GROUP, "8@c.us", "talvez"),
      /culpado ou inocente/,
    );
    ai.vote(store, GROUP, "8@c.us", "culpado");
    const state = ai.vote(store, GROUP, "8@c.us", "inocente");
    assert.deepEqual(ai.tally(state), { culpado: 0, inocente: 1 });
  } finally {
    store.close();
  }
});

test("a pena sai de regras fixas: júri limita, admin não é removido e apelação não agrava", () => {
  const base = {
    economy: true,
    canBan: true,
    record: { convictions: 0 },
    jury: { culpado: 0, inocente: 0 },
  };
  const out = (o) => ai.validateOutput(fakeOutput(o));
  assert.equal(ai.decide(out({ severity: 5 }), base).sentence, "ban");
  assert.equal(
    ai.decide(out({ severity: 4 }), { ...base, canBan: false }).sentence,
    "multa",
  );
  assert.equal(
    ai.decide(out({ severity: 4 }), { ...base, canBan: false, economy: false })
      .sentence,
    "advertencia",
  );
  const acquits = ai.decide(out({ severity: 5 }), {
    ...base,
    jury: { culpado: 1, inocente: 3 },
  });
  assert.equal(acquits.severity, 2);
  assert.equal(acquits.sentence, "advertencia");
  assert.equal(ai.decide(out({ severity: 1 }), base).sentence, "repreensao");
  assert.equal(
    ai.decide(out({ severity: 3 }), { ...base, record: { convictions: 2 } })
      .fine,
    200,
  );
  assert.equal(
    ai.decide(out({ verdict: "arquivado", severity: 5 }), base).sentence,
    "absolvicao",
  );
  assert.equal(
    ai.decide(out({ verdict: "culpado", severity: 0 }), base).verdict,
    "inocente",
  );
  const appeal = ai.decide(out({ severity: 5 }), {
    ...base,
    previous: { severity: 3 },
  });
  assert.equal(appeal.severity, 3);
  const bad = ai.decide(
    out({ verdict: "inocente", severity: 0, bad_faith: true }),
    base,
  );
  assert.equal(bad.badFaith, true);
});

test("saída inválida da IA é rejeitada e textos públicos são higienizados", () => {
  assert.throws(() => ai.validateOutput(null), /inválida/);
  assert.throws(
    () => ai.validateOutput(fakeOutput({ verdict: "banir" })),
    /veredito/,
  );
  assert.throws(
    () => ai.validateOutput(fakeOutput({ severity: 9 })),
    /gravidade/,
  );
  const cleaned = ai.validateOutput(
    fakeOutput({
      ruling: "Veja https://golpe.example e chame @5511999999999\u202e ok",
    }),
  );
  assert.doesNotMatch(cleaned.ruling, /http|@|\u202e/);
});

async function runJudgment(
  store,
  { generate, jurors = [], actor = ACCUSER, now = 2_000_000, isAdmin = false } = {},
) {
  open(store);
  ai.defend(store, GROUP, DEFENDANT, "estava dormindo", 1_000_100);
  for (const [i, j] of jurors.entries())
    ai.vote(store, GROUP, `${20 + i}@c.us`, j, 1_000_200);
  const snapshot = ai.beginJudgment(store, GROUP, actor, isAdmin, now);
  const output = await ai.judge(
    snapshot,
    ai.record(store, GROUP, DEFENDANT),
    { generate },
  );
  const decision = ai.decide(output, {
    jury: ai.tally(snapshot),
    record: ai.record(store, GROUP, DEFENDANT),
    economy: true,
    canBan: true,
  });
  return { snapshot, decision };
}

test("fluxo completo: multa aplicada, ficha atualizada, perdão e apelação revertem", async () => {
  const store = setup();
  try {
    let received;
    const { snapshot, decision } = await runJudgment(store, {
      generate: async (request) => {
        received = request;
        return fakeOutput({ severity: 3 });
      },
    });
    // a IA recebe só texto do caso, nunca identificadores
    const sent = JSON.stringify(received.input);
    assert.doesNotMatch(sent, /@c\.us/);
    assert.match(received.system, /NÃO É CONFIÁVEL/);
    const state = ai.finishJudgment(store, GROUP, snapshot, decision, {
      actor: ACCUSER,
      mode: "sugestao",
      now: 2_000_000,
    });
    assert.equal(state.phase, "closed");
    assert.equal(state.verdict.fineApplied, 100);
    assert.equal(store.user(DEFENDANT).wallet, 900);
    assert.deepEqual(ai.record(store, GROUP, DEFENDANT), {
      convictions: 1,
      acquittals: 0,
      fines: 100,
      bans: 0,
    });
    assert.throws(
      () => ai.startAppeal(store, GROUP, ACCUSER, 2_000_100),
      /Somente o réu/,
    );
    // apelação reduz a pena e devolve a multa
    const appealSnapshot = ai.startAppeal(store, GROUP, DEFENDANT, 2_000_100);
    const appealOutput = await ai.judge(
      appealSnapshot,
      ai.record(store, GROUP, DEFENDANT),
      {
        previous: appealSnapshot.verdict,
        generate: async (request) => {
          assert.equal(request.input.mode, "appeal");
          return fakeOutput({ verdict: "inocente", severity: 0 });
        },
      },
    );
    const appealDecision = ai.decide(appealOutput, {
      jury: ai.tally(appealSnapshot),
      record: ai.record(store, GROUP, DEFENDANT),
      economy: true,
      canBan: true,
      previous: appealSnapshot.verdict,
    });
    ai.finishJudgment(store, GROUP, appealSnapshot, appealDecision, {
      actor: DEFENDANT,
      mode: "sugestao",
      appeal: true,
      now: 2_000_200,
    });
    assert.equal(store.user(DEFENDANT).wallet, 1000);
    assert.equal(ai.record(store, GROUP, DEFENDANT).acquittals, 1);
    assert.throws(
      () => ai.startAppeal(store, GROUP, DEFENDANT, 2_000_300),
      /já foi usado|Não há condenação/,
    );
  } finally {
    store.close();
  }
});

test("advertência soma aviso, perdão remove e ban agenda só com júri e modo auto", async () => {
  const store = setup();
  try {
    const { snapshot, decision } = await runJudgment(store, {
      generate: async () => fakeOutput({ severity: 2 }),
    });
    ai.finishJudgment(store, GROUP, snapshot, decision, {
      actor: ACCUSER,
      mode: "sugestao",
      now: 2_000_000,
    });
    const warnings = () =>
      store.get(
        "SELECT count FROM warnings WHERE group_id=? AND user_id=?",
        GROUP,
        DEFENDANT,
      )?.count;
    assert.equal(warnings(), 1);
    ai.pardon(store, GROUP, 2_000_100);
    assert.equal(warnings(), 0);
  } finally {
    store.close();
  }
  for (const [mode, jurors, sentence, expected] of [
    ["sugestao", ["culpado", "culpado", "culpado"], "ban", "recommended"],
    ["auto", ["culpado", "inocente", "inocente"], "advertencia", "none"],
    ["auto", ["culpado", "inocente", "culpado"], "ban", "scheduled"],
    ["auto", ["culpado"], "ban", "recommended"],
    ["auto", ["culpado", "culpado", "culpado"], "ban", "scheduled"],
  ]) {
    const s = setup();
    try {
      const { snapshot, decision } = await runJudgment(s, {
        jurors,
        generate: async () => fakeOutput({ severity: 5 }),
      });
      const state = ai.finishJudgment(s, GROUP, snapshot, decision, {
        actor: ACCUSER,
        mode,
        now: 2_000_000,
      });
      assert.equal(state.verdict.sentence, sentence, mode);
      assert.equal(state.banState, expected, `${mode} ${jurors}`);
    } finally {
      s.close();
    }
  }
});

test("sentença exige permissão, espera e não roda duas vezes ao mesmo tempo", () => {
  const store = setup();
  try {
    open(store);
    assert.throws(
      () => ai.beginJudgment(store, GROUP, "9@c.us", false, 1_000_500),
      /Só o acusador/,
    );
    assert.throws(
      () => ai.beginJudgment(store, GROUP, ACCUSER, false, 1_000_500),
      /90 segundos/,
    );
    ai.beginJudgment(store, GROUP, ACCUSER, false, 1_000_000 + 91_000);
    assert.throws(
      () => ai.beginJudgment(store, GROUP, ACCUSER, false, 1_000_000 + 92_000),
      /deliberando/,
    );
    ai.abortJudgment(store, GROUP, 1_000_000 + 93_000);
    ai.beginJudgment(store, GROUP, "9@c.us", true, 1_000_000 + 94_000);
  } finally {
    store.close();
  }
});

test("cliente Gemini usa cabeçalho de chave, valida resposta e não vaza segredo", async () => {
  const env = { GEMINI_API_KEY: "segredo-123", GEMINI_MODEL: "gemini-teste" };
  let call;
  const ok = async (url, init) => {
    call = { url, init };
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: '```json\n{"a":1}\n```' }] } },
          ],
        }),
    };
  };
  const out = await gemini.generateJson({
    system: "s",
    input: { x: 1 },
    schema: {},
    env,
    fetchImpl: ok,
  });
  assert.deepEqual(out, { a: 1 });
  assert.match(call.url, /gemini-teste:generateContent$/);
  assert.equal(call.init.headers["x-goog-api-key"], "segredo-123");
  assert.doesNotMatch(call.url, /segredo/);
  await assert.rejects(
    gemini.generateJson({
      system: "s",
      input: {},
      schema: {},
      env: {},
      fetchImpl: ok,
    }),
    { code: "NO_KEY" },
  );
  const http = async () => ({
    ok: false,
    status: 500,
    text: async () => "segredo-123",
  });
  await assert.rejects(
    gemini.generateJson({
      system: "s",
      input: {},
      schema: {},
      env,
      fetchImpl: http,
    }),
    (e) => e.code === "HTTP" && !e.message.includes("segredo"),
  );
  const empty = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ candidates: [] }),
  });
  await assert.rejects(
    gemini.generateJson({
      system: "s",
      input: {},
      schema: {},
      env,
      fetchImpl: empty,
    }),
    { code: "BLOCKED" },
  );
  const boom = async () => {
    throw Object.assign(new Error("x"), { name: "TimeoutError" });
  };
  await assert.rejects(
    gemini.generateJson({
      system: "s",
      input: {},
      schema: {},
      env,
      fetchImpl: boom,
    }),
    { code: "TIMEOUT" },
  );
});

// A arte é enviada como mídia com legenda; sem arquivo, cai para texto.
const lastText = (x) =>
  x.sent.length ? x.sent.at(-1)[2].caption : x.replies.at(-1).text;
function fakeRegistry() {
  const names = new Map();
  return {
    names,
    add(d) {
      if (names.has(d.name)) throw new Error("dup " + d.name);
      names.set(d.name, d);
    },
  };
}
function context(store, over = {}) {
  const sent = [];
  const replies = [];
  const c = {
    store,
    chatId: GROUP,
    actor: ACCUSER,
    ownerId: "99@c.us",
    botId: "98@c.us",
    prefix: "!",
    args: [],
    text: "",
    pending: new Map(),
    chat: {
      participants: [
        { id: { _serialized: ACCUSER }, isAdmin: false },
        { id: { _serialized: DEFENDANT }, isAdmin: false },
        { id: { _serialized: "5@c.us" }, isAdmin: true },
      ],
    },
    client: { sendMessage: async (...a) => sent.push(a) },
    message: {
      author: ACCUSER,
      mentionedIds: [DEFENDANT],
      reply: async (text, _x, opts) => replies.push({ text, opts }),
    },
    target: async () => DEFENDANT,
    ...over,
  };
  return { c, sent, replies };
}

test('!tribunal crime @pessoa abre o caso e o fluxo termina em sentença pública', async () => {
  const store = setup();
  const realFetch = globalThis.fetch;
  const key = process.env.GEMINI_API_KEY;
  try {
    const registry = fakeRegistry();
    register(registry);
    const cmd = (n) => registry.names.get(n);
    assert.ok(
      cmd("sentenca") && cmd("defesa") && cmd("jurar") && cmd("tribunalconfig"),
    );
    process.env.GEMINI_API_KEY = "k";
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(fakeOutput({ severity: 2 })) }],
              },
            },
          ],
        }),
    });
    // sem aspas: o texto sem a marcação vira a acusação
    const open1 = context(store, { text: "mandou áudio de 10 minutos @3" });
    await register.openCase(open1.c);
    const opening = lastText(open1);
    assert.match(opening, /Caso #1/);
    assert.match(opening, /Acusação: “mandou áudio de 10 minutos”/);
    const { c: defend } = context(store, {
      actor: DEFENDANT,
      text: "estava dormindo",
      args: ["estava", "dormindo"],
      message: {
        author: DEFENDANT,
        mentionedIds: [],
        reply: async () => {},
      },
    });
    assert.match(await cmd("defesa").run(defend), /Defesa registrada/);
    const { c: juror } = context(store, {
      actor: "5@c.us",
      args: ["inocente"],
      message: { author: "5@c.us", mentionedIds: [], reply: async () => {} },
    });
    assert.match(await cmd("jurar").run(juror), /0 culpado × 1 inocente/);
    const trial = context(store);
    await cmd("sentenca").run(trial.c);
    const text = lastText(trial);
    assert.match(text, /SENTENÇA · Caso #1/);
    assert.match(text, /CULPADO · gravidade 2\/5/);
    assert.match(text, /advertência registrada/);
    assert.match(text, /!apelar/);
    assert.equal(
      store.get("SELECT count FROM warnings WHERE user_id=?", DEFENDANT).count,
      1,
    );
    // ficha e ranking
    const sheet = context(store);
    await cmd("fichacriminal").run(sheet.c);
    assert.match(sheet.replies[0].text, /Condenações: 1/);
    const rank = context(store);
    await cmd("ranktribunal").run(rank.c);
    assert.match(rank.replies[0].text, /Mais condenados/);
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
    store.close();
  }
});

test("proteções do tribunal: dono, bot, modo desativado e falta de chave", async () => {
  const store = setup();
  const key = process.env.GEMINI_API_KEY;
  try {
    const registry = fakeRegistry();
    register(registry);
    process.env.GEMINI_API_KEY = "k";
    const owner = context(store, {
      text: "roubou a pizza inteira @99",
      target: async () => "99@c.us",
      message: {
        author: ACCUSER,
        mentionedIds: ["99@c.us"],
        reply: async () => {},
      },
    });
    assert.match(await register.openCase(owner.c), /intocáveis/);
    store.setSetting(GROUP, "aitrial:mode", "off");
    const off = context(store, { text: "roubou a pizza inteira @3" });
    assert.match(await register.openCase(off.c), /desativado/);
    store.setSetting(GROUP, "aitrial:mode", "sugestao");
    delete process.env.GEMINI_API_KEY;
    const nokey = context(store, { text: "roubou a pizza inteira @3" });
    assert.match(await register.openCase(nokey.c), /GEMINI_API_KEY/);
    // modo auto exige confirmação explícita
    const config = context(store, { args: ["modo", "auto"] });
    assert.match(
      await registry.names.get("tribunalconfig").run(config.c),
      /confirmo/,
    );
    assert.equal(store.setting(GROUP, "aitrial:mode", "sugestao"), "sugestao");
    const confirm = context(store, { args: ["modo", "auto", "confirmo"] });
    assert.match(
      await registry.names.get("tribunalconfig").run(confirm.c),
      /Modo auto ativado/,
    );
    assert.equal(store.setting(GROUP, "aitrial:mode"), "auto");
  } finally {
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
    store.close();
  }
});

test("nomes já usados por outros comandos recebem prefixo tb em vez de quebrar a inicialização", () => {
  const registry = fakeRegistry();
  registry.names.set("defesa", {});
  register(registry);
  assert.ok(registry.names.has("tbdefesa"));
  assert.ok(registry.names.has("sentenca"));
});
