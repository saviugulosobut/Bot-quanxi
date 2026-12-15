"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const {
  createGroupNotifications,
  RETENTION,
  LIMIT,
} = require("../src/core/group-notifications");

test("boas-vindas e despedidas ignoram eventos repetidos sem misturar grupos", async () => {
  const store = new Store(":memory:"),
    sent = [];
  let now = 1000,
    release,
    active = true;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const notify = createGroupNotifications({
    store,
    asset: (key) => `arte:${key}`,
    now: () => now,
    isActive: () => active,
    client: {
      sendMessage: async (...args) => {
        sent.push(args);
        if (sent.length === 1) await pending;
      },
    },
  });
  const event = (chatId, id) => ({
    chatId,
    id: id ? { _serialized: id } : undefined,
  });
  try {
    for (const group of ["a@g.us", "b@g.us"]) {
      store.setSetting(group, "welcome", "on");
      store.setSetting(group, "goodbye", "on");
    }
    store.setSetting("a@g.us", "welcome_text", "Olá, equipe!");
    const first = notify("group_join", event("a@g.us", "same"));
    await notify("group_join", event("a@g.us", "same"));
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0], [
      "a@g.us",
      "arte:welcome",
      { caption: "Olá, equipe!" },
    ]);
    await notify("group_join", event("b@g.us", "same"));
    await notify("group_leave", event("a@g.us", "same"));
    assert.equal(sent.length, 3);
    release();
    await first;
    now += RETENTION;
    await notify("group_join", event("a@g.us", "same"));
    await notify("group_join", event("a@g.us"));
    await notify("group_join", event("a@g.us"));
    assert.equal(sent.length, 6);
    store.setSetting("a@g.us", "welcome", "off");
    await notify("group_join", event("a@g.us", "another"));
    active = false;
    await notify("group_leave", event("a@g.us", "another"));
    assert.equal(sent.length, 6);
  } finally {
    store.close();
  }
});

test("memória de eventos é limitada e ignora notificações fora de grupos", async () => {
  const store = new Store(":memory:");
  store.setSetting("a@g.us", "welcome", "on");
  let count = 0;
  const notify = createGroupNotifications({
    store,
    asset: () => null,
    now: () => 1000,
    client: {
      sendMessage: async () => {
        count++;
      },
    },
  });
  try {
    for (let i = 0; i <= LIMIT; i++)
      await notify("group_join", {
        chatId: "a@g.us",
        id: { _serialized: String(i) },
      });
    assert.equal(count, LIMIT + 1);
    await notify("group_join", { chatId: "a@g.us", id: { _serialized: "0" } });
    assert.equal(count, LIMIT + 2);
    await notify("group_join", { chatId: "1@c.us", id: { _serialized: "x" } });
    await notify("other", { chatId: "a@g.us", id: { _serialized: "x" } });
    assert.equal(count, LIMIT + 2);
  } finally {
    store.close();
  }
});
