"use strict";
// Grava no registro diário as mensagens de grupos em que o registro está ligado.
// Lê os dados da mensagem antes de qualquer espera, para guardar o texto
// original mesmo que o roteador reescreva message.body depois.
const { isOn } = require("./daily-log");

function createArchiver({ client, store, writer, isActive = () => true, now = Date.now, resolveActor }) {
  const resolve =
    resolveActor || ((c, raw, options) => require("../core/router").phoneId(c, raw, options));
  return async function archive(message) {
    if (!isActive() || message.fromMe || message.isStatus) return;
    const chatId = message.from;
    if (typeof chatId !== "string" || !chatId.endsWith("@g.us") || !isOn(store, chatId)) return;
    const body = typeof message.body === "string" ? message.body.trim() : "";
    const type = String(message.type || "chat").slice(0, 20);
    if (!body && type === "chat") return;
    const raw = message.author;
    const t = new Date(now()).toISOString();
    const actor = await resolve(client, raw, { isActive });
    if (!actor) return;
    await writer.append(chatId, { t, from: actor, type, text: body || `[${type}]` });
  };
}

module.exports = { createArchiver };
