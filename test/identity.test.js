"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const ids = require("../src/identity/identities");
const { executeTool, declarations } = require("../src/identity/tools");

const OWNER = "5511000000001@c.us";
const ANA = "5511999999999@c.us";
const PEDRO = "5511888888888@c.us";
const BOT = "5511000000099@c.us";
const G1 = "111@g.us";
const G2 = "222@g.us";

function ctx(over = {}) {
  return {
    actor: ANA, isOwner: false, chatId: G1, isGroup: true, botId: BOT,
    mentionedJids: [], members: [OWNER, ANA, PEDRO], ...over,
  };
}
const owner = (over) => ctx({ actor: OWNER, isOwner: true, ...over });
const run = (s, c, tool, args) => executeTool(s, c, tool, args, 1000);

test("proprietário define, altera e remove o nome de outro participante", () => {
  const s = new Store(":memory:");
  const c = owner({ mentionedJids: [ANA] });
  assert.equal(run(s, c, "set_participant_custom_name", { target: "5511999999999", name: "joaotwink" }).ok, true);
  assert.equal(ids.effectiveName(s, ANA, G1), "joaotwink");
  assert.equal(run(s, c, "set_participant_custom_name", { target: "@5511999999999", name: "Denji" }).previous, "joaotwink");
  assert.equal(ids.effectiveName(s, ANA, G1), "Denji");
  assert.equal(run(s, c, "remove_participant_custom_name", { target: "Denji" }).ok, true);
  assert.equal(ids.effectiveName(s, ANA, G1), null);
  const log = s.all("SELECT actor,action FROM participant_identity_audit ORDER BY id");
  assert.deepEqual(log.map((l) => l.action), ["set", "update", "remove"]);
  assert.ok(log.every((l) => l.actor === OWNER));
  s.close();
});

test("usuário comum define e altera o próprio nome", () => {
  const s = new Store(":memory:");
  assert.equal(run(s, ctx(), "set_own_custom_name", { name: "Denji" }).ok, true);
  assert.equal(run(s, ctx(), "set_own_custom_name", { name: "Kobeni" }).previous, "Denji");
  assert.equal(ids.effectiveName(s, ANA, G2), "Kobeni"); // nome próprio é global
  s.close();
});

test("usuário comum não altera, remove nem resolve identidade de terceiros", () => {
  const s = new Store(":memory:");
  const c = ctx({ mentionedJids: [PEDRO] });
  for (const [tool, args] of [
    ["set_participant_custom_name", { target: "5511888888888", name: "Aki" }],
    ["remove_participant_custom_name", { target: "5511888888888" }],
    ["resolve_participant_identity", { target: "5511888888888" }],
  ])
    assert.equal(run(s, c, tool, args).code, "FORBIDDEN");
  assert.equal(ids.effectiveName(s, PEDRO, G1), null);
  s.close();
});

test("o modelo não consegue informar JID de remetente nem papel de dono", () => {
  const s = new Store(":memory:");
  assert.equal(run(s, ctx(), "set_own_custom_name", { name: "Power", jid: PEDRO }).code, "UNKNOWN_ARGUMENT");
  assert.equal(run(s, ctx(), "set_own_custom_name", { name: "Power", is_owner: "true" }).code, "UNKNOWN_ARGUMENT");
  assert.equal(ids.effectiveName(s, PEDRO, G1), null);
  s.close();
});

test("buildContext calcula o dono no backend", () => {
  const s = new Store(":memory:");
  const base = { store: s, ownerId: OWNER, botId: BOT, chatId: G1, isGroup: true };
  assert.equal(ids.buildContext({ ...base, actor: ANA }).isOwner, false);
  assert.equal(ids.buildContext({ ...base, actor: OWNER }).isOwner, true);
  s.setSetting("owners", ANA, "on");
  assert.equal(ids.buildContext({ ...base, actor: ANA }).isOwner, true);
  assert.equal(ids.buildContext({ ...base, actor: "Dono" }).isOwner, false);
  s.close();
});

test("apelido salvo resolve para o JID, inclusive depois de reiniciar", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ident-"));
  const file = path.join(dir, "bot.db");
  try {
    let s = new Store(file);
    run(s, owner({ mentionedJids: [ANA] }), "set_participant_custom_name", { target: "5511999999999", name: "joaotwink" });
    s.close();
    s = new Store(file);
    const r = run(s, owner(), "resolve_participant_identity", { target: "JoaoTwink" });
    assert.deepEqual([r.ok, r.jid], [true, ANA]);
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("nome repetido no mesmo escopo é recusado", () => {
  const s = new Store(":memory:");
  const c = owner({ mentionedJids: [ANA, PEDRO] });
  run(s, c, "set_participant_custom_name", { target: "5511999999999", name: "Aki" });
  assert.equal(run(s, c, "set_participant_custom_name", { target: "5511888888888", name: "aki" }).code, "NAME_TAKEN");
  assert.equal(run(s, c, "set_participant_custom_name", { target: "5511888888888", name: "A.k.i" }).code, "NAME_TAKEN");
  s.close();
});

test("mesmo apelido em escopos diferentes pergunta qual participante", () => {
  const s = new Store(":memory:");
  run(s, ctx({ actor: PEDRO }), "set_own_custom_name", { name: "Aki" }); // global
  run(s, owner({ mentionedJids: [ANA] }), "set_participant_custom_name", { target: "5511999999999", name: "Aki" }); // grupo 1
  const r = run(s, owner(), "resolve_participant_identity", { target: "aki" });
  assert.equal(r.code, "AMBIGUOUS_TARGET");
  assert.equal(r.candidates.length, 2);
  // Em outro grupo só existe o global.
  const other = run(s, owner({ chatId: G2, members: [OWNER, PEDRO] }), "resolve_participant_identity", { target: "aki" });
  assert.equal(other.jid, PEDRO);
  s.close();
});

test("nome de grupo não vaza para outro grupo", () => {
  const s = new Store(":memory:");
  run(s, owner({ mentionedJids: [ANA] }), "set_participant_custom_name", { target: "5511999999999", name: "Aki" });
  assert.equal(ids.effectiveName(s, ANA, G1), "Aki");
  assert.equal(ids.effectiveName(s, ANA, G2), null);
  s.close();
});

test("nome do proprietário prevalece sobre o escolhido pela pessoa", () => {
  const s = new Store(":memory:");
  run(s, ctx(), "set_own_custom_name", { name: "Denji" });
  run(s, owner({ mentionedJids: [ANA] }), "set_participant_custom_name", { target: "5511999999999", name: "Aki" });
  assert.equal(ids.effectiveName(s, ANA, G1), "Aki");
  assert.equal(ids.resolveByName(s, "Denji", { chatId: G1 }).status, "not_found");
  assert.equal(ids.resolveByName(s, "Denji", { chatId: G2 }).status, "found");
  s.close();
});

test("participante que saiu do grupo não é escolhido", () => {
  const s = new Store(":memory:");
  run(s, owner({ mentionedJids: [ANA] }), "set_participant_custom_name", { target: "5511999999999", name: "Aki" });
  const r = run(s, owner({ members: [OWNER, PEDRO] }), "resolve_participant_identity", { target: "Aki" });
  assert.equal(r.code, "TARGET_LEFT_GROUP");
  s.close();
});

test("número digitado sem menção real nem participante é recusado", () => {
  const s = new Store(":memory:");
  const r = run(s, owner(), "set_participant_custom_name", { target: "5511777777777", name: "Fantasma" });
  assert.equal(r.code, "TARGET_UNVERIFIED");
  assert.equal(s.all("SELECT * FROM participant_identities").length, 0);
  s.close();
});

test("nomes de personificação, homoglifos e números são recusados", () => {
  const s = new Store(":memory:");
  for (const name of ["Quanxi", "quanxi_bot", "Dono", "Admin", "12345678", "Аdmin2", "аki", "a", "x".repeat(33), "um dois três quatro", "@todos"]) {
    const r = run(s, ctx(), "set_own_custom_name", { name });
    assert.equal(r.ok, false, name);
  }
  assert.equal(s.all("SELECT * FROM participant_identities").length, 0);
  s.close();
});

test("alvo protegido: não renomeia o bot", () => {
  const s = new Store(":memory:");
  const r = run(s, owner({ members: [OWNER, BOT] }), "set_participant_custom_name", { target: "5511000000099", name: "Robo" });
  assert.equal(r.code, "PROTECTED_TARGET");
  s.close();
});

test("declarações de ferramenta cobrem as seis operações", () => {
  assert.deepEqual(
    declarations().map((d) => d.name).sort(),
    ["get_participant_custom_name", "list_custom_names", "remove_participant_custom_name", "resolve_participant_identity", "set_own_custom_name", "set_participant_custom_name"],
  );
  const own = declarations().find((d) => d.name === "set_own_custom_name");
  assert.deepEqual(Object.keys(own.parameters.properties), ["name"]);
});

test("listar: dono vê o escopo; usuário comum vê só o próprio", () => {
  const s = new Store(":memory:");
  run(s, ctx(), "set_own_custom_name", { name: "Denji" });
  run(s, ctx({ actor: PEDRO }), "set_own_custom_name", { name: "Aki" });
  assert.equal(run(s, owner(), "list_custom_names", {}).names.length, 2);
  const mine = run(s, ctx(), "list_custom_names", {}).names;
  assert.deepEqual(mine.map((n) => n.jid), [ANA]);
  s.close();
});
