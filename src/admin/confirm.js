"use strict";
// Executa uma ação administrativa preparada e confirmada pelo proprietário.
// Tudo é revalidado com dados novos do grupo, e o sucesso só é anunciado
// depois de reler o grupo e ver a mudança de fato.
const confirmations = require("./confirmations");
const tools = require("./tools");
const ids = require("../identity/identities");
const identityChat = require("../identity/chat");

const METHOD = {
  ban_participant: "removeParticipants",
  promote_participant: "promoteParticipants",
  demote_participant: "demoteParticipants",
};
const DONE = {
  ban_participant: "⚔️ Feito: o WhatsApp confirmou que a pessoa saiu do grupo.",
  promote_participant: "⚔️ Feito: o WhatsApp confirmou a promoção.",
  demote_participant: "⚔️ Feito: o WhatsApp confirmou o rebaixamento.",
};

// Devolve o texto da resposta, ou null quando não há nada pendente para este
// remetente (a mensagem segue o fluxo normal).
async function runConfirmed({
  client, store, message, actor, ownerId, botIds, isActive, cancel = false,
  now = Date.now(),
  roster = identityChat.groupRoster,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const chatId = message.from;
  const op = confirmations.take(chatId, actor, now);
  if (!op) return null;
  if (cancel) return "Cancelado. Nada foi feito.";
  if (!(actor === ownerId || store.setting("owners", actor) === "on"))
    return "Só o proprietário pode confirmar isso. Nada foi feito.";

  const before = await roster(client, message, { isActive });
  if (!before) return "Não consegui reverificar o grupo agora. Nada foi feito.";
  const env = { store, chat: before.chat, botIds, ownerId, chatId };
  try {
    tools.checkTarget(env, op.tool, op.jid, op.raw);
    if (!tools.botIsAdmin(before.chat, botIds))
      throw new ids.IdentityError("BOT_NOT_ADMIN", "O bot não é mais administrador do grupo.");
  } catch (error) {
    if (error instanceof ids.IdentityError) return `${error.message} Nada foi feito.`;
    throw error;
  }

  try {
    await before.chat[METHOD[op.tool]]([op.raw]);
  } catch {
    return "O WhatsApp devolveu um erro. Confira o estado do grupo antes de repetir.";
  }
  await wait(1500);
  const after = await Promise.resolve(roster(client, message, { isActive })).catch(() => null);
  if (!after)
    return "Pedido enviado, mas não consegui confirmar o resultado. Confira o grupo antes de repetir.";
  const member = tools.findMember(after.chat, op.raw);
  const ok =
    op.tool === "ban_participant"
      ? !member
      : op.tool === "promote_participant"
        ? tools.adminOf(member)
        : !!member && !tools.adminOf(member);
  if (!ok)
    return "Pedido enviado, mas o WhatsApp ainda não mostra a mudança. Confira o grupo antes de repetir.";
  store.run(
    "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
    chatId,
    actor,
    `linguagem natural: ${op.tool}`,
    now,
  );
  return DONE[op.tool];
}

module.exports = { runConfirmed };
