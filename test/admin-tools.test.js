"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const ids = require("../src/identity/identities");
const admin = require("../src/admin/tools");
const confirmations = require("../src/admin/confirmations");
const { runConfirmed } = require("../src/admin/confirm");

const OWNER = "5511000000001@c.us";
const BOT = "5511000000099@c.us";
const ANA = "5511999999999@c.us";
const ANA_LID = "777@lid";
const PEDRO = "5511888888888@c.us";
const CRIADOR = "5511555555555@c.us";
const G = "111@g.us";

const member = (id, admin = false, superAdmin = false) => ({ id: { _serialized: id }, isAdmin: admin || superAdmin, isSuperAdmin: superAdmin });

function setup({ botAdmin = true } = {}) {
  const store = new Store(":memory:");
  confirmations.clear();
  const calls = [];
  const chat = {
    name: "Grupo", description: "desc",
    participants: [member(OWNER), member(BOT, botAdmin), member(ANA_LID), member(PEDRO), member(CRIADOR, true, true)],
    removeParticipants: async (x) => { calls.push(["remove", x]); },
    promoteParticipants: async (x) => { calls.push(["promote", x]); },
    demoteParticipants: async (x) => { calls.push(["demote", x]); },
    setSubject: async () => true,
    setDescription: async () => true,
    setMessagesAdminsOnly: async () => true,
  };
  const rawByPn = new Map([[OWNER, OWNER], [BOT, BOT], [ANA, ANA_LID], [PEDRO, PEDRO], [CRIADOR, CRIADOR]]);
  const roster = { chat, members: [...rawByPn.keys()], rawByPn };
  const make = (over = {}) => ({
    store, chat, roster, botIds: [BOT], ownerId: OWNER, actor: OWNER, chatId: G, now: 1000,
    identityCtx: ids.buildContext({ store, ownerId: OWNER, botId: BOT, actor: over.actor || OWNER, chatId: G, isGroup: true, mentionedJids: [ANA], members: roster.members }),
    ...over,
  });
  return { store, chat, calls, roster, make };
}

test("banir só prepara: não remove ninguém e pede confirmação", async () => {
  const { chat, calls, make } = setup();
  const r = await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  assert.equal(r.ok, true);
  assert.equal(r.status, "awaiting_confirmation");
  assert.deepEqual(calls, []);
  assert.equal(confirmations.any(G, 1000), true);
  void chat;
});

test("usuário comum não prepara nenhuma ação administrativa", async () => {
  const { calls, make } = setup();
  for (const [tool, args] of [["ban_participant", { target: "5511999999999" }], ["promote_participant", { target: "5511999999999" }], ["change_group_name", { name: "X1" }], ["set_group_announcement", {}]]) {
    const r = await admin.execute(make({ actor: PEDRO }), tool, args);
    assert.equal(r.code, "FORBIDDEN", tool);
  }
  assert.equal(confirmations.any(G, 1000), false);
  assert.deepEqual(calls, []);
});

test("banir por apelido salvo usa o id bruto (lid) do participante", async () => {
  const { store, make } = setup();
  ids.setParticipantName(store, ids.buildContext({ store, ownerId: OWNER, botId: BOT, actor: OWNER, chatId: G, isGroup: true }), { jid: ANA, name: "joaotwink" }, 1);
  const r = await admin.execute(make(), "ban_participant", { target: "joaotwink" });
  assert.equal(r.ok, true);
  assert.equal(r.target_name, "joaotwink");
  assert.equal(confirmations.take(G, OWNER, 1000).raw, ANA_LID);
});

test("apelido ambíguo não escolhe ninguém", async () => {
  const { store, make } = setup();
  const ownerCtx = ids.buildContext({ store, ownerId: OWNER, botId: BOT, actor: OWNER, chatId: G, isGroup: true });
  ids.setParticipantName(store, ownerCtx, { jid: ANA, name: "Aki" }, 1);
  ids.setOwnName(store, ids.buildContext({ store, ownerId: OWNER, botId: BOT, actor: PEDRO, chatId: G, isGroup: true }), "Aki", 2);
  const r = await admin.execute(make(), "ban_participant", { target: "aki" });
  assert.equal(r.code, "AMBIGUOUS_TARGET");
  assert.equal(confirmations.any(G, 1000), false);
});

test("alvos protegidos não são preparados: dono, bot e criador do grupo", async () => {
  const { make } = setup();
  for (const target of ["5511000000001", "5511000000099", "5511555555555"]) {
    const r = await admin.execute(make({ identityCtx: { ...make().identityCtx, mentionedJids: [OWNER, BOT, CRIADOR] } }), "ban_participant", { target });
    assert.equal(r.code, "PROTECTED_TARGET", target);
  }
  assert.equal(confirmations.any(G, 1000), false);
});

test("bot sem ser administrador não prepara nada", async () => {
  const { make } = setup({ botAdmin: false });
  const r = await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  assert.equal(r.code, "BOT_NOT_ADMIN");
});

test("promover quem já é admin e rebaixar quem não é são recusados", async () => {
  const { make } = setup();
  const ctx = { ...make().identityCtx, mentionedJids: [CRIADOR, PEDRO] };
  assert.equal((await admin.execute(make({ identityCtx: ctx }), "promote_participant", { target: "5511555555555" })).code, "ALREADY_ADMIN");
  assert.equal((await admin.execute(make({ identityCtx: ctx }), "demote_participant", { target: "5511888888888" })).code, "NOT_ADMIN");
});

test("confirmar executa, relê o grupo e só então anuncia sucesso", async () => {
  const { chat, calls, roster, make, store } = setup();
  await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  let reads = 0;
  const gone = { ...roster, chat: { ...chat, participants: chat.participants.filter((p) => p.id._serialized !== ANA_LID) } };
  const out = await runConfirmed({
    client: {}, store, message: { from: G }, actor: OWNER, ownerId: OWNER, botIds: [BOT], now: 2000,
    roster: async () => (++reads === 1 ? roster : gone), wait: async () => {},
  });
  assert.deepEqual(calls, [["remove", [ANA_LID]]]);
  assert.match(out, /confirmou que a pessoa saiu/);
  assert.equal(store.get("SELECT COUNT(*) AS n FROM moderation_history").n, 1);
});

test("se o WhatsApp não mostra a mudança, não diz que deu certo", async () => {
  const { calls, roster, make, store } = setup();
  await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  const out = await runConfirmed({
    client: {}, store, message: { from: G }, actor: OWNER, ownerId: OWNER, botIds: [BOT], now: 2000,
    roster: async () => roster, wait: async () => {},
  });
  assert.equal(calls.length, 1);
  assert.doesNotMatch(out, /Feito/);
  assert.match(out, /ainda não mostra/);
  assert.equal(store.get("SELECT COUNT(*) AS n FROM moderation_history").n, 0);
});

test("confirmação: outra pessoa, expirada ou cancelada não executa", async () => {
  const { calls, roster, make, store } = setup();
  const run = (over) => runConfirmed({ client: {}, store, message: { from: G }, actor: OWNER, ownerId: OWNER, botIds: [BOT], now: 2000, roster: async () => roster, wait: async () => {}, ...over });
  await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  assert.equal(await run({ actor: PEDRO }), null); // não consome a operação do dono
  assert.equal(await run({ now: 999999 }), null); // expirada
  await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  assert.match(await run({ cancel: true }), /Cancelado/);
  assert.equal(await run({}), null);
  assert.deepEqual(calls, []);
});

test("quem perdeu o status de proprietário não confirma", async () => {
  const { calls, roster, make, store } = setup();
  await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  const out = await runConfirmed({ client: {}, store, message: { from: G }, actor: OWNER, ownerId: "outro@c.us", botIds: [BOT], now: 2000, roster: async () => roster, wait: async () => {} });
  assert.match(out, /Só o proprietário/);
  assert.deepEqual(calls, []);
});

test("se o alvo saiu ou virou protegido até a confirmação, nada é feito", async () => {
  const { chat, calls, roster, make, store } = setup();
  await admin.execute(make(), "ban_participant", { target: "5511999999999" });
  const left = { ...roster, chat: { ...chat, participants: chat.participants.filter((p) => p.id._serialized !== ANA_LID) } };
  const out = await runConfirmed({ client: {}, store, message: { from: G }, actor: OWNER, ownerId: OWNER, botIds: [BOT], now: 2000, roster: async () => left, wait: async () => {} });
  assert.match(out, /não está no grupo/);
  assert.deepEqual(calls, []);
});

test("nome e descrição: só declaram sucesso quando o WhatsApp confirma", async () => {
  const { chat, make } = setup();
  assert.equal((await admin.execute(make(), "change_group_name", { name: "Família" })).ok, true);
  chat.setSubject = async () => false;
  assert.equal((await admin.execute(make(), "change_group_name", { name: "Família" })).code, "WHATSAPP_REFUSED");
  chat.setDescription = async () => undefined;
  assert.equal((await admin.execute(make(), "change_group_description", { description: "Nova" })).code, "WHATSAPP_UNCONFIRMED");
  chat.setMessagesAdminsOnly = async () => { throw new Error("x"); };
  assert.equal((await admin.execute(make(), "set_group_announcement", {})).code, "WHATSAPP_ERROR");
});

test("consultas não revelam números", async () => {
  const { store, make } = setup();
  ids.setParticipantName(store, ids.buildContext({ store, ownerId: OWNER, botId: BOT, actor: OWNER, chatId: G, isGroup: true }), { jid: CRIADOR, name: "Chefe" }, 1);
  const env = make({ actor: PEDRO });
  const info = await admin.execute(env, "get_group_info", {});
  const people = await admin.execute(env, "get_group_participants", {});
  const admins = await admin.execute(env, "get_group_admins", {});
  assert.deepEqual([info.participants, info.admins], [5, 2]);
  assert.equal(people.count, 5);
  assert.deepEqual(admins.saved_names, ["Chefe"]);
  assert.doesNotMatch(JSON.stringify([info, people, admins]), /\d{8,}/);
});

test("parâmetros extras e ferramentas desconhecidas são recusados", async () => {
  const { make } = setup();
  assert.equal((await admin.execute(make(), "ban_participant", { target: "5511999999999", force: "true" })).code, "UNKNOWN_ARGUMENT");
  assert.equal((await admin.execute(make(), "delete_everything", {})).code, "UNKNOWN_TOOL");
  assert.equal((await admin.execute(make(), "constructor", {})).code, "UNKNOWN_TOOL");
});

test("declarações: leitura para todos, ações só quando pedido para proprietário", () => {
  assert.deepEqual(admin.declarations({ mutating: false }).map((d) => d.name).sort(), ["get_group_admins", "get_group_info", "get_group_participants"]);
  assert.equal(admin.declarations({ mutating: true }).length, 10);
});
