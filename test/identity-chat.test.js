"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const chat = require("../src/identity/chat");
const ids = require("../src/identity/identities");

const OWNER = "5511000000001@c.us";
const ANA = "5511999999999@c.us";
const BOT = "5511000000099@c.us";

const prep = (store, over = {}) =>
  chat.prepare({
    client: {}, store, group: false, actor: ANA, ownerId: OWNER, botId: BOT,
    text: "salve meu nome como Denji", isActive: () => true,
    message: { from: ANA, mentionedIds: [] }, ...over,
  });

test("mensagem sem intenção de nome não oferece ferramentas", async () => {
  const s = new Store(":memory:");
  assert.equal(await prep(s, { text: "qual a capital da França?" }), null);
  s.close();
});

test("usuário comum recebe 3 ferramentas; proprietário recebe as 6", async () => {
  const s = new Store(":memory:");
  const common = await prep(s);
  assert.deepEqual(common.declarations.map((d) => d.name).sort(), ["get_participant_custom_name", "list_custom_names", "set_own_custom_name"]);
  const owner = await prep(s, { actor: OWNER, message: { from: OWNER, mentionedIds: [] } });
  assert.equal(owner.declarations.length, 6);
  s.close();
});

test("ferramenta de dono pedida por usuário comum é recusada pelo executor", async () => {
  const s = new Store(":memory:");
  const common = await prep(s);
  const r = common.execute("set_participant_custom_name", { target: "5511888888888", name: "Aki" });
  assert.equal(r.code, "FORBIDDEN");
  s.close();
});

test("o executor grava o nome do remetente real, e só dele", async () => {
  const s = new Store(":memory:");
  const common = await prep(s);
  assert.equal(common.execute("set_own_custom_name", { name: "Denji" }).ok, true);
  assert.equal(ids.effectiveName(s, ANA, null), "Denji");
  assert.equal(common.execute("set_own_custom_name", { name: "Aki", jid: OWNER }).code, "UNKNOWN_ARGUMENT");
  assert.equal(ids.effectiveName(s, OWNER, null), null);
  s.close();
});

test("o contexto enviado ao modelo traz o nome salvo e as menções verificadas", async () => {
  const s = new Store(":memory:");
  (await prep(s)).execute("set_own_custom_name", { name: "Denji" });
  const again = await prep(s, { message: { from: ANA, mentionedIds: [OWNER] } });
  assert.match(again.system, /nome salvo = "Denji"/);
  assert.match(again.system, /5511000000001/);
  s.close();
});

test("summarize não inventa sucesso", () => {
  assert.equal(chat.summarize([]), "");
  assert.equal(chat.summarize([{ ok: true }]), "Feito.");
  assert.equal(chat.summarize([{ ok: false, message: "Esse nome já está em uso neste escopo." }]), "Esse nome já está em uso neste escopo.");
});
