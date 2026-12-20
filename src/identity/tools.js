"use strict";
// Ferramentas de identidade para o Gemini (function calling).
// O Gemini só escolhe a ferramenta e preenche parâmetros. Autorização, JID do
// remetente e validação de alvos vêm do ctx montado pelo backend
// (identities.buildContext). Parâmetros desconhecidos são recusados, então
// não há como o modelo "informar" um JID de remetente ou um papel de dono.
const ids = require("./identities");
const { IdentityError } = ids;

const prepared = new WeakSet();

const SCOPE_PROP = {
  type: "STRING",
  enum: ["group", "global"],
  description: "Escopo do nome. Padrão: grupo atual (ou global em conversa privada).",
};
const TARGET_PROP = {
  type: "STRING",
  description:
    "Participante: número (ex.: 5511999999999) de uma menção real, ou um apelido já salvo.",
};

// Resolve o alvo usando só dados verificados pelo backend.
function resolveTarget(store, ctx, target) {
  const text = String(target).trim();
  const digits = /^@?\+?(\d{5,20})$/.exec(text);
  if (digits) {
    const jid = `${digits[1]}@c.us`;
    const verified =
      ctx.mentionedJids?.includes(jid) ||
      ctx.members?.includes(jid) ||
      (!ctx.isGroup && ctx.isOwner === true);
    if (!verified)
      throw new IdentityError(
        "TARGET_UNVERIFIED",
        "Esse número não corresponde a uma menção real nem a um participante do grupo.",
      );
    return jid;
  }
  const found = ids.resolveByName(store, text.replace(/^@/, ""), {
    chatId: ctx.isGroup ? ctx.chatId : null,
    members: ctx.isGroup ? ctx.members : null,
  });
  if (found.status === "found") return found.jid;
  if (found.status === "ambiguous")
    throw new IdentityError(
      "AMBIGUOUS_TARGET",
      "Mais de um participante usa esse nome. Pergunte qual deles.",
      { candidates: found.candidates.map((c) => ({ number: c.jid.split("@")[0], name: c.name })) },
    );
  if (found.status === "left_group")
    throw new IdentityError("TARGET_LEFT_GROUP", "Essa pessoa não está mais no grupo.");
  throw new IdentityError("TARGET_NOT_FOUND", "Nenhum participante com esse nome.");
}

const TOOLS = {
  set_participant_custom_name: {
    description: "(Somente proprietário) Define o nome personalizado de OUTRO participante.",
    properties: { target: TARGET_PROP, name: { type: "STRING", description: "Novo nome." }, scope: SCOPE_PROP },
    required: ["target", "name"],
    run: (store, ctx, a, now) => {
      const jid = resolveTarget(store, ctx, a.target);
      return ids.setParticipantName(store, ctx, { jid, name: a.name, scope: a.scope }, now);
    },
  },
  set_own_custom_name: {
    description:
      "Salva o nome personalizado de QUEM ENVIOU a mensagem. Não recebe identificador: o alvo é sempre o remetente.",
    properties: { name: { type: "STRING", description: "Nome desejado." } },
    required: ["name"],
    run: (store, ctx, a, now) => ids.setOwnName(store, ctx, a.name, now),
  },
  get_participant_custom_name: {
    description: "Consulta o nome personalizado de um participante.",
    properties: { target: TARGET_PROP },
    required: ["target"],
    run: (store, ctx, a) => {
      const jid = resolveTarget(store, ctx, a.target);
      return { name: ids.effectiveName(store, jid, ctx.isGroup ? ctx.chatId : null) };
    },
  },
  remove_participant_custom_name: {
    description: "(Somente proprietário) Remove o nome personalizado de outro participante.",
    properties: { target: TARGET_PROP, scope: SCOPE_PROP },
    required: ["target"],
    run: (store, ctx, a, now) => {
      const jid = resolveTarget(store, ctx, a.target);
      return ids.removeParticipantName(store, ctx, { jid, scope: a.scope }, now);
    },
  },
  resolve_participant_identity: {
    description: "(Somente proprietário) Resolve um apelido ou menção para o participante real, antes de uma ação administrativa.",
    properties: { target: TARGET_PROP },
    required: ["target"],
    run: (store, ctx, a) => {
      if (ctx.isOwner !== true)
        throw new IdentityError("FORBIDDEN", "Somente o proprietário pode resolver identidades.");
      const jid = resolveTarget(store, ctx, a.target);
      return { jid, name: ids.effectiveName(store, jid, ctx.isGroup ? ctx.chatId : null) };
    },
  },
  list_custom_names: {
    description: "Lista nomes personalizados (proprietário: do grupo/global; demais: só o próprio).",
    properties: { scope: SCOPE_PROP },
    required: [],
    run: (store, ctx, a) => ({ names: ids.listNames(store, ctx, { scope: a.scope }) }),
  },
};

function declarations() {
  return Object.entries(TOOLS).map(([name, t]) => ({
    name,
    description: t.description,
    parameters: { type: "OBJECT", properties: t.properties, required: t.required },
  }));
}

function checkArgs(args, tool) {
  if (!args || typeof args !== "object" || Array.isArray(args))
    throw new IdentityError("INVALID_ARGUMENTS", "Argumentos inválidos.");
  for (const [key, value] of Object.entries(args)) {
    if (!(key in tool.properties))
      throw new IdentityError("UNKNOWN_ARGUMENT", `Parâmetro não permitido: ${key}.`);
    if (typeof value !== "string")
      throw new IdentityError("INVALID_ARGUMENTS", `Parâmetro ${key} deve ser texto.`);
    const allowed = tool.properties[key].enum;
    if (allowed && !allowed.includes(value))
      throw new IdentityError("INVALID_SCOPE", "Escopo inválido.");
  }
  for (const key of tool.required)
    if (typeof args[key] !== "string" || !args[key].trim())
      throw new IdentityError("INVALID_ARGUMENTS", `Falta o parâmetro ${key}.`);
}

// Nunca lança erro esperado: devolve { ok:false, code, message } para o Gemini.
function executeTool(store, ctx, name, args, now = Date.now()) {
  if (!prepared.has(store)) {
    ids.migrate(store);
    prepared.add(store);
  }
  const tool = Object.hasOwn(TOOLS, name) ? TOOLS[name] : null;
  try {
    if (!tool) throw new IdentityError("UNKNOWN_TOOL", "Ferramenta desconhecida.");
    const input = args ?? {};
    checkArgs(input, tool);
    return { ok: true, ...tool.run(store, ctx, input, now) };
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return { ok: false, code: error.code, message: error.message, ...(error.details || {}) };
  }
}

module.exports = { declarations, executeTool, resolveTarget };
