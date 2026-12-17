"use strict";

const SETTINGS = Object.freeze({
  group_join: ["welcome", "⚔️ Chegou gente nova.\nSe comporta e não dá em cima das minhas garotas."],
  group_leave: ["goodbye", "🥀 Menos um.\nEu já vi muita gente ir embora."],
});
const RETENTION = 120000,
  LIMIT = 5000;

function createGroupNotifications({
  client,
  store,
  asset,
  isActive = () => true,
  now = Date.now,
}) {
  const seen = new Map();
  return async (event, notification) => {
    const config = SETTINGS[event];
    if (!config || !isActive() || !notification?.chatId?.endsWith("@g.us"))
      return;
    const [key, fallback] = config,
      group = notification.chatId;
    if (store.setting(group, key) !== "on") return;
    const id = notification.id?._serialized;
    if (typeof id === "string" && id.length > 0 && id.length <= 512) {
      const cacheKey = JSON.stringify([event, group, id]),
        tick = now();
      if ((seen.get(cacheKey) || 0) > tick) return;
      seen.delete(cacheKey);
      seen.set(cacheKey, tick + RETENTION);
      if (seen.size > LIMIT) seen.delete(seen.keys().next().value);
    }
    const caption = store.setting(group, key + "_text", fallback);
    if (!isActive()) return;
    await client.sendMessage(group, asset(key), { caption });
  };
}
module.exports = { createGroupNotifications, RETENTION, LIMIT };
