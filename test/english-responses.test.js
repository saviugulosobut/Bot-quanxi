"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const reminders = require("../src/systems/reminders");

test("respostas econômicas seguem idioma do grupo sem alterar valores nem outro grupo", async () => {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  store.setSetting("en@g.us", "group:language", "en");
  store.user("1@c.us");
  store.run("UPDATE users SET wallet=100 WHERE id=?", "1@c.us");
  const route = createRouter({
    store,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (group, body) => {
    const replies = [];
    await route({
      from: group,
      author: "1@c.us",
      body,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => replies.push(text),
    });
    return replies[0];
  };
  try {
    assert.match(await send("en@g.us", "!saldo"), /Wallet: 100 blades/);
    assert.match(await send("pt@g.us", "!saldo"), /Carteira: 100 lâminas/);
    assert.match(
      await send("en@g.us", "!daily"),
      /\+100 blades · Wallet: 100 → 200/,
    );
    assert.match(await send("en@g.us", "!daily"), /Return in \d+ min/);
    assert.match(
      await send("en@g.us", "!depositar 30"),
      /Wallet: 200 → 170 · Bank: 0 → 30/,
    );
    assert.match(
      await send("pt@g.us", "!saldo"),
      /Carteira: 170 lâminas[\s\S]*Banco: 30 lâminas/,
    );
  } finally {
    store.close();
  }
});

test("lembretes em inglês preservam texto e protegem identidade no envio", async () => {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  store.setSetting("en@g.us", "group:language", "en");
  const registry = buildRegistry(),
    replies = [];
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (body) => {
    await route({
      from: "en@g.us",
      author: "1@c.us",
      body,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => replies.push(text),
    });
    return replies.at(-1);
  };
  try {
    assert.match(await send("!remind bad lembrete"), /duration such as/);
    assert.equal(await send("!remind 1m Beber água"), "⏰ Reminder scheduled.");
    assert.match(await send("!lembretes"), /YOUR REMINDERS[\s\S]*Beber água/);
    store.run("UPDATE reminders SET due=0");
    store.run(
      "INSERT INTO reminders(chat_id,user_id,body,due) VALUES('en@g.us','8@c.us','Privado',0)",
    );
    store.run(
      "INSERT INTO reminders(chat_id,user_id,body,due) VALUES('pt@g.us','1@c.us','Água',0)",
    );
    const sent = [];
    await reminders.deliverDue(
      store,
      {
        getChatById: async (id) => ({
          id: { _serialized: id },
          isGroup: true,
          participants: [{ id: { _serialized: "1@c.us" } }],
        }),
        sendMessage: async (...args) => sent.push(args),
      },
      console,
      () => false,
      { ownerId: "8@c.us" },
    );
    assert.match(sent[0][1], /Reminder for @1: Beber água/);
    assert.match(sent[1][1], /Reminder for the owner: Privado/);
    assert.deepEqual(sent[1][2].mentions, []);
    assert.match(sent[2][1], /Lembrete para @1: Água/);
  } finally {
    store.close();
  }
});
