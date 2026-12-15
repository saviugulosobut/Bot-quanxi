"use strict";
const { RuleError } = require("../core/rule-error");

// The sender is shared by command registries so two confirmations cannot
// dispatch overlapping broadcasts from the same process.
function createBroadcaster({
  intervalMs = 500,
  timeoutMs = 15000,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  let running = false;
  return async function broadcast({
    store,
    client,
    text,
    active = () => true,
  }) {
    if (running) throw new RuleError("Já existe um comunicado em andamento.");
    running = true;
    try {
      if (!active()) return { sent: 0, failed: 0, skipped: 0, stopped: true };
      // Snapshot recipients at confirmation. Recheck each opt-in before sending.
      const recipients = store.all(
        "SELECT scope FROM settings WHERE key='broadcast' AND value='on' AND scope LIKE '%@g.us' ORDER BY scope",
      );
      let sent = 0,
        failed = 0,
        skipped = 0,
        visited = 0,
        uncertain = false,
        stopped = false;
      for (const [index, { scope }] of recipients.entries()) {
        if (!active()) {
          stopped = true;
          break;
        }
        if (store.setting(scope, "broadcast") !== "on") {
          skipped++;
          visited++;
          continue;
        }
        let timer;
        try {
          await Promise.race([
            client.sendMessage(scope, "⚔️ Comunicado do bot\n" + text),
            new Promise((_, reject) => {
              timer = setTimeout(
                () =>
                  reject(
                    Object.assign(Error("timeout"), {
                      code: "BROADCAST_TIMEOUT",
                    }),
                  ),
                timeoutMs,
              );
            }),
          ]);
          sent++;
        } catch (error) {
          if (error?.code === "BROADCAST_TIMEOUT") {
            visited++;
            uncertain = true;
            break;
          }
          failed++;
        } finally {
          clearTimeout(timer);
        }
        visited++;
        if (!active()) {
          stopped = true;
          break;
        }
        if (index < recipients.length - 1) await pause(intervalMs);
      }
      return {
        sent,
        failed,
        skipped,
        uncertain,
        stopped,
        pending: recipients.length - visited,
      };
    } finally {
      running = false;
    }
  };
}
module.exports = { createBroadcaster };
