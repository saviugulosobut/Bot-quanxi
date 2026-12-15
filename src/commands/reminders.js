"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const reminders = require("../systems/reminders");
const englishErrors = {
  "use um tempo como 30s, 10m, 2h ou 1d":
    "use a duration such as 30s, 10m, 2h or 1d",
  "o tempo deve ser entre 1 segundo e 30 dias":
    "the duration must be between 1 second and 30 days",
  "informe um lembrete de até 500 caracteres":
    "enter a reminder of up to 500 characters",
  "limite de 20 lembretes atingido":
    "you have reached the limit of 20 reminders",
  "informe um número de lembrete válido": "enter a valid reminder number",
};
const errorText = (error, c) =>
  c.language === "en"
    ? englishErrors[error.message] ||
      "could not confirm the result; check your reminders before trying again"
    : error.message;
module.exports = (reg) => {
  for (const name of ["remind", "timer"])
    reg.add({
      name,
      category: "Utilidades",
      usage: "tempo mensagem",
      description: "Agenda lembrete persistente; tempo como 10m ou 2h",
      run: async (c) => {
        try {
          reminders.create(
            c.store,
            c.chatId,
            c.actor,
            c.args[0],
            c.args.slice(1).join(" "),
          );
          return c.language === "en"
            ? "⏰ Reminder scheduled."
            : "⏰ Lembrete agendado.";
        } catch (e) {
          rethrowUnexpected(e);
          return `⚠️ ${errorText(e, c)}.`;
        }
      },
    });
  reg.add({
    name: "lembretes",
    category: "Utilidades",
    usage: "[página]",
    description: "Lista seus lembretes desta conversa",
    run: async (c) => {
      const page = c.args[0] || "1";
      if (!/^[1-9]\d{0,2}$/.test(page) || c.args.length > 1)
        return c.language === "en"
          ? "Choose a page from 1 to 999."
          : "Escolha uma página de 1 a 999.";
      const rows = c.store.all(
        "SELECT r.id,r.body,r.due,h.since FROM reminders r LEFT JOIN reminder_holds h ON h.reminder_id=r.id WHERE r.user_id=? AND r.chat_id=? ORDER BY r.due,r.id LIMIT 6 OFFSET ?",
        c.actor,
        c.chatId,
        (Number(page) - 1) * 5,
      );
      if (!rows.length)
        return c.language === "en"
          ? "⏰ No reminders of yours on this page in this chat."
          : "⏰ Nenhum lembrete seu nesta página e conversa.";
      const lines = rows
        .slice(0, 5)
        .map(
          (r) =>
            `#${r.id} · ${new Date(r.due).toISOString().slice(0, 16).replace("T", " ")} UTC${r.since !== null ? (c.language === "en" ? " · delivery unconfirmed" : " · envio sem confirmação") : ""}\n${r.body}`,
        );
      if (c.language === "en")
        return `⏰ YOUR REMINDERS · page ${page}\n${lines.join("\n\n")}${rows.length > 5 ? `\nNext: ${c.prefix}lembretes ${Number(page) + 1}` : ""}${rows.some((r) => r.since !== null) ? `\nAn unconfirmed delivery may already have occurred. To try again: ${c.prefix}reagendarlembrete ID 10m.` : ""}\nTo cancel: ${c.prefix}cancelarlembrete ID.`;
      return `⏰ SEUS LEMBRETES · página ${page}\n${lines.join("\n\n")}${rows.length > 5 ? `\nPróxima: ${c.prefix}lembretes ${Number(page) + 1}` : ""}${rows.some((r) => r.since !== null) ? `\nUm envio sem confirmação pode já ter ocorrido. Para tentar novamente: ${c.prefix}reagendarlembrete ID 10m.` : ""}\nPara cancelar: ${c.prefix}cancelarlembrete ID.`;
    },
  });
  reg.add({
    name: "cancelarlembrete",
    category: "Utilidades",
    usage: "ID",
    required: true,
    description: "Cancela um lembrete seu nesta conversa",
    run: async (c) => {
      if (c.args.length !== 1)
        return c.language === "en"
          ? "Enter only the reminder number."
          : "Informe apenas o número do lembrete.";
      try {
        const removed = reminders.cancel(c.store, c.chatId, c.actor, c.args[0]);
        if (c.language === "en")
          return removed
            ? "⏰ Reminder removed. A delivery already in progress may still arrive."
            : "⏰ Reminder not found in this chat.";
        return removed
          ? "⏰ Lembrete removido. Um envio já iniciado ainda pode chegar."
          : "⏰ Lembrete não encontrado nesta conversa.";
      } catch (e) {
        rethrowUnexpected(e);
        return `⚠️ ${errorText(e, c)}.`;
      }
    },
  });
  reg.add({
    name: "reagendarlembrete",
    category: "Utilidades",
    usage: "ID tempo",
    required: true,
    description: "Reagenda um lembrete seu nesta conversa",
    run: async (c) => {
      if (c.args.length !== 2)
        return `Use ${c.prefix}reagendarlembrete ID 10m.`;
      try {
        const changed = reminders.reschedule(
          c.store,
          c.chatId,
          c.actor,
          c.args[0],
          c.args[1],
        );
        if (c.language === "en")
          return changed
            ? "⏰ Reminder rescheduled. A previous delivery already in progress may still arrive."
            : "⏰ Reminder not found in this chat.";
        return changed
          ? "⏰ Lembrete reagendado. Um envio anterior já iniciado ainda pode chegar."
          : "⏰ Lembrete não encontrado nesta conversa.";
      } catch (e) {
        rethrowUnexpected(e);
        return `⚠️ ${errorText(e, c)}.`;
      }
    },
  });
};
