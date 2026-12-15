"use strict";
const { RuleError } = require("../core/rule-error");
const { drain } = require("../core/drain");
const { createBoundedLookup } = require("../core/bounded-lookup");
const { resolveContacts } = require("../core/contact-resolution");
const lookupGroup = createBoundedLookup({
  maxActive: 4,
  maxWaiting: 1024,
  resultKey: "chat",
});
function parseDuration(text) {
  const m = /^(\d+)(s|m|h|d)$/i.exec(text || "");
  if (!m) throw new RuleError("use um tempo como 30s, 10m, 2h ou 1d");
  const time =
    Number(m[1]) *
    { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2].toLowerCase()];
  if (!Number.isSafeInteger(time) || time < 1000 || time > 30 * 86400000)
    throw new RuleError("o tempo deve ser entre 1 segundo e 30 dias");
  return time;
}
function create(store, chat, user, duration, body) {
  const delay = parseDuration(duration);
  if (!body || body.length > 500)
    throw new RuleError("informe um lembrete de até 500 caracteres");
  const count = store.get(
    "SELECT COUNT(*) AS n FROM reminders WHERE user_id=?",
    user,
  ).n;
  if (count >= 20) throw new RuleError("limite de 20 lembretes atingido");
  store.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
    chat,
    user,
    body,
    Date.now() + delay,
  );
}
function reminderId(value) {
  if (
    !/^[1-9]\d{0,14}$/.test(value || "") ||
    !Number.isSafeInteger(Number(value))
  )
    throw new RuleError("informe um número de lembrete válido");
  return Number(value);
}
function cancel(store, chat, user, value) {
  const id = reminderId(value);
  return !!store.run(
    "DELETE FROM reminders WHERE id=? AND chat_id=? AND user_id=?",
    id,
    chat,
    user,
  ).changes;
}
function reschedule(store, chat, user, value, duration, now = Date.now()) {
  const id = reminderId(value),
    due = now + parseDuration(duration);
  return store.tx(() => {
    const result = store.run(
      "UPDATE reminders SET due=? WHERE id=? AND chat_id=? AND user_id=?",
      due,
      id,
      chat,
      user,
    );
    if (!result.changes) return false;
    store.run("DELETE FROM reminder_holds WHERE reminder_id=?", id);
    return true;
  });
}
async function currentGroupRecipient(client, group, phone, timeoutMs) {
  if (!/^\d+@c\.us$/.test(phone) || typeof client.getChatById !== "function")
    return null;
  let timer,
    expired = false;
  try {
    return await Promise.race([
      (async () => {
        const groupResult = await lookupGroup(
          client,
          () => client.getChatById(group),
          { timeoutMs, isActive: () => !expired },
        );
        const chat = groupResult.status === "ok" ? groupResult.chat : null;
        if (
          expired ||
          !chat?.isGroup ||
          chat.id?._serialized !== group ||
          !Array.isArray(chat.participants)
        )
          return null;
        const ids = chat.participants
          .map((p) => p.id?._serialized)
          .filter(Boolean);
        if (ids.includes(phone)) return phone;
        if (typeof client.getContactLidAndPhone !== "function") return null;
        const lids = [...new Set(ids.filter((id) => /^\d+@lid$/.test(id)))];
        for (let offset = 0; offset < lids.length && !expired; offset += 50) {
          const batch = lids.slice(offset, offset + 50);
          const contactResult = await resolveContacts(client, batch, {
            timeoutMs,
            isActive: () => !expired,
          });
          if (expired || contactResult.status !== "ok") return null;
          const resolved = contactResult.contacts;
          for (let i = 0; i < batch.length; i++)
            if (resolved?.[i]?.lid === batch[i] && resolved[i].pn === phone)
              return batch[i];
        }
        return null;
      })(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } catch {
    return null;
  } finally {
    expired = true;
    clearTimeout(timer);
  }
}
async function deliverDue(
  store,
  client,
  logger = console,
  shouldStop = () => false,
  { ownerId, timeoutMs = 15000, lookupTimeoutMs = 1500, onStall } = {},
) {
  const reminders = store.all(
    "SELECT r.* FROM reminders r LEFT JOIN reminder_holds h ON h.reminder_id=r.id WHERE r.due<=? AND h.reminder_id IS NULL ORDER BY r.due,r.id LIMIT 20",
    Date.now(),
  );
  for (const reminder of reminders) {
    if (shouldStop()) return;
    // Another command may have canceled or rescheduled an item while an
    // earlier send in this batch was in flight.
    if (
      !store.get(
        "SELECT 1 FROM reminders r LEFT JOIN reminder_holds h ON h.reminder_id=r.id WHERE r.id=? AND r.due=? AND h.reminder_id IS NULL",
        reminder.id,
        reminder.due,
      )
    )
      continue;
    let timer;
    try {
      const group = reminder.chat_id.endsWith("@g.us");
      const hideOwner =
        group &&
        require("../core/privacy").isOwner(store, ownerId, reminder.user_id);
      const english =
        group &&
        store.setting(reminder.chat_id, "group:language", "pt") === "en";
      const recipient =
        group && !hideOwner
          ? await currentGroupRecipient(
              client,
              reminder.chat_id,
              reminder.user_id,
              lookupTimeoutMs,
            )
          : hideOwner
            ? null
            : reminder.user_id;
      if (shouldStop()) return;
      // A lookup can take time; honor cancellation or rescheduling while it ran.
      if (
        !store.get(
          "SELECT 1 FROM reminders r LEFT JOIN reminder_holds h ON h.reminder_id=r.id WHERE r.id=? AND r.due=? AND h.reminder_id IS NULL",
          reminder.id,
          reminder.due,
        )
      )
        continue;
      const person = hideOwner
        ? english
          ? "the owner"
          : "o proprietário"
        : recipient
          ? "@" + recipient.split("@")[0]
          : english
            ? "a participant"
            : "uma pessoa";
      await Promise.race([
        client.sendMessage(
          reminder.chat_id,
          english
            ? `⏰ Reminder for ${person}: ${reminder.body}`
            : `⏰ Lembrete para ${person}: ${reminder.body}`,
          { mentions: recipient ? [recipient] : [] },
        ),
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Object.assign(new Error("tempo esgotado"), {
                  code: "REMINDER_TIMEOUT",
                }),
              ),
            timeoutMs,
          );
          timer.unref?.();
        }),
      ]);
      if (shouldStop()) return;
    } catch (error) {
      if (shouldStop()) return;
      if (error?.code === "REMINDER_TIMEOUT") {
        store.run(
          "INSERT OR IGNORE INTO reminder_holds(reminder_id,since) SELECT id,? FROM reminders WHERE id=? AND due=?",
          Date.now(),
          reminder.id,
          reminder.due,
        );
        logger.error(
          "Lembrete com resultado desconhecido; aguarda decisão da pessoa.",
        );
        try {
          onStall?.();
        } catch {
          logger.error(
            "Não foi possível solicitar reconexão após envio preso.",
          );
        }
        continue;
      }
      store.run(
        "UPDATE reminders SET due=? WHERE id=? AND due=?",
        Date.now() + 60000,
        reminder.id,
        reminder.due,
      );
      logger.error("Falha ao enviar lembrete; nova tentativa em um minuto.");
      continue;
    } finally {
      clearTimeout(timer);
    }
    // A database error after a successful send is not an error from the
    // transport. Keep the reminder on hold instead of scheduling a duplicate.
    try {
      store.run(
        "DELETE FROM reminders WHERE id=? AND due=?",
        reminder.id,
        reminder.due,
      );
    } catch {
      try {
        store.run(
          "INSERT OR IGNORE INTO reminder_holds(reminder_id,since) SELECT id,? FROM reminders WHERE id=? AND due=?",
          Date.now(),
          reminder.id,
          reminder.due,
        );
        logger.error(
          "Envio concluído, mas registro pendente; lembrete retido.",
        );
      } catch {
        // If the database cannot save the hold either, a later retry may
        // repeat the message; the README documents this failure window.
        logger.error(
          "Não foi possível registrar o envio nem reter o lembrete.",
        );
      }
    }
  }
}
function startDelivery(
  store,
  client,
  logger = console,
  {
    intervalMs = 5000,
    stopWaitMs = 2000,
    ownerId,
    isActive = () => true,
    onStall,
  } = {},
) {
  let running,
    stopped = false;
  const timer = setInterval(() => {
    if (stopped || running || !isActive()) return;
    running = deliverDue(store, client, logger, () => stopped || !isActive(), {
      ownerId,
      onStall,
    })
      .catch(() => logger.error("Falha ao processar lembretes."))
      .finally(() => {
        running = null;
      });
  }, intervalMs);
  timer.unref();
  return async () => {
    stopped = true;
    clearInterval(timer);
    await drain(running, stopWaitMs);
  };
}
module.exports = {
  parseDuration,
  create,
  cancel,
  reschedule,
  deliverDue,
  startDelivery,
};
