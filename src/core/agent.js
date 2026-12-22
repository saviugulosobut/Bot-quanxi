"use strict";
// Ordens de administração em linguagem livre. O Gemini só escolhe ações de uma
// lista fixa; quem pode pedir, os alvos e as proteções são conferidos aqui.
const gemini = require("../systems/gemini");
const { phoneId } = require("./router");
const { callName } = require("./conversation");
const { isOwner } = require("./privacy");

const TYPES = ["kick", "add", "promote", "demote", "mute", "unmute", "resetlink", "warn", "resetwarn", "undo"];
const INVERSE = { kick: "add", add: "kick", promote: "demote", demote: "promote", mute: "unmute", unmute: "mute", warn: "unwarn" };
const NAMES = {
  kick: "removido", add: "adicionado", promote: "promovido a admin", demote: "rebaixado",
  mute: "Grupo fechado", unmute: "Grupo aberto", resetlink: "Link do grupo trocado",
  warn: "advertido", resetwarn: "avisos zerados", unwarn: "último aviso retirado",
};
const NO_TARGET = new Set(["mute", "unmute", "resetlink"]);
const HINT = /\b(ban|bane|bana|banir|desban\w*|expuls\w*|remov\w*|tira\w*|tire|kick\w*|promov\w*|promote|adm\w*|rebaix\w*|mut\w*|desmut\w*|silenc\w*|cala\w*|fech\w*|abr[aei]\w*|liber\w*|recoloc\w*|readicion\w*|adicion\w*|coloc\w*|bota\w*|volt\w*|traz\w*|desf\w*|avis\w*|advert\w*|warn|link|convite)\b/;
const SIMPLE_KICK = /^(?:(?:da|dar|mete|manda) (?:um )?)?(?:ban|bane|bana|banir|kick|expulsa|remove)(?: (?:o|a|no|na|esse|essa))? T1[.!]*$/i;
const SCHEMA = {
  type: "OBJECT",
  properties: {
    actions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { type: { type: "STRING", enum: TYPES }, target: { type: "STRING" } },
        required: ["type"],
      },
    },
  },
  required: ["actions"],
};
const SYSTEM = `Converta o pedido de um administrador de grupo de WhatsApp em ações, na ordem pedida.
Tipos: kick (banir/remover), add (adicionar ou recolocar), promote (dar admin), demote (tirar admin), mute (fechar o grupo, só admins falam; o WhatsApp não silencia uma pessoa só), unmute (abrir), resetlink, warn, resetwarn, undo (desfazer a última ordem).
Em target use apenas um dos rótulos informados em "alvos" (T1, T2, CITADO) ou LAST para a pessoa da última ordem ("ele", "recoloca", "promove de volta"). Repita a ação para cada alvo.
Se pedirem para silenciar uma pessoa específica, não crie ação.
Se for pergunta, conversa, negação ("não bane") ou brincadeira sem ordem, devolva actions vazio.`;

function createAgent({
  client, store, ownerId, botId, botRawId,
  isActive = () => true, logger = console,
  generate = gemini.generateJson, available = gemini.available,
}) {
  const last = new Map();
  const seen = new Set();

  // Devolve os dois identificadores possíveis de uma pessoa (número e LID).
  async function person(id) {
    let pair;
    try {
      [pair] = await client.getContactLidAndPhone([id]);
    } catch {
      pair = undefined;
    }
    const phone = id.endsWith("@c.us") ? id : pair?.pn || (await phoneId(client, id, { isActive }));
    const lid = id.endsWith("@lid") ? id : pair?.lid;
    return { phone, lid, ids: [id, phone, lid].filter(Boolean) };
  }

  async function run(chatId, type, who, actor) {
    const chat = await client.getChatById(chatId);
    if (type === "mute" || type === "unmute") {
      await chat.setMessagesAdminsOnly(type === "mute");
      return { ok: true };
    }
    if (type === "resetlink") return { ok: !!(await chat.revokeInvite()) };
    if (!who?.phone) return { ok: false, why: "não identifiquei a pessoa" };
    const member = chat.participants.find((p) => who.ids.includes(p.id._serialized));
    const shielded = who.ids.includes(botId) || who.ids.includes(botRawId) || isOwner(store, ownerId, who.phone);
    if (shielded && ["kick", "demote", "warn"].includes(type))
      return { ok: false, why: "o dono e o bot são protegidos" };
    if (type === "warn") {
      store.run("INSERT INTO warnings VALUES(?,?,1) ON CONFLICT(group_id,user_id) DO UPDATE SET count=count+1", chatId, who.phone);
      return { ok: true };
    }
    if (type === "resetwarn") {
      store.run("DELETE FROM warnings WHERE group_id=? AND user_id=?", chatId, who.phone);
      return { ok: true };
    }
    if (type === "unwarn") {
      store.run("UPDATE warnings SET count=MAX(count-1,0) WHERE group_id=? AND user_id=?", chatId, who.phone);
      return { ok: true };
    }
    if (type === "add" && member) return { ok: false, why: "a pessoa já está no grupo" };
    if (type !== "add" && !member) return { ok: false, why: "a pessoa não está no grupo" };
    const method = { kick: "removeParticipants", add: "addParticipants", promote: "promoteParticipants", demote: "demoteParticipants" }[type];
    const result = await chat[method]([type === "add" ? who.phone : member.id._serialized]);
    const status = String(result?.[0]?.status);
    if (status === "200") return { ok: true };
    return {
      ok: false,
      why: type === "add" && status === "403"
        ? "a privacidade dela não permite adicionar; mande o link do grupo"
        : `o WhatsApp recusou (código ${status})`,
    };
  }

  // Devolve true quando a mensagem era uma ordem e já foi respondida.
  return async function agent(message) {
    let acting = false;
    try {
      const chatId = message.from;
      if (!isActive() || message.fromMe || !chatId?.endsWith("@g.us") || typeof message.body !== "string") return false;
      const body = message.body.trim();
      const prefix = store.setting(chatId, "group:prefix", store.setting("global", "prefix", "!"));
      if (!body || body.length > 500 || body.startsWith(prefix)) return false;
      if (store.setting("global", "noprefix", "on") === "off" || store.setting(chatId, "group:noprefix", "on") === "off") return false;

      const mentions = message.mentionedIds || [];
      const own = [botId, botRawId].filter((id) => mentions.includes(id));
      const named = callName(body);
      let quoted;
      if (message.hasQuotedMsg) {
        try {
          quoted = await message.getQuotedMessage();
        } catch {
          quoted = undefined;
        }
      }
      if (!named && !own.length && !quoted?.fromMe) return false;
      let text = named ? named.order : body;
      for (const id of own) text = text.replace("@" + id.split("@")[0], " ");
      const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      if (!HINT.test(plain)) return false;

      const actor = await phoneId(client, message.author, { isActive });
      if (!actor || !isActive()) return false;
      if (store.user(actor).banned && actor !== ownerId) return false;
      const chat = await client.getChatById(chatId);
      const admins = chat.participants.filter((p) => p.isAdmin || p.isSuperAdmin);
      if (!admins.some((p) => [actor, message.author].includes(p.id._serialized))) return false;

      // Alvos: só marcações, números digitados e o autor da mensagem citada.
      const targets = {};
      let count = 0;
      text = text.replace(/@(\d+)|\+?\d[\d ().-]{8,20}\d/g, (found, mention) => {
        let id;
        if (mention) id = mentions.find((m) => m.startsWith(mention + "@"));
        else {
          let digits = found.replace(/\D/g, "");
          if (!found.startsWith("+") && /^\d{10,11}$/.test(digits)) digits = "55" + digits;
          id = digits + "@c.us";
        }
        if (!id) return found;
        targets["T" + ++count] = id;
        return "T" + count;
      }).replace(/\s+/g, " ").trim();
      if (quoted && !quoted.fromMe && quoted.author) targets.CITADO = quoted.author;

      let actions;
      if (count === 1 && SIMPLE_KICK.test(text)) actions = [{ type: "kick", target: "T1" }];
      else {
        if (!available()) return false;
        const answer = await generate({
          system: SYSTEM,
          input: { pedido: text, alvos: Object.keys(targets), ultima_ordem: (last.get(chatId) || []).map((a) => a.type) },
          schema: SCHEMA,
          temperature: 0,
          maxOutputTokens: 1024,
          timeoutMs: 10000,
        });
        actions = Array.isArray(answer?.actions) ? answer.actions.slice(0, 8) : [];
      }
      if (!actions.length || !isActive()) return false;

      const id = message.id?._serialized;
      if (seen.has(id)) return true;
      seen.add(id);
      if (seen.size > 500) seen.delete(seen.values().next().value);
      acting = true;

      let botIsAdmin = false;
      for (const p of admins)
        if ([botId, botRawId].includes(p.id._serialized) || (await phoneId(client, p.id._serialized, { isActive })) === botId) {
          botIsAdmin = true;
          break;
        }
      if (!botIsAdmin) {
        await message.reply("Preciso ser administradora do grupo para fazer isso.");
        return true;
      }

      const previous = last.get(chatId) || [];
      const queue = [];
      for (const action of actions) {
        if (action.type === "undo") {
          for (const done of [...previous].reverse())
            if (INVERSE[done.type]) queue.push({ type: INVERSE[done.type], who: done.who });
        } else if (TYPES.includes(action.type)) {
          let who;
          if (!NO_TARGET.has(action.type)) {
            if (action.target === "LAST") who = [...previous].reverse().find((a) => a.who)?.who;
            else if (targets[action.target]) who = await person(targets[action.target]);
          }
          queue.push({ type: action.type, who });
        }
      }
      if (!queue.length) {
        await message.reply("Não tenho nenhuma ordem anterior para desfazer.");
        return true;
      }

      const done = [];
      const lines = [];
      for (const item of queue) {
        let result;
        try {
          result = await run(chatId, item.type, item.who, actor);
        } catch (error) {
          logger.error(`ordem ${item.type}: ${error?.name}`);
          result = { ok: false, why: "não consegui confirmar" };
        }
        if (result.ok) {
          done.push(item);
          store.run("INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)", chatId, actor, "ordem: " + item.type, Date.now());
          lines.push(`Feito: ${NAMES[item.type]}.`);
        } else lines.push(`Não deu (${item.type}): ${result.why}.`);
      }
      if (done.length) last.set(chatId, done);
      await message.reply(lines.join("\n"));
      return true;
    } catch (error) {
      logger.error(`ordens: ${error?.code || error?.name}`);
      return acting;
    }
  };
}

module.exports = { createAgent };
