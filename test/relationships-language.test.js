"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("marriage responses follow group language while preserving consent and privacy", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    store.protect("9@c.us");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const participants = ["1@c.us", "2@c.us", "3@c.us", "8@c.us", "9@c.us"].map(
      (id) => ({ id: { _serialized: id } }),
    );
    async function send(group, actor, body, mentions = []) {
      const replies = [];
      await route({
        from: group,
        author: actor,
        body,
        mentionedIds: mentions,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (...args) => replies.push(args),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    const en = "en@g.us";
    assert.match(
      (await send(en, "1@c.us", "!aceitar"))[0],
      /no pending proposal/,
    );
    assert.match(
      (await send(en, "1@c.us", "!casar @9", ["9@c.us"]))[0],
      /QUANXI IS NOT AVAILABLE/,
    );
    assert.match(
      (await send(en, "1@c.us", "!casar @3", ["3@c.us"]))[0],
      /Fictional proposal/,
    );
    assert.match(
      (await send(en, "2@c.us", "!aceitar"))[0],
      /no pending proposal/,
    );
    assert.match(
      (await send("pt@g.us", "3@c.us", "!aceitar"))[0],
      /não tem pedido pendente/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM relationships").n, 0);
    assert.match(
      (await send(en, "3@c.us", "!recusar"))[0],
      /Proposal declined/,
    );
    const proposal = await send(en, "1@c.us", "!casar @8", ["8@c.us"]);
    assert.match(proposal[0], /To: Participant/);
    assert.doesNotMatch(proposal[0], /@8/);
    assert.deepEqual(proposal[2].mentions, ["1@c.us"]);
    const pending = (await send(en, "1@c.us", "!pedidos"))[0];
    assert.match(pending, /Sent to Participant unavailable · marriage/);
    assert.doesNotMatch(pending, /@8/);
    assert.match(
      (await send(en, "1@c.us", "!retirarpedido desconhecido"))[0],
      /choose casamento, amizade or rivalidade/,
    );
    assert.match(
      (await send(en, "1@c.us", "!retirarpedido casamento"))[0],
      /Invitation withdrawn/,
    );
    assert.match(
      (await send(en, "1@c.us", "!pedidos"))[0],
      /no pending invitations/,
    );
    assert.match(
      (await send(en, "8@c.us", "!aceitar"))[0],
      /no pending proposal/,
    );
    await send(en, "1@c.us", "!casar @8", ["8@c.us"]);
    assert.match(
      (await send(en, "8@c.us", "!aceitar"))[0],
      /Fictional marriage registered/,
    );
    const couple = await send(en, "1@c.us", "!casal");
    assert.match(couple[0], /Fictional couple: @1 and Participant unavailable/);
    assert.doesNotMatch(couple[0], /@8/);
    assert.deepEqual(couple[2].mentions, ["1@c.us"]);
    assert.match(
      (await send(en, "1@c.us", "!divorciar"))[0],
      /Fictional marriage ended/,
    );
    assert.match(
      (await send(en, "1@c.us", "!casal"))[0],
      /not in a fictional marriage/,
    );
    assert.match(
      (await send("pt@g.us", "1@c.us", "!casar @2", ["2@c.us"]))[0],
      /Pedido fictício/,
    );
    assert.match(
      (await send("pt@g.us", "2@c.us", "!aceitar"))[0],
      /Casamento fictício registrado/,
    );
  } finally {
    store.close();
  }
});
