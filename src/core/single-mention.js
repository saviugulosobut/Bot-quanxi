"use strict";

function singleMentionError(c) {
  if (c.message?.mentionedIds?.length === 1) return null;
  const pending = c.pending?.get(`${c.chatId}:${c.actor}`);
  const active = pending && pending.expires >= Date.now();
  if (c.language === "en")
    return (
      "Mention exactly one verifiable person." +
      (active
        ? ` An earlier confirmation is still pending; use ${c.prefix}cancelar to discard it.`
        : "")
    );
  return (
    "Marque uma única pessoa verificável." +
    (active
      ? ` Uma confirmação anterior continua pendente; use ${c.prefix}cancelar para descartá-la.`
      : "")
  );
}
module.exports = { singleMentionError };
