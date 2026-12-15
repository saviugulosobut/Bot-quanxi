"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const rpg = require("../src/systems/rpg");
const guilds = require("../src/systems/guilds");
const reminders = require("../src/systems/reminders");

test("convites e simulações omitem identificador do proprietário e mantêm menção de membro comum", async () => {
  const store = new Store(":memory:");
  const registry = buildRegistry();
  const owner = "111@c.us",
    actor = "333@c.us",
    other = "444@c.us";
  const replies = [];
  const c = {
    store,
    ownerId: owner,
    botId: "999@c.us",
    actor,
    chatId: "g@g.us",
    prefix: "!",
    args: [],
    client: {},
    target: async () => owner,
    chat: {
      isGroup: true,
      participants: [owner, actor, other].map((id) => ({
        id: { _serialized: id },
      })),
    },
    message: {
      mentionedIds: [owner],
      reply: async (...args) => {
        replies.push(args);
      },
    },
  };
  for (const name of ["duelo", "convidaramizade", "casar", "beijar"]) {
    const before = replies.length;
    await registry.get(name).run(c);
    assert.equal(replies.length, before + 1, name);
    assert.doesNotMatch(replies.at(-1)[0], /111/, name);
    assert.ok(!replies.at(-1)[2].mentions.includes(owner), name);
  }
  rpg.join(store, actor, "cacador");
  rpg.join(store, owner, "cacador");
  guilds.create(store, c.chatId, actor, "Vigias");
  await registry.get("convidarcla").run(c);
  assert.doesNotMatch(replies.at(-1)[0], /111/);
  assert.deepEqual(replies.at(-1)[2].mentions, []);
  guilds.accept(store, c.chatId, owner);
  await registry.get("lidercla").run(c);
  assert.doesNotMatch(replies.at(-1)[0], /111/);
  assert.deepEqual(replies.at(-1)[2].mentions, []);
  await registry
    .get("batalha")
    .run({ ...c, message: { ...c.message, mentionedIds: [owner, other] } });
  assert.doesNotMatch(replies.at(-1)[0], /111/);
  assert.match(replies.at(-1)[0], /@444/);
  assert.deepEqual(replies.at(-1)[2].mentions, [other]);
  const outsider = {
    ...c,
    target: async () => "555@c.us",
    message: { ...c.message, mentionedIds: ["555@c.us"] },
  };
  assert.match(
    await registry.get("beijar").run(outsider),
    /pessoa deste grupo/,
  );
  store.close();
});

test("lembretes em grupo não expõem proprietários, mantendo menção de usuários comuns", async () => {
  const store = new Store(":memory:");
  store.setSetting("owners", "222@c.us", "on");
  for (const user of ["111@c.us", "222@c.us", "333@c.us"])
    store.run(
      "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
      "g@g.us",
      user,
      "beber água",
      0,
    );
  const messages = [];
  await reminders.deliverDue(
    store,
    {
      getChatById: async (id) => ({
        id: { _serialized: id },
        isGroup: true,
        participants: [{ id: { _serialized: "333@c.us" } }],
      }),
      sendMessage: async (...args) => {
        messages.push(args);
      },
    },
    console,
    () => false,
    { ownerId: "111@c.us" },
  );
  assert.equal(messages.length, 3);
  for (const [, body, options] of messages.slice(0, 2)) {
    assert.doesNotMatch(body, /111|222/);
    assert.deepEqual(options.mentions, []);
    assert.match(body, /proprietário/);
  }
  assert.match(messages[2][1], /@333/);
  assert.deepEqual(messages[2][2].mentions, ["333@c.us"]);
  assert.equal(store.get("SELECT COUNT(*) AS n FROM reminders").n, 0);
  store.close();
});
