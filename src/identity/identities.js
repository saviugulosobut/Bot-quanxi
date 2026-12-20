"use strict";
// Identidades personalizadas de participantes (nomes/apelidos internos do bot).
// O banco é a fonte da verdade. Nada aqui confia em texto vindo do Gemini:
// quem chama passa um contexto (ctx) montado pelo backend a partir do evento
// do WhatsApp. Formato de JID do projeto: "<número>@c.us" (o router já
// converte @lid em número antes de chegar aqui).
const GLOBAL = "global";
const JID = /^\d{5,20}@c\.us$/;
const NAME_RE = /^[\p{Script=Latin}0-9][\p{Script=Latin}0-9 _.-]*$/u;
const RESERVED = new Set([
  "quanxi", "bot", "dono", "owner", "proprietario", "admin", "administrador",
  "administrator", "moderador", "todos", "everyone", "all", "here", "sistema",
  "system", "gemini", "whatsapp",
]);

class IdentityError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = "IdentityError";
    this.code = code;
    if (details) this.details = details;
  }
}

function migrate(store) {
  store.db.exec(`
    CREATE TABLE IF NOT EXISTS participant_identities (
      jid TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('self','owner')),
      custom_name TEXT NOT NULL,
      name_key TEXT NOT NULL,
      created_by TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(jid, scope_id, source),
      CHECK(source<>'self' OR scope_id='${GLOBAL}')
    );
    CREATE UNIQUE INDEX IF NOT EXISTS participant_identities_name
      ON participant_identities(scope_id, name_key);
    CREATE INDEX IF NOT EXISTS participant_identities_key
      ON participant_identities(name_key);
    CREATE TABLE IF NOT EXISTS participant_identity_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at INTEGER NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      old_name TEXT,
      new_name TEXT
    );
    CREATE INDEX IF NOT EXISTS participant_identity_audit_target
      ON participant_identity_audit(target, id DESC);
  `);
}
const migrated = new WeakSet();
function ready(store) {
  if (!migrated.has(store)) {
    migrate(store);
    migrated.add(store);
  }
}

// Chave de busca: sem acento, minúsculas, sem separadores.
function lookupKey(raw) {
  return String(raw ?? "")
    .normalize("NFKC")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s_.-]+/g, "");
}

function validateName(raw) {
  const bad = (why) => new IdentityError("INVALID_NAME", why);
  if (typeof raw !== "string") throw bad("O nome precisa ser um texto.");
  const display = raw
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")
    .trim();
  if (display.length < 2 || display.length > 32)
    throw bad("O nome deve ter de 2 a 32 caracteres.");
  if (display.split(" ").length > 3)
    throw bad("Use no máximo 3 palavras.");
  if (!NAME_RE.test(display))
    throw bad("Use apenas letras latinas, números, espaço, _ . ou -.");
  const key = lookupKey(display);
  if (!/\p{L}/u.test(key)) throw bad("O nome precisa ter ao menos uma letra.");
  if (RESERVED.has(key) || key.startsWith("quanxi"))
    throw new IdentityError("RESERVED_NAME", "Esse nome é reservado.");
  return { display, key };
}

const validJid = (jid) => typeof jid === "string" && JID.test(jid);

function requireActor(ctx) {
  if (!ctx || !validJid(ctx.actor))
    throw new IdentityError("NO_ACTOR", "Remetente não verificado.");
}
function requireOwner(ctx) {
  requireActor(ctx);
  if (ctx.isOwner !== true)
    throw new IdentityError(
      "FORBIDDEN",
      "Somente o proprietário pode administrar nomes de outras pessoas.",
    );
}

// Mesma regra do router: dono principal ou dono adicionado em settings.
function buildContext({ store, ownerId, botId, actor, chatId, isGroup, mentionedJids, members }) {
  const isOwner =
    validJid(actor) &&
    (actor === ownerId || store.setting("owners", actor) === "on");
  return {
    actor,
    isOwner,
    chatId,
    isGroup: !!isGroup,
    botId,
    mentionedJids: (mentionedJids || []).filter(validJid),
    members: Array.isArray(members) ? members.filter(validJid) : null,
  };
}

function audit(store, { at, actor, action, target, scopeId, oldName, newName }) {
  store.run(
    "INSERT INTO participant_identity_audit(at,actor,action,target,scope_id,old_name,new_name) VALUES(?,?,?,?,?,?,?)",
    at, actor, action, target, scopeId, oldName ?? null, newName ?? null,
  );
}

function writeName(store, { jid, scopeId, source, name, actor, now }) {
  ready(store);
  const { display, key } = validateName(name);
  return store.tx(() => {
    const old = store.get(
      "SELECT custom_name FROM participant_identities WHERE jid=? AND scope_id=? AND source=?",
      jid, scopeId, source,
    );
    const clash = store.get(
      "SELECT 1 AS x FROM participant_identities WHERE scope_id=? AND name_key=? AND NOT (jid=? AND source=?)",
      scopeId, key, jid, source,
    );
    if (clash)
      throw new IdentityError("NAME_TAKEN", "Esse nome já está em uso neste escopo.");
    store.run(
      `INSERT INTO participant_identities(jid,scope_id,source,custom_name,name_key,created_by,updated_by,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?)
       ON CONFLICT(jid,scope_id,source) DO UPDATE SET custom_name=excluded.custom_name,
         name_key=excluded.name_key,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
      jid, scopeId, source, display, key, actor, actor, now, now,
    );
    audit(store, {
      at: now, actor, action: old ? "update" : "set", target: jid, scopeId,
      oldName: old?.custom_name, newName: display,
    });
    return { name: display, previous: old?.custom_name ?? null, scope: scopeId };
  });
}

function scopeFor(ctx, scope) {
  if (scope === "global") return GLOBAL;
  if (scope === undefined || scope === "group") {
    if (ctx.isGroup) return ctx.chatId;
    if (scope === "group")
      throw new IdentityError("NO_GROUP", "Escopo de grupo exige um grupo.");
    return GLOBAL;
  }
  throw new IdentityError("INVALID_SCOPE", "Escopo inválido.");
}

// O alvo é sempre o remetente: não existe parâmetro de JID aqui.
function setOwnName(store, ctx, name, now = Date.now()) {
  requireActor(ctx);
  return writeName(store, { jid: ctx.actor, scopeId: GLOBAL, source: "self", name, actor: ctx.actor, now });
}

function setParticipantName(store, ctx, { jid, name, scope }, now = Date.now()) {
  requireOwner(ctx);
  if (!validJid(jid))
    throw new IdentityError("TARGET_UNVERIFIED", "Participante não identificado.");
  if (jid === ctx.botId)
    throw new IdentityError("PROTECTED_TARGET", "Não é possível renomear o bot.");
  return writeName(store, {
    jid, scopeId: scopeFor(ctx, scope), source: "owner", name, actor: ctx.actor, now,
  });
}

function deleteRow(store, ctx, { jid, scopeId, source, now }) {
  ready(store);
  return store.tx(() => {
    const old = store.get(
      "SELECT custom_name FROM participant_identities WHERE jid=? AND scope_id=? AND source=?",
      jid, scopeId, source,
    );
    if (!old)
      throw new IdentityError("NAME_NOT_FOUND", "Nenhum nome salvo para remover.");
    store.run(
      "DELETE FROM participant_identities WHERE jid=? AND scope_id=? AND source=?",
      jid, scopeId, source,
    );
    audit(store, { at: now, actor: ctx.actor, action: "remove", target: jid, scopeId, oldName: old.custom_name });
    return { removed: old.custom_name, scope: scopeId };
  });
}

function removeOwnName(store, ctx, now = Date.now()) {
  requireActor(ctx);
  return deleteRow(store, ctx, { jid: ctx.actor, scopeId: GLOBAL, source: "self", now });
}

function removeParticipantName(store, ctx, { jid, scope, source }, now = Date.now()) {
  requireOwner(ctx);
  if (!validJid(jid))
    throw new IdentityError("TARGET_UNVERIFIED", "Participante não identificado.");
  if (source === "self")
    return deleteRow(store, ctx, { jid, scopeId: GLOBAL, source: "self", now });
  return deleteRow(store, ctx, { jid, scopeId: scopeFor(ctx, scope), source: "owner", now });
}

// Prioridade: dono no grupo > dono global > nome escolhido pela própria pessoa.
function effectiveName(store, jid, chatId) {
  ready(store);
  const rows = store.all(
    "SELECT custom_name,scope_id,source FROM participant_identities WHERE jid=? AND scope_id IN (?,?)",
    jid, chatId || GLOBAL, GLOBAL,
  );
  const rank = (r) => (r.source === "owner" ? (r.scope_id === GLOBAL ? 1 : 0) : 2);
  rows.sort((a, b) => rank(a) - rank(b));
  return rows[0]?.custom_name ?? null;
}

// Procura por apelido. members (opcional) é a lista atual do grupo.
function resolveByName(store, rawName, { chatId, members } = {}) {
  ready(store);
  const key = lookupKey(rawName);
  if (!key) return { status: "not_found" };
  const rows = store.all(
    "SELECT DISTINCT jid FROM participant_identities WHERE name_key=? AND scope_id IN (?,?)",
    key, chatId || GLOBAL, GLOBAL,
  );
  // O nome precisa ser o efetivo: se o dono renomeou a pessoa neste grupo,
  // o apelido antigo deixa de apontar para ela.
  let found = rows
    .map((r) => ({ jid: r.jid, name: effectiveName(store, r.jid, chatId) }))
    .filter((c) => c.name && lookupKey(c.name) === key);
  if (Array.isArray(members) && found.length) {
    const present = found.filter((c) => members.includes(c.jid));
    if (!present.length) return { status: "left_group" };
    found = present;
  }
  if (!found.length) return { status: "not_found" };
  if (found.length > 1) return { status: "ambiguous", candidates: found };
  return { status: "found", ...found[0] };
}

function listNames(store, ctx, { scope } = {}) {
  requireActor(ctx);
  ready(store);
  if (!ctx.isOwner)
    return store
      .all(
        "SELECT jid,custom_name,scope_id,source FROM participant_identities WHERE jid=? ORDER BY scope_id",
        ctx.actor,
      )
      .map((r) => ({ jid: r.jid, name: r.custom_name, scope: r.scope_id, source: r.source }));
  const scopes = scope === "global" ? [GLOBAL] : [scopeFor(ctx, "group" === scope ? scope : undefined), GLOBAL];
  return store
    .all(
      `SELECT jid,custom_name,scope_id,source FROM participant_identities
       WHERE scope_id IN (${scopes.map(() => "?").join(",")}) ORDER BY scope_id,custom_name LIMIT 100`,
      ...scopes,
    )
    .map((r) => ({ jid: r.jid, name: r.custom_name, scope: r.scope_id, source: r.source }));
}

module.exports = {
  GLOBAL, IdentityError, migrate, validateName, lookupKey, validJid, buildContext,
  setOwnName, setParticipantName, removeOwnName, removeParticipantName,
  effectiveName, resolveByName, listNames,
};
