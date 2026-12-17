"use strict";
const { createWorkQueue } = require("./work-queue");
const { example } = require("./help");
const { commandUsage } = require("./english");
const { PublicNetworkInputError } = require("../systems/public-network");
const mediaQueue = createWorkQueue();
const networkQueue = createWorkQueue(4, 16, {
  code: "NETWORK_QUEUE_FULL",
  message: "A fila de consultas está cheia.",
});
const heavyTools = new Set([
  "ocr",
  "removebg",
  "compress",
  "resize",
  "browser",
  "setprofile",
]);
async function phoneId(client, id, options) {
  if (/^\d+@c\.us$/.test(id || "")) return id;
  if (!/^\d+@lid$/.test(id || "")) return null;
  const lookup = await require("./contact-resolution").resolveContacts(
    client,
    [id],
    options,
  );
  const result = lookup.status === "ok" ? lookup.contacts?.[0] : null;
  return result?.lid === id && /^\d+@c\.us$/.test(result?.pn || "")
    ? result.pn
    : null;
}
function boundedPurge(map, predicate, max = 5000) {
  let count = 0;
  for (const [key, value] of map)
    if (predicate(value)) {
      map.delete(key);
      count++;
    }
  while (map.size > max) {
    map.delete(map.keys().next().value);
    count++;
  }
  return count;
}
function createRouter({
  client,
  store,
  registry,
  ownerId,
  botId,
  botRawId,
  backupDir,
  lifecycle,
  logger = console,
  now = Date.now,
  isActive = () => true,
  chatTimeoutMs = 5000,
}) {
  let processedMessages = 0,
    cleaningReceipts = false;
  const cooldowns = new Map(),
    pending = new Map();
  function clearCache() {
    return (
      boundedPurge(cooldowns, (until) => until <= now()) +
      boundedPurge(pending, (item) => item.expires <= now())
    );
  }
  function cleanReceipts(cutoff) {
    if (cleaningReceipts) return;
    cleaningReceipts = true;
    const step = () => {
      if (!isActive()) {
        cleaningReceipts = false;
        return;
      }
      try {
        const result = store.run(
          "DELETE FROM message_receipts WHERE id IN (SELECT id FROM message_receipts WHERE received<? ORDER BY received LIMIT 500)",
          cutoff,
        );
        if (result.changes === 500) setImmediate(step);
        else cleaningReceipts = false;
      } catch (error) {
        cleaningReceipts = false;
        logger.error(
          `falha ao limpar identificadores de mensagens: ${error.name}`,
        );
      }
    };
    setImmediate(step);
  }
  return async function route(message) {
    if (
      !isActive() ||
      message.fromMe ||
      message.isStatus ||
      typeof message.body !== "string" ||
      message.from?.endsWith("@broadcast")
    )
      return;
    const globalPrefix = store.setting("global", "prefix", "!");
    const prefix = message.from?.endsWith("@g.us")
      ? store.setting(message.from, "group:prefix", globalPrefix)
      : globalPrefix;
    const language =
      message.from?.endsWith("@g.us") &&
      store.setting(message.from, "group:language", "pt") === "en"
        ? "en"
        : "pt";
    const english = language === "en";
    let body = message.body.trim();
    // "quanxi, ..." ou "quanxi bot ..." é uma pergunta para ela, sem prefixo.
    if (!body.startsWith(prefix)) {
      const call = /^quanxi(?:\s+bot)?(?=$|[\s,:!?.])[\s,:!?.]*([\s\S]*)$/i.exec(body);
      if (call) body = prefix + "ia" + (call[1] ? " " + call[1] : "");
      else if (
        body &&
        require("../commands/quanxi-chat").isAnswer(message.quotedId)
      )
        body = prefix + "ia " + body;
    }
    if (!body.startsWith(prefix) || body.length > 4000) return;
    const parsed = /^(\S+)(?:\s+([\s\S]+))?$/.exec(
      body.slice(prefix.length).trim(),
    );
    if (!parsed || parsed[1].length > 48) return;
    const name = parsed[1].toLowerCase(),
      text = parsed[2] || "",
      parts = text ? text.split(/\s+/) : [];
    // In a group `author` identifies the sender; in a private chat the
    // conversation's `from` is authoritative, even if `author` is present.
    const rawActor = message.from?.endsWith("@g.us")
        ? message.author
        : message.from,
      actor = await phoneId(client, rawActor, { isActive });
    if (!isActive()) return;
    if (!actor) {
      await message.reply(
        english
          ? "⚠️ I could not verify your identity."
          : "⚠️ Não foi possível verificar sua identidade.",
      );
      return;
    }
    const chatId = message.from,
      lookup = await require("./chat-lookup").lookupChat(client, message, {
        timeoutMs: chatTimeoutMs,
        isActive,
      }),
      chat = lookup.status === "ok" ? lookup.chat : null,
      group = !!chat?.isGroup;
    if (!isActive()) return;
    if (!chat || group !== message.from?.endsWith("@g.us")) {
      await message.reply(
        english
          ? "⚠️ I could not verify this conversation."
          : "⚠️ Não foi possível verificar esta conversa.",
      );
      return;
    }
    const primary = actor === ownerId,
      owner = primary || store.setting("owners", actor) === "on",
      user = store.user(actor);
    if (user.banned && !owner) return;
    const tick = now(),
      key = `${chatId}:${actor}`;
    if (store.setting("global", "antispam", "on") !== "off") {
      const interval = Number(store.setting("global", "cooldown", "1500"));
      const wait = user.vip
        ? Math.max(350, Math.floor(interval / 2))
        : interval;
      if (
        (cooldowns.get(key) || 0) > tick ||
        (!owner && (cooldowns.get(actor) || 0) > tick) ||
        (group && (cooldowns.get(chatId) || 0) > tick)
      )
        return;
      cooldowns.set(key, tick + wait);
      if (!owner) cooldowns.set(actor, tick + wait);
      if (group)
        cooldowns.set(
          chatId,
          tick + Number(store.setting(chatId, "group:cooldown", "100")),
        );
      if (cooldowns.size > 5000) clearCache();
    }
    if (store.setting("global", "maintenance") === "on" && !owner) {
      await message.reply(
        english
          ? "⚔️ The bot is under maintenance."
          : "🌙 Tô afiando a espada. Volta depois.",
      );
      return;
    }
    const response =
      store.setting("custom", name) ||
      (group && store.setting(chatId, "custom:" + name));
    const cmd =
      registry.get(name === "antispam" && group ? "antispamgrupo" : name) ||
      (response ? { name, run: async () => response } : null);
    if (!cmd) {
      const suggestions = registry.suggest(name);
      // Em grupo, só responde quando parece erro de digitação de um comando real.
      if (group && !suggestions.length) return;
      await message.reply(
        english
          ? `⚠️ COMMAND NOT FOUND\n${suggestions.length ? `Perhaps: ${suggestions.map((x) => prefix + x).join(", ")}\n` : ""}Use ${prefix}menu.`
          : `⚠️ COMANDO NÃO ENCONTRADO\n${suggestions.length ? `Talvez: ${suggestions.map((x) => prefix + x).join(", ")}\n` : ""}Digite ${prefix}menu.`,
      );
      return;
    }
    if (
      group &&
      (store.setting(chatId, "command:" + cmd.name) === "off" ||
        store.setting(
          chatId,
          "feature:" + (cmd.meter ? "Medidores" : cmd.category),
        ) === "off" ||
        (cmd.name === "forca" &&
          parts[0] === "medidor" &&
          store.setting(chatId, "feature:Medidores") === "off"))
    ) {
      await message.reply(
        english
          ? `🌙 ${prefix}${cmd.name} is disabled in this group. A group administrator can change it.`
          : `🌙 ${prefix}${cmd.name} está desativado neste grupo. Um administrador pode ajustar a preferência.`,
      );
      return;
    }
    const operation = pending.get(key);
    const confirmation = cmd.permission === "confirmação";
    const ownerConfirmation = confirmation && operation?.type === "owner";
    const needsAdmin =
      cmd.permission === "admin" ||
      (confirmation && !ownerConfirmation && group);
    if (cmd.hidden && !owner) return;
    if ((cmd.permission === "dono" || ownerConfirmation) && !owner) {
      await message.reply(
        english
          ? "⚠️ Only the bot owner can use this command."
          : "⚔️ Tira a mão, esse é só do meu proprietário.",
      );
      return;
    }
    if (cmd.primary && !primary) {
      await message.reply(
        english
          ? "⚠️ Only the primary owner can use this command."
          : "⚔️ Só meu dono principal encosta nesse.",
      );
      return;
    }
    if (cmd.vip && !user.vip) {
      await message.reply(
        english
          ? "💎 This command requires VIP status."
          : "💎 Esse é VIP. Volta quando for alguém.",
      );
      return;
    }
    if (cmd.private && group) {
      await message.reply(
        english
          ? "⚠️ Use this command in a private chat."
          : "⚠️ Use este comando em conversa privada.",
      );
      return;
    }
    if ((cmd.permission === "grupo" || needsAdmin) && !group) {
      await message.reply(
        english
          ? "⚠️ This command requires a group."
          : "⚠️ Este comando exige um grupo.",
      );
      return;
    }
    if (needsAdmin) {
      const participant = chat.participants.find((p) =>
        [rawActor, actor].includes(p.id._serialized),
      );
      if (!participant || !(participant.isAdmin || participant.isSuperAdmin)) {
        await message.reply(
          english
            ? "⚠️ Only group administrators can use this command."
            : "🛡️ Boa tentativa. Isso é só pros administradores.",
        );
        return;
      }
    }
    if (
      cmd.botAdmin ||
      (confirmation &&
        !ownerConfirmation &&
        cmd.name === "confirmar" &&
        !!operation &&
        group)
    ) {
      const admins = chat.participants.filter(
        (p) => p.isAdmin || p.isSuperAdmin,
      );
      let authorized = admins.some((p) =>
        [botId, botRawId].includes(p.id._serialized),
      );
      if (!authorized)
        for (const p of admins) {
          if (
            (await phoneId(client, p.id._serialized, { isActive })) === botId
          ) {
            authorized = true;
            break;
          }
          if (!isActive()) return;
        }
      if (!isActive()) return;
      if (!authorized) {
        await message.reply(
          english
            ? "⚠️ The bot must be a group administrator."
            : "🛡️ Me dá adm primeiro, aí eu resolvo.",
        );
        return;
      }
    }
    if (cmd.required && !text) {
      const sample = example(cmd);
      const invocation = (args) =>
        `${prefix}${cmd.name}${args ? " " + args : ""}`;
      await message.reply(
        english
          ? `⚠️ Missing arguments.\nUse ${invocation(commandUsage(cmd, "en"))}${sample === null ? "" : "\nExample: " + invocation(sample)}`
          : `⚠️ Faltam argumentos.\nUse ${invocation(cmd.usage)}${sample === null ? "" : "\nExemplo: " + invocation(sample)}`,
      );
      return;
    }
    const messageId = message.id?._serialized;
    if (
      typeof messageId === "string" &&
      messageId.length > 0 &&
      messageId.length <= 512
    ) {
      const inserted = store.run(
        "INSERT OR IGNORE INTO message_receipts(id,received) VALUES(?,?)",
        messageId,
        now(),
      );
      if (!inserted.changes) return;
      if (++processedMessages % 1000 === 0) cleanReceipts(now() - 7 * 86400000);
    }
    const target = async () => {
      const id = await phoneId(client, message.mentionedIds?.[0], { isActive });
      if (!isActive()) throw Error("Conexão encerrada.");
      return id;
    };
    const context = {
      client,
      store,
      registry,
      message,
      chat,
      chatId,
      actor,
      botId,
      ownerId,
      pending,
      prefix,
      language,
      args: parts,
      text,
      backupDir,
      lifecycle,
      isActive,
      clearCache,
      target,
    };
    try {
      if (pending.size > 5000) clearCache();
      store.run(
        "INSERT INTO command_history VALUES(?,?,?,?)",
        actor,
        chatId,
        cmd.name,
        tick,
      );
      if (needsAdmin || cmd.permission === "dono" || ownerConfirmation)
        logger.info(`comando administrativo: ${cmd.name}`);
      const heavy =
        ["Figurinhas", "Downloads"].includes(cmd.category) ||
        heavyTools.has(cmd.name);
      const queue = heavy
        ? mediaQueue
        : ["Pesquisa", "Internet", "YouTube"].includes(cmd.category)
          ? networkQueue
          : null;
      const run = () => (isActive() ? cmd.run(context) : undefined);
      const result = await (queue ? queue(run) : run());
      if (!isActive()) return;
      if (
        needsAdmin &&
        [
          "kick",
          "promote",
          "demote",
          "resetwarn",
          "warn",
          "confirmar",
          "mute",
          "unmute",
        ].includes(cmd.name)
      ) {
        store.run(
          "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
          chatId,
          actor,
          "tentativa: " +
            cmd.name +
            (cmd.name === "confirmar" && operation
              ? ": " + operation.type
              : ""),
          tick,
        );
      }
      if (result) await message.reply(result);
      if (
        group &&
        message.mentionedIds?.length === 1 &&
        cmd.permission !== "admin" &&
        cmd.permission !== "dono" &&
        !confirmation
      ) {
        const id = await target();
        if (!isActive()) return;
        const afk =
          id && id !== actor ? store.setting(chatId, "afk:" + id) : "";
        if (afk)
          await message.reply(
            english
              ? `🌙 The mentioned person is away: ${afk}`
              : `🌙 A pessoa marcada está ausente: ${afk}`,
          );
      }
    } catch (error) {
      if (!isActive()) return;
      if (error instanceof PublicNetworkInputError) {
        await message.reply("⚠️ " + (english ? error.english : error.message));
        return;
      }
      if (error.code === "MEDIA_QUEUE_FULL") {
        await message.reply(
          english
            ? "🌙 The media queue is full. Try again shortly."
            : "🌙 A fila de mídia está cheia. Tente outra vez em instantes.",
        );
        return;
      }
      if (error.code === "NETWORK_QUEUE_FULL") {
        await message.reply(
          english
            ? "🌙 The search queue is full. Try again shortly."
            : "🌙 A fila de consultas está cheia. Tente outra vez em instantes.",
        );
        return;
      }
      logger.error(`falha no comando: ${cmd.name}: ${error.name}`);
      await message.reply(
        english
          ? "⚠️ I could not confirm the result. Check the current state before repeating the action."
          : "⚠️ Não foi possível confirmar o resultado. Verifique o estado antes de repetir a ação.",
      );
    }
  };
}
module.exports = { createRouter, phoneId };
