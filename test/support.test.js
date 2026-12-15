"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("lista administrativa de relatos é restrita ao dono no privado e pode ser paginada", async () => {
  const s = new Store(":memory:"),
    reg = buildRegistry(),
    owner = "1@c.us";
  s.setSetting("global", "antispam", "off");
  const route = createRouter({
    store: s,
    registry: reg,
    client: {},
    ownerId: owner,
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, group, body) => {
    const replies = [];
    await route({
      from: group ? "g@g.us" : actor,
      author: group ? actor : undefined,
      body,
      mentionedIds: [],
      getChat: async () => ({ isGroup: group, participants: [] }),
      reply: async (text) => replies.push(text),
    });
    return replies[0];
  };
  for (let i = 1; i <= 6; i++)
    assert.match(
      await send("2@c.us", true, "!reportar relato " + i),
      /continua visível/,
    );
  assert.match(await send("2@c.us", false, "!relatos"), /proprietário/);
  assert.match(await send(owner, true, "!relatos"), /conversa privada/);
  const first = await send(owner, false, "!relatos");
  assert.match(first, /#6: relato 6/);
  assert.ok(!first.includes("#1:"));
  assert.match(await send(owner, false, "!relatos 2"), /#1: relato 1/);
  assert.match(await send(owner, false, "!relatos 0"), /página/);
  assert.match(
    await send("2@c.us", false, "!privacidade"),
    /textos enviados em relatos/,
  );
  s.close();
});
