"use strict";
const { RuleError } = require("../core/rule-error");
const { drain } = require("../core/drain");
function parseTime(value) {
  const m = /^(\d{2}):(\d{2})$/.exec(value || "");
  if (!m || +m[1] > 23 || +m[2] > 59)
    throw new RuleError("horário deve estar em HH:MM UTC");
  return +m[1] * 60 + +m[2];
}
function configure(store, group, time, body) {
  if (!group.endsWith("@g.us")) throw new RuleError("somente em grupo");
  const minute = parseTime(time);
  body = String(body || "").trim();
  if (!body || body.length > 500)
    throw new RuleError("informe uma mensagem de até 500 caracteres");
  store.run(
    "INSERT INTO group_automessages(group_id,body,minute,enabled) VALUES(?,?,?,1) ON CONFLICT(group_id) DO UPDATE SET body=excluded.body,minute=excluded.minute,enabled=1",
    group,
    body,
    minute,
  );
}
async function deliver(
  store,
  client,
  now = Date.now(),
  logger = console,
  shouldStop = () => false,
  { timeoutMs = 15000, onStall } = {},
) {
  const date = new Date(now),
    minute = date.getUTCHours() * 60 + date.getUTCMinutes(),
    day = date.toISOString().slice(0, 10);
  const previousDay = new Date(now - 86400000).toISOString().slice(0, 10);
  // A five-minute delivery window can cross midnight; claim the day on which
  // each message was scheduled, not necessarily the current UTC day.
  const previous =
    minute < 4
      ? store
          .all(
            "SELECT * FROM group_automessages WHERE enabled=1 AND minute>? AND last_day<? LIMIT 100",
            1440 + minute - 5,
            previousDay,
          )
          .map((item) => ({ ...item, scheduledDay: previousDay }))
      : [];
  const current = store
    .all(
      "SELECT * FROM group_automessages WHERE enabled=1 AND minute<=? AND minute>? AND last_day<? LIMIT ?",
      minute,
      minute - 5,
      day,
      100 - previous.length,
    )
    .map((item) => ({ ...item, scheduledDay: day }));
  const candidates = [...previous, ...current];
  for (const item of candidates) {
    if (shouldStop()) break;
    const claim = store.run(
      "UPDATE group_automessages SET last_day=? WHERE group_id=? AND enabled=1 AND last_day<? AND minute=? AND body=?",
      item.scheduledDay,
      item.group_id,
      item.scheduledDay,
      item.minute,
      item.body,
    );
    if (!claim.changes) continue;
    let timer;
    try {
      await Promise.race([
        client.sendMessage(item.group_id, "⚔️ Mensagem agendada\n" + item.body),
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Object.assign(new Error("tempo esgotado"), {
                  code: "GROUP_MESSAGE_TIMEOUT",
                }),
              ),
            timeoutMs,
          );
          timer.unref?.();
        }),
      ]);
    } catch (error) {
      if (shouldStop()) return candidates.length;
      if (error?.code === "GROUP_MESSAGE_TIMEOUT") {
        logger.error("Envio automático sem confirmação; não será repetido.");
        try {
          onStall?.();
        } catch {
          logger.error(
            "Não foi possível solicitar reconexão após envio preso.",
          );
        }
        break;
      }
      logger.error(
        "Resultado da mensagem automática não confirmado; envio não será repetido: " +
          (error?.name || typeof error),
      );
    } finally {
      clearTimeout(timer);
    }
  }
  return candidates.length;
}
function start(
  store,
  client,
  logger = console,
  {
    intervalMs = 60000,
    stopWaitMs = 2000,
    now = Date.now,
    isActive = () => true,
    onStall,
  } = {},
) {
  let pending = null,
    stopped = false;
  function run() {
    if (stopped || pending || !isActive()) return;
    pending = deliver(
      store,
      client,
      now(),
      logger,
      () => stopped || !isActive(),
      { onStall },
    )
      .catch((e) => logger.error("Falha na agenda de grupos: " + e.name))
      .finally(() => {
        pending = null;
      });
  }
  const timer = setInterval(run, intervalMs);
  timer.unref?.();
  run();
  return async () => {
    stopped = true;
    clearInterval(timer);
    await drain(pending, stopWaitMs);
  };
}
module.exports = { parseTime, configure, deliver, start };
