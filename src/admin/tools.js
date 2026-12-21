"use strict";
// Ferramentas administrativas para o Gemini. O modelo só escolhe a ferramenta;
// quem decide e executa é o backend. Nada que remova ou promova alguém roda
// direto: as ferramentas apenas PREPARAM a ação e exigem que o proprietário
// responda "confirmar" (veja confirm.js, que revalida e verifica o resultado).
const ids = require("../identity/identities");
const { resolveTarget } = require("../identity/tools");
const confirmations = require("./confirmations");
const privacy = require("../core/privacy");
const { IdentityError } = ids;

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
const TARGET = {
  type: "STRING",
  description: "Participante: número de uma menção real ou apelido já salvo.",
};
const LABEL = {
  ban_participant: "remover do grupo",
  promote_participant: "promover a administrador",
  demote_participant: "remover o cargo de administrador",
};
const DEFS = {
  ban_participant: {
    owner: true,
    description: "(Só proprietário) Prepara a remoção de um participante. NÃO executa: o usuário precisa confirmar.",
    properties: { target: TARGET },
    required: ["target"],
    run: (env, a) => stage(env, "ban_participant", a),
  },
  promote_participant: {
    owner: true,
    description: "(Só proprietário) Prepara a promoção a administrador. NÃO executa: o usuário precisa confirmar.",
    properties: { target: TARGET },
    required: ["target"],
    run: (env, a) => stage(env, "promote_participant", a),
  },
  demote_participant: {
    owner: true,
    description: "(Só proprietário) Prepara a remoção do cargo de administrador. NÃO executa: o usuário precisa confirmar.",
    properties: { target: TARGET },
    required: ["target"],
    run: (env, a) => stage(env, "demote_participant", a),
  },
  change_group_name: {
    owner: true,
    description: "(Só proprietário) Altera o nome do grupo.",
    properties: { name: { type: "STRING", description: "Novo nome." } },
    required: ["name"],
    run: async (env, a) => {
      const name = text(a.name, 100);
      requireBotAdmin(env);
      await apply(() => env.chat.setSubject(name));
      return { changed: "name" };
    },
  },
  change_group_description: {
    owner: true,
    description: "(Só proprietário) Altera a descrição do grupo.",
    properties: { description: { type: "STRING", description: "Nova descrição." } },
    required: ["description"],
    run: async (env, a) => {
      const value = text(a.description, 1000);
      requireBotAdmin(env);
      await apply(() => env.chat.setDescription(value));
      return { changed: "description" };
    },
  },
  set_group_announcement: {
    owner: true,
    description: "(Só proprietário) Fecha o grupo: só administradores enviam mensagens.",
    properties: {},
    required: [],
    run: async (env) => {
      requireBotAdmin(env);
      await apply(() => env.chat.setMessagesAdminsOnly(true));
      return { changed: "announcement_only", value: true };
    },
  },
  set_group_not_announcement: {
    owner: true,
    description: "(Só proprietário) Reabre o grupo: todos podem enviar mensagens.",
    properties: {},
    required: [],
    run: async (env) => {
      requireBotAdmin(env);
      await apply(() => env.chat.setMessagesAdminsOnly(false));
      return { changed: "announcement_only", value: false };
    },
  },
  get_group_info: {
    owner: false,
    description: "Informa nome, descrição e quantidade de participantes e administradores.",
    properties: {},
    required: [],
    run: (env) => ({
      name: String(env.chat.name || "").slice(0, 100),
      description: String(env.chat.description || "").slice(0, 300),
      participants: env.chat.participants.length,
      admins: env.chat.participants.filter(adminOf).length,
    }),
  },
  get_group_participants: {
    owner: false,
    description: "Informa quantos participantes há e quais têm nome personalizado salvo (não revela números).",
    properties: {},
    required: [],
    run: (env) => ({
      count: env.chat.participants.length,
      saved_names: savedNames(env, [...env.roster.rawByPn.keys()]),
    }),
  },
  get_group_admins: {
    owner: false,
    description: "Informa quantos administradores há e quais têm nome personalizado salvo (não revela números).",
    properties: {},
    required: [],
    run: (env) => {
      const pnByRaw = new Map([...env.roster.rawByPn].map(([pn, raw]) => [raw, pn]));
      const admins = env.chat.participants.filter(adminOf);
      const pns = admins.map((p) => pnByRaw.get(p.id?._serialized)).filter(Boolean);
      return {
        count: admins.length,
        saved_names: savedNames(env, pns),
        bot_is_admin: botIsAdmin(env.chat, env.botIds),
      };
    },
  },
};

const adminOf = (p) => !!(p && (p.isAdmin || p.isSuperAdmin));
const findMember = (chat, raw) =>
  (chat?.participants || []).find((p) => p.id?._serialized === raw);
function botIsAdmin(chat, botIds) {
  return (chat?.participants || []).some(
    (p) => botIds.includes(p.id?._serialized) && adminOf(p),
  );
}
function requireBotAdmin(env) {
  if (!botIsAdmin(env.chat, env.botIds))
    throw new IdentityError("BOT_NOT_ADMIN", "O bot precisa ser administrador do grupo para isso.");
}
function savedNames(env, pns) {
  return pns
    .map((pn) => ids.effectiveName(env.store, pn, env.chatId))
    .filter(Boolean)
    .slice(0, 50);
}
function text(value, max) {
  const clean = String(value).replace(CONTROL, " ").replace(/\s+/g, " ").trim();
  if (!clean) throw new IdentityError("INVALID_ARGUMENTS", "O texto está vazio.");
  if (clean.length > max)
    throw new IdentityError("INVALID_ARGUMENTS", `O texto passa de ${max} caracteres.`);
  return clean;
}
// true confirma; false é recusa; qualquer outra coisa não é confirmação.
async function apply(call) {
  let value;
  try {
    value = await call();
  } catch {
    throw new IdentityError("WHATSAPP_ERROR", "O WhatsApp devolveu um erro.");
  }
  if (value === true) return;
  if (value === false)
    throw new IdentityError("WHATSAPP_REFUSED", "O WhatsApp recusou a alteração.");
  throw new IdentityError(
    "WHATSAPP_UNCONFIRMED",
    "O WhatsApp não confirmou o resultado. Confira o estado antes de repetir.",
  );
}

// Alvos que nunca podem ser removidos ou rebaixados; o mesmo teste roda de
// novo na hora da confirmação.
function checkTarget(env, tool, jid, raw) {
  const member = findMember(env.chat, raw);
  if (!member)
    throw new IdentityError("TARGET_NOT_IN_GROUP", "Essa pessoa não está no grupo.");
  const protectedTarget = () =>
    new IdentityError("PROTECTED_TARGET", "Esse alvo é protegido e não pode sofrer essa ação.");
  if (env.botIds.includes(jid) || env.botIds.includes(raw)) throw protectedTarget();
  if (tool !== "promote_participant") {
    if (privacy.isOwner(env.store, env.ownerId, jid) || env.store.protected(jid))
      throw protectedTarget();
    if (member.isSuperAdmin) throw protectedTarget();
  }
  if (tool === "promote_participant" && adminOf(member))
    throw new IdentityError("ALREADY_ADMIN", "Essa pessoa já é administradora.");
  if (tool === "demote_participant" && !adminOf(member))
    throw new IdentityError("NOT_ADMIN", "Essa pessoa não é administradora.");
}

function stage(env, tool, args) {
  const jid = resolveTarget(env.store, env.identityCtx, args.target);
  const raw = env.roster.rawByPn.get(jid);
  if (!raw)
    throw new IdentityError("TARGET_NOT_IN_GROUP", "Essa pessoa não está no grupo.");
  checkTarget(env, tool, jid, raw);
  requireBotAdmin(env);
  confirmations.put(env.chatId, env.actor, { tool, jid, raw }, env.now);
  return {
    status: "awaiting_confirmation",
    action: LABEL[tool],
    target_name: ids.effectiveName(env.store, jid, env.chatId) || "o participante indicado",
    expires_in_seconds: 60,
    instruction:
      "A ação AINDA NÃO foi executada. Diga ao usuário para responder exatamente 'confirmar' (ou 'cancelar') em até 60 segundos.",
  };
}

function checkArgs(args, def) {
  if (!args || typeof args !== "object" || Array.isArray(args))
    throw new IdentityError("INVALID_ARGUMENTS", "Argumentos inválidos.");
  for (const [key, value] of Object.entries(args)) {
    if (!(key in def.properties))
      throw new IdentityError("UNKNOWN_ARGUMENT", `Parâmetro não permitido: ${key}.`);
    if (typeof value !== "string")
      throw new IdentityError("INVALID_ARGUMENTS", `Parâmetro ${key} deve ser texto.`);
  }
  for (const key of def.required)
    if (typeof args[key] !== "string" || !args[key].trim())
      throw new IdentityError("INVALID_ARGUMENTS", `Falta o parâmetro ${key}.`);
}

function declarations({ mutating = false, read = true } = {}) {
  return Object.entries(DEFS)
    .filter(([, d]) => (d.owner ? mutating : read))
    .map(([name, d]) => ({
      name,
      description: d.description,
      ...(Object.keys(d.properties).length
        ? { parameters: { type: "OBJECT", properties: d.properties, required: d.required } }
        : {}),
    }));
}

// env: { store, chat, roster, identityCtx, botIds, ownerId, actor, chatId, now }
async function execute(env, name, args) {
  const def = Object.hasOwn(DEFS, name) ? DEFS[name] : null;
  try {
    if (!def) throw new IdentityError("UNKNOWN_TOOL", "Ferramenta desconhecida.");
    const input = args ?? {};
    checkArgs(input, def);
    if (def.owner && env.identityCtx.isOwner !== true)
      throw new IdentityError(
        "FORBIDDEN",
        "Somente o proprietário pode administrar o grupo pela conversa.",
      );
    return { ok: true, ...(await def.run(env, input)) };
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return { ok: false, code: error.code, message: error.message, ...(error.details || {}) };
  }
}

module.exports = {
  DEFS, declarations, execute, checkTarget, botIsAdmin, adminOf, findMember,
};
