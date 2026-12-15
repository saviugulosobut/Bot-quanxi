"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { createModeration } = require("../src/core/moderation");

test("antispam compara mensagem inteira, isola grupos e protege administradores", async () => {
  const s = new Store(":memory:");
  s.setSetting("g@g.us", "repeat_filter", "on");
  s.setSetting("h@g.us", "repeat_filter", "on");
  const participants = [
    { id: { _serialized: "1@c.us" } },
    { id: { _serialized: "9@c.us" }, isAdmin: true },
    { id: { _serialized: "2@c.us" }, isAdmin: true },
  ];
  const moderate = createModeration({
    store: s,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
  });
  let deleted = 0;
  const send = (group, actor, body) =>
    moderate({
      from: group,
      author: actor,
      body,
      getChat: async () => ({ participants }),
      delete: async () => {
        deleted++;
      },
    });
  const prefix = "a".repeat(400);
  assert.equal(await send("g@g.us", "1@c.us", prefix + "1"), false);
  assert.equal(await send("g@g.us", "1@c.us", prefix + "2"), false);
  assert.equal(await send("h@g.us", "1@c.us", prefix + "2"), false);
  assert.equal(await send("g@g.us", "2@c.us", prefix + "2"), false);
  assert.equal(await send("g@g.us", "1@c.us", prefix + "2"), true);
  assert.equal(deleted, 1);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM moderation_history").n, 1);
  s.close();
});
