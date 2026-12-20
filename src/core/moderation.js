"use strict";
const { phoneId } = require("./router");
const { createHash } = require("node:crypto");
function createModeration({
  client,
  store,
  ownerId,
  botId,
  isActive = () => true,
  chatTimeoutMs = 5000,
}) {
  const recent = new Map(),
    repeated = new Map(),
    seen = new Map();
  return async (message) => {
    if (!isActive()) return true;
    if (
      message.fromMe ||
      !message.from?.endsWith("@g.us") ||
      typeof message.body !== "string"
    )
      return false;
    const scope = message.from;
    // Roleta-russa: quem levou o tiro tem as mensagens apagadas por 5 minutos.
    const roulette = require("../systems/roulette");
    if (roulette.hasMutes(scope)) {
      const who = await phoneId(client, message.author, { isActive });
      if (!isActive()) return true;
      if (
        who &&
        who !== ownerId &&
        who !== botId &&
        roulette.isMuted(scope, who)
      ) {
        try {
          await message.delete(true);
        } catch {
          /* sem permissão para apagar: a mensagem segue o fluxo normal */
          return false;
        }
        return true;
      }
    }
    const link = store.setting(scope, "antilink") === "on",
      flood = store.setting(scope, "antiflood") === "on",
      words = store.setting(scope, "antipalavrao") === "on";
    const country = store.setting(scope, "country_filter", "off"),
      spam = store.setting(scope, "repeat_filter") === "on";
    if (!link && !flood && !words && country === "off" && !spam) return false;
    const messageId = message.id?._serialized;
    if (
      typeof messageId === "string" &&
      messageId.length > 0 &&
      messageId.length <= 512
    ) {
      const key = JSON.stringify([scope, messageId]),
        now = Date.now();
      // Returning true consumes duplicate events even if the original message
      // was allowed, so the caller does not route it a second time.
      if ((seen.get(key) || 0) > now) return true;
      // Refresh insertion order after expiry; eviction stays constant-time
      // even when the map is full of still-valid IDs.
      seen.delete(key);
      seen.set(key, now + 120000);
      if (seen.size > 5000) seen.delete(seen.keys().next().value);
    }
    const raw = message.author,
      actor = await phoneId(client, raw, { isActive });
    if (!isActive()) return true;
    if (
      !actor ||
      actor === ownerId ||
      actor === botId ||
      store.setting("owners", actor) === "on"
    )
      return false;
    const lookup = await require("./chat-lookup").lookupChat(client, message, {
      timeoutMs: chatTimeoutMs,
      isActive,
    });
    if (!isActive()) return true;
    const chat = lookup.status === "ok" ? lookup.chat : null;
    if (!chat) return true;
    const participant = chat.participants.find(
      (p) => p.id._serialized === raw || p.id._serialized === actor,
    );
    if (!participant || participant.isAdmin || participant.isSuperAdmin)
      return false;
    let violated = link && /(?:https?:\/\/|www\.)\S+/iu.test(message.body);
    if (words) {
      const banned = store
        .setting(scope, "palavras")
        .split(",")
        .map((s) => s.trim().toLocaleLowerCase())
        .filter(Boolean);
      const tokens = message.body.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u);
      violated ||= banned.some((w) => tokens.includes(w));
    }
    if (flood) {
      const key = `${scope}:${actor}`,
        now = Date.now();
      const times = (recent.get(key) || []).filter((t) => now - t < 10000);
      times.push(now);
      if (times.length > 6) times.shift();
      recent.set(key, times);
      if (times.length > 5) violated = true;
      if (recent.size > 5000)
        for (const [k, v] of recent)
          if (v.at(-1) < now - 10000) recent.delete(k);
      while (recent.size > 5000) recent.delete(recent.keys().next().value);
    }
    if (country !== "off" && !actor.startsWith(country)) violated = true;
    if (spam) {
      const key = scope + ":" + actor,
        now = Date.now(),
        body = message.body.trim().toLowerCase(),
        digest = body ? createHash("sha256").update(body).digest("hex") : "",
        last = repeated.get(key);
      if (digest && last?.digest === digest && last.until > now) {
        violated = true;
      }
      repeated.set(key, { digest, until: now + 10000 });
      while (repeated.size > 5000)
        repeated.delete(repeated.keys().next().value);
    }
    if (!violated) return false;
    const admins = chat.participants.filter((p) => p.isAdmin || p.isSuperAdmin);
    let bot = admins.find((p) => p.id._serialized === botId);
    if (!bot) {
      for (const p of admins) {
        if ((await phoneId(client, p.id._serialized, { isActive })) === botId) {
          bot = p;
          break;
        }
        if (!isActive()) return true;
      }
    }
    if (!isActive()) return true;
    if (!bot || !(bot.isAdmin || bot.isSuperAdmin)) return false;
    await message.delete(true);
    if (!isActive()) return true;
    store.run(
      "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
      scope,
      actor,
      "solicitação de exclusão por filtro (resultado para todos não confirmado)",
      Date.now(),
    );
    return true;
  };
}
module.exports = { createModeration };
