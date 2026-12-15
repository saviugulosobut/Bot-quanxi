"use strict";

// The WhatsApp transport cannot cancel an in-flight send. A timed-out call retains
// its slot until it actually settles, preventing an unbounded backlog.
const clients = new WeakMap();
const MAX_IN_FLIGHT = 2;

async function sendMedia(c, media, options, { timeoutMs = 15000 } = {}) {
  if (c.isActive && !c.isActive()) return;
  let state = clients.get(c.client);
  if (!state) {
    state = { active: 0 };
    clients.set(c.client, state);
  }
  if (state.active >= MAX_IN_FLIGHT)
    throw Object.assign(Error("envios anteriores ainda não confirmados"), {
      code: "MEDIA_SEND_BUSY",
    });
  state.active++;
  let request;
  try {
    request = c.client.sendMessage(c.chatId, media, options);
  } catch (error) {
    state.active--;
    throw error;
  }
  const operation = Promise.resolve(request).finally(() => state.active--);
  let timer;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          if (!c.isActive || c.isActive()) {
            try {
              Promise.resolve(c.lifecycle?.restart?.()).catch(() => {});
            } catch {
              // Reconnection is best effort; the delivery remains uncertain.
            }
          }
          reject(
            Object.assign(Error("envio sem confirmação"), {
              code: "MEDIA_SEND_TIMEOUT",
            }),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
module.exports = { sendMedia };
