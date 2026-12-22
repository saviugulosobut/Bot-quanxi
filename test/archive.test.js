"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const log = require("../src/archive/daily-log");
const { createArchiver } = require("../src/archive/archiver");
const archiveTools = require("../src/archive/tools");
const registerArchive = require("../src/commands/archive");
const ids = require("../src/identity/identities");
const { Store } = require("../src/database/store");

const G = "111@g.us";
const G2 = "222@g.us";
const ANA = "5511999999999@c.us";
const PEDRO = "5511888888888@c.us";
const OWNER = "5511000000001@c.us";
const T0 = Date.parse("2026-03-10T15:00:00Z"); // 12:00 em São Paulo, dia 2026-03-10
const DAY = "2026-03-10";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "arq-"));
const rm = (dir) => fs.rmSync(dir, { recursive: true, force: true });
const entry = (from, text, type = "chat") => ({ t: new Date(T0).toISOString(), from, type, text });
async function seed(root, rows, chatId = G) {
  const writer = log.createWriter({ root, now: () => T0 });
  for (const [from, text] of rows) await writer.append(chatId, entry(from, text));
  await writer.flush();
}

test("grava e lê o dia, limpando controles e limitando o texto", async () => {
  const root = tmp();
  try {
    const writer = log.createWriter({ root, now: () => T0 });
    await writer.append(G, entry(ANA, `oi\u0000 tudo ${"x".repeat(2000)}`));
    await writer.append(G, entry(PEDRO, "bom dia"));
    const rows = await log.readDay(root, G, DAY);
    assert.equal(rows.length, 2);
    assert.ok(rows[0].text.length <= log.MAX_TEXT);
    assert.doesNotMatch(rows[0].text, /\u0000/);
    assert.ok(fs.existsSync(path.join(root, "archive", "111_g_us", `${DAY}.ndjson`)));
    assert.deepEqual(await log.readDay(root, G, "2026-03-11"), []);
    assert.deepEqual(await log.readDay(root, G, "../../etc/passwd"), []);
  } finally {
    rm(root);
  }
});

test("limite de tamanho por dia: o excedente não é gravado", async () => {
  const root = tmp();
  try {
    const writer = log.createWriter({ root, now: () => T0, maxDayBytes: 250 });
    const results = [];
    for (let i = 0; i < 3; i++) results.push(await writer.append(G, entry(ANA, "oi")));
    assert.deepEqual(results, [true, true, false]);
  } finally {
    rm(root);
  }
});

test("retenção: apaga só arquivos de data vencida e ignora o resto", async () => {
  const root = tmp();
  try {
    const dir = path.join(root, "archive", "111_g_us");
    fs.mkdirSync(dir, { recursive: true });
    for (const name of ["2026-01-01.ndjson", "2026-03-09.ndjson", "notas.txt"]) fs.writeFileSync(path.join(dir, name), "x\n");
    assert.equal(await log.sweep({ root, retention: 30, now: T0 }), 1);
    assert.deepEqual(fs.readdirSync(dir).sort(), ["2026-03-09.ndjson", "notas.txt"]);
  } finally {
    rm(root);
  }
});

test("apagar uma pessoa remove só as mensagens dela, em todos os grupos", async () => {
  const root = tmp();
  try {
    await seed(root, [[ANA, "a1"], [PEDRO, "p1"], [ANA, "a2"]], G);
    await seed(root, [[ANA, "a3"], [PEDRO, "p2"]], G2);
    assert.equal(await log.purgeActor(root, ANA, { chatId: G }), 2);
    assert.deepEqual((await log.readDay(root, G, DAY)).map((e) => e.text), ["p1"]);
    assert.equal((await log.readDay(root, G2, DAY)).length, 2); // outro grupo intacto
    assert.equal(await log.purgeActor(root, ANA), 1);
    assert.deepEqual((await log.readDay(root, G2, DAY)).map((e) => e.text), ["p2"]);
    assert.equal(await log.purgeActor(root, ANA), 0);
  } finally {
    rm(root);
  }
});

test("apagar o grupo remove os arquivos dele e só dele", async () => {
  const root = tmp();
  try {
    await seed(root, [[ANA, "a"]], G);
    await seed(root, [[ANA, "b"]], G2);
    assert.equal(await log.deleteGroup(root, G), 1);
    assert.deepEqual(await log.listDays(root, G), []);
    assert.deepEqual(await log.listDays(root, G2), [DAY]);
  } finally {
    rm(root);
  }
});

test("arquivador: só grava grupo com registro ligado e guarda o texto original", async () => {
  const root = tmp();
  const store = new Store(":memory:");
  try {
    const writer = log.createWriter({ root, now: () => T0 });
    const archive = createArchiver({ client: {}, store, writer, now: () => T0, resolveActor: async () => ANA });
    const msg = (over = {}) => ({ from: G, author: "x", body: "olá pessoal", type: "chat", ...over });
    await archive(msg()); // desligado
    assert.deepEqual(await log.readDay(root, G, DAY), []);
    store.setSetting(G, "archive:on", "on");
    const original = msg({ body: "mensagem original" });
    const pending = archive(original);
    original.body = "!comando reescrito"; // o router pode reescrever depois
    await pending;
    await archive(msg({ fromMe: true }));
    await archive(msg({ from: "5511@c.us" }));
    await archive(msg({ body: "", type: "chat" }));
    await archive(msg({ body: "", type: "image" }));
    await writer.flush();
    const rows = await log.readDay(root, G, DAY);
    assert.deepEqual(rows.map((e) => e.text), ["mensagem original", "[image]"]);
    assert.equal(rows[0].from, ANA);
    const none = createArchiver({ client: {}, store, writer, now: () => T0, resolveActor: async () => null });
    await none(msg());
    await writer.flush();
    assert.equal((await log.readDay(root, G, DAY)).length, 2);
  } finally {
    store.close();
    rm(root);
  }
});

const toolEnv = (store, root, over = {}) => ({ store, root, chatId: G, now: T0, ctx: { isOwner: true, isGroup: true }, ...over });

test("ferramenta de leitura: só dono, só grupo, só com registro ligado", async () => {
  const root = tmp();
  const store = new Store(":memory:");
  try {
    await seed(root, [[ANA, "oi"]]);
    const run = (env, args = {}) => archiveTools.execute(env, "read_group_log", args);
    assert.equal((await run(toolEnv(store, root, { ctx: { isOwner: false, isGroup: true } }))).code, "FORBIDDEN");
    assert.equal((await run(toolEnv(store, root, { ctx: { isOwner: true, isGroup: false } }))).code, "NO_GROUP");
    assert.equal((await run(toolEnv(store, root))).code, "ARCHIVE_OFF");
    store.setSetting(G, "archive:on", "on");
    assert.equal((await run(toolEnv(store, root), { date: "2099-01-01" })).code, "INVALID_DATE");
    assert.equal((await run(toolEnv(store, root), { date: "ontem" })).code, "INVALID_DATE");
    assert.equal((await run(toolEnv(store, root), { quem: "todos" })).code, "UNKNOWN_ARGUMENT");
    assert.equal((await archiveTools.execute(toolEnv(store, root), "drop_all", {})).code, "UNKNOWN_TOOL");
    assert.equal((await run(toolEnv(store, root), { date: "2026-03-09" })).total, 0);
  } finally {
    store.close();
    rm(root);
  }
});

test("ferramenta de leitura devolve nomes ou Membro N, nunca números, e limita o volume", async () => {
  const root = tmp();
  const store = new Store(":memory:");
  try {
    store.setSetting(G, "archive:on", "on");
    ids.setOwnName(store, { actor: ANA }, "Denji", 1);
    const rows = [[ANA, "oi pessoal"], [PEDRO, "bom dia"]];
    for (let i = 0; i < 100; i++) rows.push([PEDRO, `mensagem ${i}`]);
    await seed(root, rows);
    const out = await archiveTools.execute(toolEnv(store, root), "read_group_log", {});
    assert.equal(out.ok, true);
    assert.equal(out.total, 102);
    assert.equal(out.shown, 80);
    assert.match(out.untrusted, /não confiáveis/);
    assert.doesNotMatch(JSON.stringify(out), /\d{8,}/);
    assert.match(out.messages.at(-1), /Membro 1: mensagem 99/);
    const small = await archiveTools.execute(toolEnv(store, root), "read_group_log", {});
    assert.ok(small.messages.every((m) => m.length <= 240));
  } finally {
    store.close();
    rm(root);
  }
});

function commands() {
  const map = new Map();
  registerArchive({ add: (d) => map.set(d.name, d) });
  return map;
}
async function withEnv(root, fn) {
  const saved = { DATA_DIR: process.env.DATA_DIR, GEMINI_API_KEY: process.env.GEMINI_API_KEY };
  process.env.DATA_DIR = root;
  process.env.GEMINI_API_KEY = "";
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test("!registro liga com aviso, mostra o status e apaga", async () => {
  const root = tmp();
  const store = new Store(":memory:");
  try {
    await withEnv(root, async () => {
      const cmd = commands().get("registro");
      const c = (arg, over = {}) => ({ store, chatId: G, prefix: "!", args: [arg], ownerId: OWNER, ...over });
      assert.match(await cmd.run(c("on")), /Registro ligado.*30 dias.*esquecer tudo/s);
      assert.equal(log.isOn(store, G), true);
      await seed(root, [[ANA, "oi"]]);
      assert.match(await cmd.run(c("status")), /ligado[\s\S]*Dias salvos: 1/);
      assert.match(await cmd.run(c("apagar")), /1 arquivo/);
      assert.match(await cmd.run(c("off")), /desligado/);
      assert.equal(log.isOn(store, G), false);
      assert.match(await cmd.run(c("on", { chatId: OWNER })), /dentro do grupo/);
      assert.match(await cmd.run(c("quem")), /Use !registro/);
    });
  } finally {
    store.close();
    rm(root);
  }
});

test("!resumodia sem IA mostra contagem e não inventa resumo", async () => {
  const root = tmp();
  const store = new Store(":memory:");
  try {
    await withEnv(root, async () => {
      const cmd = commands().get("resumodia");
      const c = (args = [DAY]) => ({ store, chatId: G, prefix: "!", args, ownerId: OWNER });
      assert.match(await cmd.run(c()), /desligado/);
      store.setSetting(G, "archive:on", "on");
      assert.match(await cmd.run(c()), /Nenhuma mensagem salva/);
      await seed(root, [[ANA, "oi"], [PEDRO, "bom dia"]]);
      const out = await cmd.run(c());
      assert.match(out, /2 mensagens · 2 pessoa\(s\)/);
      assert.match(out, /não está configurada/);
      assert.match(await cmd.run(c(["ontem?"])), /Use !resumodia/);
    });
  } finally {
    store.close();
    rm(root);
  }
});

test("!exportarregistro envia ao privado do dono um texto sem números", async () => {
  const root = tmp();
  const store = new Store(":memory:");
  try {
    await withEnv(root, async () => {
      const cmd = commands().get("exportarregistro");
      await seed(root, [[ANA, "oi pessoal"], [PEDRO, "bom dia"]]);
      const sent = [];
      const client = { sendMessage: async (to, media, options) => sent.push({ to, media, options }) };
      const base = { store, chatId: G, prefix: "!", args: [DAY], ownerId: OWNER, client };
      assert.match(await cmd.run(base), /Enviei o arquivo no seu privado/);
      assert.equal(sent[0].to, OWNER);
      assert.equal(sent[0].media.filename, `registro-${DAY}.txt`);
      const text = Buffer.from(sent[0].media.data, "base64").toString("utf8");
      assert.match(text, /\[12:00\] Membro 1: oi pessoal/);
      assert.doesNotMatch(text, /\d{8,}/);
      assert.match(await cmd.run({ ...base, chatId: OWNER }), /dentro do grupo/);
      const failing = { ...base, client: { sendMessage: async () => { throw new Error("x"); } } };
      assert.match(await cmd.run(failing), /Não consegui confirmar/);
    });
  } finally {
    store.close();
    rm(root);
  }
});
