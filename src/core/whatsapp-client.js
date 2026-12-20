"use strict";
const { EventEmitter } = require("node:events");
const { MessageMedia, Poll } = require("./whatsapp-values");

const local = (id) =>
  typeof id === "string"
    ? id.replace(/:\d+@/, "@").replace(/@s\.whatsapp\.net$/, "@c.us")
    : undefined;
const remote = (id) => id.replace(/@c\.us$/, "@s.whatsapp.net");
const identity = (id) => ({ _serialized: id });
// Metadados de grupo recentes são reaproveitados pelas consultas de conversa; os
// eventos de grupo e de participantes invalidam a cópia assim que algo muda.
const CHAT_FRESH_MS = 20000;
// Imagens já enviadas (menus) são reenviadas sem novo upload por algumas horas.
const MEDIA_REUSE_MS = 3 * 60 * 60 * 1000;

class WhatsAppClient extends EventEmitter {
  constructor({
    authPath,
    phone,
    signal,
    load = () => import("@whiskeysockets/baileys"),
  }) {
    super();
    Object.assign(this, { authPath, phone, signal, load });
    this.groups = new Map();
    this.uploaded = new WeakMap();
    this.closed = false;
    this.credsWritten = Promise.resolve();
  }

  async initialize() {
    const api = (this.api = await this.load());
    if (this.closed || this.signal?.aborted) return;
    const { state, saveCreds } = await api.useMultiFileAuthState(this.authPath);
    if (this.closed || this.signal?.aborted) return;
    if (!state.creds.registered && !this.phone) {
      this.emit(
        "fatal",
        "Configure BOT_NUMBER em .env para receber o código de pareamento.",
      );
      return;
    }
    const { default: pino } = await import("pino");
    if (this.closed || this.signal?.aborted) return;
    const sock = (this.sock = api.default({
      auth: state,
      browser: api.Browsers.ubuntu("Chrome"),
      logger: pino({ level: "silent" }),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      cachedGroupMetadata: async (id) => {
        const cached = this.groups.get(id);
        if (cached?.until > Date.now()) return cached.metadata;
      },
    }));
    sock.ev.on("creds.update", () => {
      this.credsWritten = this.credsWritten.then(saveCreds).catch(() => {
        if (!this.closed)
          this.emit("fatal", "Não foi possível salvar a sessão do WhatsApp.");
      });
    });
    let requested = false;
    sock.ev.on(
      "connection.update",
      async ({ qr, connection, lastDisconnect }) => {
        if (this.closed) return;
        if (connection === "close") {
          this.connected = false;
          const status = lastDisconnect?.error?.output?.statusCode;
          if (status === api.DisconnectReason.loggedOut)
            this.emit(
              "fatal",
              "Sessão desvinculada. Renomeie a pasta data/whatsapp-session e inicie de novo.",
            );
          else this.emit("disconnected", status || "socket fechado");
          return;
        }
        if (connection === "open") {
          this.connected = true;
          this.info = {
            wid: identity(local(sock.user?.id)),
            lid: local(sock.user?.lid),
          };
          this.emit("ready");
        }
        if (qr && !state.creds.registered && !requested) {
          requested = true;
          try {
            const code = await sock.requestPairingCode(this.phone);
            if (!this.closed && !this.connected) this.emit("pairing", code);
          } catch {
            if (!this.closed)
              this.emit("disconnected", "falha ao solicitar código");
          }
        }
      },
    );
    sock.ev.on("messages.upsert", ({ type, messages }) => {
      if (this.closed || !this.connected || type !== "notify") return;
      for (const msg of messages) {
        const from = local(msg.key?.remoteJid);
        if (
          msg.key?.fromMe ||
          !msg.message ||
          !/@(?:g\.us|c\.us|lid)$/.test(from || "")
        )
          continue;
        this.emit("message", this.wrap(msg));
      }
    });
    sock.ev.on("groups.update", (updates) => {
      for (const { id } of updates) this.groups.delete(id);
    });
    sock.ev.on("group-participants.update", ({ id, action }) => {
      this.groups.delete(id);
      if (this.closed || !this.connected) return;
      if (action === "add" || action === "remove")
        this.emit(action === "add" ? "group_join" : "group_leave", {
          chatId: id,
        });
    });
  }

  async destroy() {
    this.closed = true;
    this.connected = false;
    await this.sock?.end(undefined);
    await this.credsWritten;
  }

  async getContactLidAndPhone(ids) {
    const mapping = this.sock.signalRepository.lidMapping;
    return Promise.all(
      ids.map(async (id) => ({
        lid: id.endsWith("@lid")
          ? id
          : local(await mapping.getLIDForPN(remote(id))),
        pn: id.endsWith("@c.us") ? id : local(await mapping.getPNForLID(id)),
      })),
    );
  }

  async getChatById(id) {
    const sock = this.sock;
    const isGroup = id.endsWith("@g.us");
    if (!isGroup) return { id: identity(id), isGroup, participants: [] };
    const cached = this.groups.get(id);
    let metadata =
      cached && Date.now() - cached.fetched < CHAT_FRESH_MS
        ? cached.metadata
        : undefined;
    if (!metadata) {
      metadata = await sock.groupMetadata(id);
      if (metadata?.id !== id || !Array.isArray(metadata.participants))
        throw Error("Metadados do grupo indisponíveis.");
      this.groups.delete(id);
      this.groups.set(id, {
        metadata,
        fetched: Date.now(),
        until: Date.now() + 30000,
      });
      if (this.groups.size > 256)
        this.groups.delete(this.groups.keys().next().value);
    }
    const change = (action) => async (ids) => {
      this.groups.delete(id);
      try {
        return await sock.groupParticipantsUpdate(id, ids.map(remote), action);
      } finally {
        this.groups.delete(id);
      }
    };
    return {
      id: identity(id),
      isGroup,
      name: metadata.subject,
      participants: metadata.participants.map((p) => ({
        id: identity(local(p.id)),
        isAdmin: p.admin === "admin",
        isSuperAdmin: p.admin === "superadmin",
      })),
      addParticipants: change("add"),
      removeParticipants: change("remove"),
      promoteParticipants: change("promote"),
      demoteParticipants: change("demote"),
      getInviteCode: () => sock.groupInviteCode(id),
      revokeInvite: () => sock.groupRevokeInvite(id),
      setMessagesAdminsOnly: async (flag) => {
        await sock.groupSettingUpdate(
          id,
          flag ? "announcement" : "not_announcement",
        );
        return true;
      },
      setSubject: async (name) => {
        await sock.groupUpdateSubject(id, name);
        return true;
      },
    };
  }

  async sendMessage(id, value, options = {}, quoted) {
    if (this.closed || !this.connected) throw Error("WhatsApp desconectado.");
    const mentions = (options.mentions || []).map(remote);
    let content;
    if (value instanceof Poll)
      content = {
        poll: { name: value.name, values: value.values, selectableCount: 1 },
      };
    else if (value instanceof MessageMedia) {
      let bytes = Buffer.from(value.data, "base64");
      if (options.sendMediaAsSticker && value.mimetype !== "image/webp")
        bytes = await require("../systems/media").convert(bytes, "webp", {
          animated: value.mimetype.startsWith("video/"),
          filter: value.mimetype.startsWith("video/")
            ? "fps=12,scale=512:512:force_original_aspect_ratio=decrease"
            : "scale=512:512:force_original_aspect_ratio=decrease",
          max: 1024 * 1024,
        });
      if (this.closed || !this.connected) throw Error("WhatsApp desconectado.");
      const type = options.sendMediaAsSticker
        ? "sticker"
        : options.sendMediaAsDocument
          ? "document"
          : /^(image|video|audio)\//.exec(value.mimetype)?.[1] || "document";
      content = {
        [type]: bytes,
        mimetype: type === "sticker" ? "image/webp" : value.mimetype,
        fileName: value.filename,
        caption: options.caption,
        mentions,
      };
    } else content = { text: value, mentions, linkPreview: null };
    const reusable =
      !quoted &&
      process.env.MEDIA_REUSE !== "off" &&
      value instanceof MessageMedia &&
      !!content.image;
    if (reusable) {
      const hit = this.uploaded.get(value);
      if (hit && hit.until > Date.now()) {
        try {
          return await this.relayImage(id, hit.image, options.caption, mentions);
        } catch {
          this.uploaded.delete(value); // volta ao envio normal, com upload
        }
      }
    }
    const sent = await this.sock.sendMessage(remote(id), content, {
      quoted,
      mediaUploadTimeoutMs: options.mediaUploadTimeoutMs,
    });
    if (reusable) {
      // eslint-disable-next-line no-unused-vars
      const { caption, contextInfo, ...image } = sent?.message?.imageMessage || {};
      if (
        image.url &&
        image.directPath &&
        image.mediaKey &&
        image.fileSha256 &&
        image.fileEncSha256
      )
        this.uploaded.set(value, { image, until: Date.now() + MEDIA_REUSE_MS });
    }
    return sent;
  }

  // Reenvia uma imagem já hospedada pelo WhatsApp: só a legenda muda, sem upload.
  async relayImage(id, image, caption, mentions) {
    const jid = remote(id);
    const message = this.api.generateWAMessageFromContent(
      jid,
      {
        imageMessage: {
          ...image,
          caption,
          ...(mentions.length ? { contextInfo: { mentionedJid: mentions } } : {}),
        },
      },
      { userJid: this.sock.user.id },
    );
    await this.sock.relayMessage(jid, message.message, {
      messageId: message.key.id,
    });
    return message;
  }

  wrap(raw) {
    const { key } = raw;
    const msg = this.api.normalizeMessageContent(raw.message) || {};
    const typeKey = this.api.getContentType(msg);
    const payload = msg[typeKey];
    const ctx = payload?.contextInfo;
    const from = local(key.remoteJid);
    const group = from.endsWith("@g.us");
    const types = {
      imageMessage: "image",
      videoMessage: "video",
      stickerMessage: "sticker",
      audioMessage: "audio",
      documentMessage: "document",
    };
    // A moderation check and the router share the same lookup for this message.
    let chat;
    return {
      from,
      author: group ? local(key.participant) : undefined,
      fromMe: !!key.fromMe,
      id: identity(JSON.stringify([from, key.participant, key.id])),
      body: msg.conversation || payload?.text || payload?.caption || "",
      mentionedIds: (ctx?.mentionedJid || []).map(local),
      type: types[typeKey] || "chat",
      hasMedia: !!types[typeKey],
      duration: Number(payload?.seconds || 0),
      rawData: { size: Number(payload?.fileLength || 0) },
      getChat: () => (chat ??= this.getChatById(from)),
      reply: (value, target, options) =>
        this.sendMessage(
          target || from,
          value,
          options,
          target && target !== from ? undefined : raw,
        ),
      delete: async (everyone) => {
        if (!everyone || this.closed || !this.connected)
          throw Error("Exclusão indisponível.");
        await this.sock.sendMessage(key.remoteJid, { delete: key });
      },
      hasQuotedMsg: !!ctx?.quotedMessage && !!ctx.stanzaId,
      getQuotedMessage: async () =>
        ctx?.quotedMessage &&
        this.wrap({
          key: {
            remoteJid: key.remoteJid,
            participant: ctx.participant,
            id: ctx.stanzaId,
            fromMe: [local(this.sock.user?.id), local(this.sock.user?.lid)]
              .filter(Boolean)
              .includes(local(ctx.participant)),
          },
          message: ctx.quotedMessage,
        }),
      downloadMediaStream: async () => ({
        stream: await this.api.downloadMediaMessage(raw, "stream", {}),
        mimetype:
          payload.mimetype ||
          (typeKey === "stickerMessage" ? "image/webp" : undefined),
        filename: payload.fileName,
      }),
    };
  }

  setDisplayName(name) {
    return this.sock.updateProfileName(name).then(() => true);
  }
  setStatus(text) {
    return this.sock.updateProfileStatus(text).then(() => true);
  }
  setProfilePicture(media) {
    return this.sock
      .updateProfilePicture(
        this.sock.user.id,
        Buffer.from(media.data, "base64"),
      )
      .then(() => true);
  }
  async getContactById(id) {
    return {
      block: () =>
        this.sock.updateBlockStatus(remote(id), "block").then(() => true),
      unblock: () =>
        this.sock.updateBlockStatus(remote(id), "unblock").then(() => true),
    };
  }
}
module.exports = { WhatsAppClient };
