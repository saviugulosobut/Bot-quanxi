"use strict";
// Confirmações pendentes de ações administrativas pedidas em linguagem natural.
// Uma por (grupo, remetente), válida por 60 segundos, só em memória: se o bot
// reiniciar, o pedido some e nada é executado.
const TTL = 60_000;
const pending = new Map(); // chatId -> Map(actor -> operação)

function put(chatId, actor, op, now = Date.now()) {
  let group = pending.get(chatId);
  if (!group) pending.set(chatId, (group = new Map()));
  group.set(actor, { ...op, expires: now + TTL });
  while (pending.size > 200) pending.delete(pending.keys().next().value);
  return now + TTL;
}
function any(chatId, now = Date.now()) {
  const group = pending.get(chatId);
  if (!group) return false;
  for (const [actor, op] of group) if (op.expires <= now) group.delete(actor);
  if (!group.size) {
    pending.delete(chatId);
    return false;
  }
  return true;
}
// Consome a operação do remetente; devolve null se não existe ou expirou.
function take(chatId, actor, now = Date.now()) {
  const group = pending.get(chatId);
  const op = group?.get(actor);
  if (!op) return null;
  group.delete(actor);
  if (!group.size) pending.delete(chatId);
  return op.expires > now ? op : null;
}
function clear() {
  pending.clear();
}

module.exports = { TTL, put, any, take, clear };
