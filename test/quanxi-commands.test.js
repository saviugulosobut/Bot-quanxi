"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const { createConversation } = require("../src/core/conversation");

const group = "10@g.us";
const admin = "11@c.us";
const member = "12@c.us";
const bot = "13@c.us";

function setup(t, { botAdmin = true, changed = true, gemini = true } = {}) {
  const store = new Store(":memory:");
  t.after(() => store.close());
  store.setSetting("global", "antispam", "off");
  const changes = [],
    replies = [],
    prompts = [],
    images = [];
  const options = {
    store,
    registry: buildRegistry(),
    client: { sendMessage: async (...args) => images.push(args) },
    botId: bot,
    ownerId: "99@c.us",
    logger: { info() {}, error() {} },
  };
  const route = createRouter(options);
  const talk = createConversation({
    ...options,
    available: () => gemini,
    generate: async (request) => {
      prompts.push(request);
      return "!unmute";
    },
  });
  let sequence = 0;
  async function send(body, author = admin, extra = {}) {
    const message = {
      from: group,
      author,
      body,
      id: { _serialized: String(++sequence) },
      getChat: async () => ({
        isGroup: true,
        participants: [
          { id: { _serialized: admin }, isAdmin: true },
          { id: { _serialized: bot }, isAdmin: botAdmin },
          { id: { _serialized: member } },
        ],
        setMessagesAdminsOnly: async (value) => {
          changes.push(value);
          return changed;
        },
      }),
      reply: async (answer) => replies.push(answer),
      ...extra,
    };
    if (!(await talk(message))) await route(message);
  }
  return { store, send, changes, replies, prompts, images };
}

test("menu com e sem ! envia a mesma arte e legenda com emojis", async (t) => {
  const { send, images, prompts } = setup(t, { gemini: false });
  await send("menu", member);
  await send("!menu", member);
  assert.equal(images.length, 2);
  assert.equal(images[0][1].mimetype, "image/jpeg");
  const caption = images[0][2].caption;
  assert.equal(caption, images[1][2].caption);
  assert.ok(caption.length <= 1024);
  assert.match(caption, /🎮 !menujogos/);
  assert.match(caption, /💰 !menueco/);
  assert.equal(prompts.length, 0);
});

test("ordens claras fecham e abrem o grupo pelo roteador, sem Gemini e sem repetir efeito", async (t) => {
  const { store, send, changes, replies, prompts } = setup(t, {
    gemini: false,
  });
  store.setSetting(group, "group:prefix", ".");
  const messageId = { _serialized: "fechar-pedido" };
  await send("Quanxi, fecha o grupo!", admin, { id: messageId });
  await send("Quanxi, fecha o grupo!", admin, { id: messageId });
  await send("Quanxi, por favor, libera o grupo.", admin);
  assert.deepEqual(changes, [true, false]);
  assert.match(replies[0], /Grupo fechado.*Só admins/);
  assert.match(replies[1], /Grupo aberto.*Todos/);
  assert.equal(prompts.length, 0);
  assert.equal(
    store.get(
      "SELECT COUNT(*) AS total FROM moderation_history WHERE chat_id=?",
      group,
    ).total,
    2,
  );
});

test("ordens preservam permissões, ajustes do grupo e o resultado real do WhatsApp", async (t) => {
  const a = setup(t);
  await a.send("Quanxi, fecha o grupo", member);
  assert.match(a.replies.at(-1), /Apenas administradores/);
  a.store.setSetting(group, "command:mute", "off");
  await a.send("Quanxi, fecha o grupo");
  assert.match(a.replies.at(-1), /desativado/);
  a.store.setSetting(group, "command:mute", "on");
  a.store.setSetting(group, "group:noprefix", "off");
  await a.send("Quanxi, fecha o grupo");
  a.store.setSetting(group, "group:noprefix", "on");
  a.store.setSetting(group, "group:talk", "off");
  await a.send("Quanxi, abre o grupo");
  assert.deepEqual(a.changes, []);
  await a.send("!mute");
  assert.deepEqual(a.changes, [true]);
  const b = setup(t, { botAdmin: false });
  await b.send("Quanxi, abre o grupo");
  assert.match(b.replies.at(-1), /bot precisa ser administrador/);
  assert.deepEqual(b.changes, []);
  const c = setup(t, { changed: false });
  await c.send("Quanxi, fecha o grupo");
  assert.match(c.replies.at(-1), /recusou/);
  assert.doesNotMatch(c.replies.at(-1), /Grupo fechado/);
});

test("pergunta ou negação pode receber conversa, mas nem a saída Gemini nem fala solta altera o grupo", async (t) => {
  const { send, changes, replies, prompts } = setup(t);
  await send("fecha o grupo");
  await send('Quanxi, o que significa "fecha o grupo"?');
  await send("Quanxi, não abre o grupo", member);
  assert.deepEqual(changes, []);
  assert.equal(prompts.length, 2);
  assert.deepEqual(replies, ["!unmute", "!unmute"]);
  assert.match(prompts[0].system, /calma, confiante/);
});

test("catálogo completo preserva o medidor defesa e registra tbdefesa para o tribunal", async () => {
  const registry = buildRegistry();
  assert.equal(registry.get("defesa").meter, true);
  assert.match(registry.get("tbdefesa").description, /Réu/);
  const replies = [];
  await registry.get("menutribunal").run({
    prefix: "!",
    message: { reply: async (text) => replies.push(text) },
  });
  assert.match(replies[0], /!tbdefesa texto/);
});
