"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("social invitations and lists respect language, consent, groups and protected identities", async () => {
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
      (await send(en, "1@c.us", "!aceitarsocial amizade"))[0],
      /no valid invitation/,
    );
    assert.match(
      (await send(en, "1@c.us", "!convidaramizade @9", ["9@c.us"]))[0],
      /QUANXI is not available/,
    );
    const invitation = await send(en, "1@c.us", "!convidaramizade @8", [
      "8@c.us",
    ]);
    assert.match(
      invitation[0],
      /Fictional friendship invitation.*To: Participant/s,
    );
    assert.doesNotMatch(invitation[0], /@8/);
    assert.deepEqual(invitation[2].mentions, ["1@c.us"]);
    assert.match(
      (await send(en, "2@c.us", "!aceitarsocial amizade"))[0],
      /no valid invitation/,
    );
    assert.match(
      (await send("pt@g.us", "8@c.us", "!aceitarsocial amizade"))[0],
      /não há convite válido/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM social_links").n, 0);
    assert.match(
      (await send(en, "8@c.us", "!aceitarsocial amizade"))[0],
      /Invitation accepted/,
    );
    assert.match(
      (await send(en, "1@c.us", "!circulo"))[0],
      /Friendships: 1 · Rivalries: 0/,
    );
    const links = await send(en, "1@c.us", "!vinculos");
    assert.match(links[0], /friendship: Participant unavailable/);
    assert.doesNotMatch(links[0], /@8/);
    assert.deepEqual(links[2].mentions, []);
    assert.match(
      (await send(en, "1@c.us", "!historicosocial"))[0],
      /friendship accepted/,
    );
    assert.match(
      (await send(en, "1@c.us", "!desfazervinculo amizade @8", ["8@c.us"]))[0],
      /Fictional bond ended/,
    );
    assert.match(
      (await send(en, "1@c.us", "!historicosocial"))[0],
      /friendship ended/,
    );
    assert.match(
      (
        await send("pt@g.us", "1@c.us", "!convidarrivalidade @2", ["2@c.us"])
      )[0],
      /Convite de rivalidade fictícia/,
    );
    assert.match(
      (await send("pt@g.us", "2@c.us", "!recusarsocial rivalidade"))[0],
      /Convite recusado/,
    );
  } finally {
    store.close();
  }
});
