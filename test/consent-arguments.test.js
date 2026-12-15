"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const social = require("../src/systems/social");

test("ambiguous consent commands preserve proposals, invitations and existing relationships", async () => {
  const store = new Store(":memory:"),
    group = "g@g.us",
    sender = "1@c.us",
    recipient = "2@c.us";
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:prefix", "?");
    store.protect("9@c.us");
    store.propose(group, sender, recipient);
    social.request(store, group, sender, recipient, "amizade");
    social.request(store, group, sender, recipient, "rivalidade");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(actor, body) {
      let response;
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send(recipient, "?aceitar não"), /Use \?aceitar/);
    assert.match(await send(recipient, "?recusar sim"), /Use \?recusar/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM proposals").n, 1);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM relationships").n, 0);
    assert.match(
      await send(recipient, "?aceitarsocial amizade rivalidade"),
      /Use \?aceitarsocial/,
    );
    assert.match(
      await send(recipient, "?recusarsocial rivalidade amizade"),
      /Use \?recusarsocial/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM social_requests").n, 2);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM social_links").n, 0);
    assert.match(await send(recipient, "?aceitar"), /Pedido aceito/);
    assert.match(await send(recipient, "?divorciar não"), /Use \?divorciar/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM relationships").n, 1);
    assert.match(await send(recipient, "?divorciar"), /encerrado/);
    assert.match(
      await send(recipient, "?aceitarsocial amizade"),
      /Convite aceito/,
    );
    assert.match(
      await send(recipient, "?recusarsocial rivalidade"),
      /Convite recusado/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM social_links").n, 1);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM social_requests").n, 0);
    assert.throws(() => store.propose(group, sender, "9@c.us"), /protected/);
  } finally {
    store.close();
  }
});
