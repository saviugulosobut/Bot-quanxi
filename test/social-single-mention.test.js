"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const social = require("../src/systems/social");

test("convites e remoção de vínculo recusam várias menções sem alterar estado", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.protect("9@c.us");
    social.request(store, "g@g.us", "1@c.us", "2@c.us", "amizade");
    social.respond(store, "g@g.us", "2@c.us", "amizade", true);
    const participants = ["1@c.us", "2@c.us", "3@c.us", "9@c.us"].map((id) => ({
      id: { _serialized: id },
    }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(actor, body, mentions = []) {
      let response;
      await route({
        from: "g@g.us",
        author: actor,
        body,
        mentionedIds: mentions,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    for (const command of [
      "casar",
      "convidaramizade",
      "convidarrivalidade",
      "duelo",
    ])
      assert.match(
        await send("1@c.us", `!${command} @2 @3`, ["2@c.us", "3@c.us"]),
        /uma única pessoa/,
      );
    assert.match(
      await send("1@c.us", "!desfazervinculo amizade @2 @3", [
        "2@c.us",
        "3@c.us",
      ]),
      /uma única pessoa/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM proposals").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM social_requests").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM group_duels").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM social_links").n, 1);
    assert.match(
      await send("1@c.us", "!desfazervinculo amizade @2", ["2@c.us"]),
      /Vínculo fictício encerrado/,
    );
    assert.match(
      await send("1@c.us", "!convidaramizade @2", ["2@c.us"]),
      /Convite de amizade/,
    );
    assert.match(
      await send("2@c.us", "!aceitarsocial amizade"),
      /Convite aceito/,
    );
    assert.match(
      await send("1@c.us", "!casar @2", ["2@c.us"]),
      /Pedido fictício/,
    );
    assert.match(await send("2@c.us", "!aceitar"), /Pedido aceito/);
    assert.match(
      await send("3@c.us", "!casar @9", ["9@c.us"]),
      /QUANXI NÃO ESTÁ DISPONÍVEL/,
    );
    assert.match(await send("1@c.us", "!duelo @3", ["3@c.us"]), /desafiado/i);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM group_duels").n, 1);
  } finally {
    store.close();
  }
});
