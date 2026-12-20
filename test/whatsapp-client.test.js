"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter, once } = require("node:events");
const { WhatsAppClient } = require("../src/core/whatsapp-client");
const { MessageMedia } = require("../src/core/whatsapp-values");

function fixture({ registered = false, phone = "15550000000" } = {}) {
  const calls = [],
    sent = [];
  const sock = {
    ev: new EventEmitter(),
    user: { id: "15550000000:4@s.whatsapp.net", lid: "19@lid" },
    requestPairingCode: async (number) => {
      calls.push(number);
      return "ABCD1234";
    },
    sendMessage: async (...args) => sent.push(args),
    end: async () => {},
    groupMetadata: async (id) => ({
      id,
      subject: "Grupo",
      participants: [{ id: "2@lid", admin: "admin" }],
    }),
    signalRepository: {
      lidMapping: { getPNForLID: async () => "15550000002@s.whatsapp.net" },
    },
  };
  const client = new WhatsAppClient({
    phone,
    authPath: "/unused",
    load: async () => ({
      default: () => sock,
      Browsers: { ubuntu: () => [] },
      useMultiFileAuthState: async () => ({
        state: { creds: { registered } },
        saveCreds: async () => {},
      }),
      DisconnectReason: { loggedOut: 401 },
      normalizeMessageContent: (m) => m,
      getContentType: (m) => Object.keys(m)[0],
    }),
  });
  return { client, sock, calls, sent };
}

test("solicita somente um código por conexão e restaura sessão sem novo código", async () => {
  for (const registered of [false, true]) {
    const { client, sock, calls } = fixture({ registered });
    await client.initialize();
    const received = [];
    client.on("pairing", (code) => received.push(code));
    sock.ev.emit("connection.update", { qr: "internal" });
    sock.ev.emit("connection.update", { qr: "new-internal" });
    await new Promise(setImmediate);
    assert.deepEqual(calls, registered ? [] : ["15550000000"]);
    assert.deepEqual(received, registered ? [] : ["ABCD1234"]);
    const ready = once(client, "ready");
    sock.ev.emit("connection.update", { connection: "open" });
    await ready;
    assert.equal(client.info.wid._serialized, "15550000000@c.us");
    await client.destroy();
  }
});

test("converte os identificadores, ignora histórico e preserva mensagem e arte na mesma entrega", async () => {
  const { client, sock, sent } = fixture({ registered: true });
  await client.initialize();
  sock.ev.emit("connection.update", { connection: "open" });
  const messages = [];
  client.on("message", (m) => messages.push(m));
  const raw = {
    key: { remoteJid: "71@g.us", participant: "2:10@lid", id: "abc" },
    message: { conversation: "!menu" },
  };
  sock.ev.emit("messages.upsert", { type: "append", messages: [raw] });
  sock.ev.emit("messages.upsert", { type: "notify", messages: [raw] });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].author, "2@lid");
  assert.equal(messages[0].body, "!menu");
  assert.equal((await messages[0].getChat()).participants[0].isAdmin, true);
  assert.deepEqual(await client.getContactLidAndPhone(["2@lid"]), [
    { lid: "2@lid", pn: "15550000002@c.us" },
  ]);
  await messages[0].reply("resposta");
  await client.sendMessage(
    "15550000002@c.us",
    new MessageMedia("image/png", "aQ=="),
    {
      caption: "menu",
      mediaUploadTimeoutMs: 2000,
    },
  );
  assert.equal(sent[0][2].quoted, raw);
  assert.equal(sent[1][0], "15550000002@s.whatsapp.net");
  assert.equal(sent[1][1].caption, "menu");
  assert.deepEqual(sent[1][1].image, Buffer.from("i"));
  assert.equal(sent[1][2].mediaUploadTimeoutMs, 2000);
  await client.destroy();
});

test("as imagens recebidas podem ser enviadas com legenda e convertidas em figurinha", async () => {
  const { client, sock, sent } = fixture({ registered: true });
  await client.initialize();
  sock.ev.emit("connection.update", { connection: "open" });
  const { asset } = require("../src/systems/media");
  const original = asset("menu");
  await client.sendMessage("15550000002@c.us", original, { caption: "menu" });
  assert.equal(sent[0][1].mimetype, "image/jpeg");
  assert.deepEqual(sent[0][1].image, Buffer.from(original.data, "base64"));
  assert.equal(sent[0][1].caption, "menu");
  await client.sendMessage("15550000002@c.us", asset("figurinhas"), {
    sendMediaAsSticker: true,
  });
  assert.equal(sent[1][1].mimetype, "image/webp");
  assert.equal(sent[1][1].sticker.subarray(8, 12).toString(), "WEBP");
  await client.destroy();
});
