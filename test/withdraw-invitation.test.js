"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { withdraw } = require("../src/systems/invitations");
const social = require("../src/systems/social");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("retirada exige remetente e grupo, distingue destinatários e impede aceite posterior", () => {
  const s = new Store(":memory:"),
    now = Date.now();
  try {
    s.propose("g@g.us", "a", "b");
    s.propose("outro@g.us", "a", "c");
    social.request(s, "g@g.us", "a", "b", "amizade", now);
    social.request(s, "g@g.us", "a", "c", "amizade", now);
    social.request(s, "g@g.us", "d", "a", "amizade", now);
    assert.throws(
      () => withdraw(s, "g@g.us", "a", "amizade", null, now),
      /mais de um/,
    );
    assert.equal(s.get("SELECT COUNT(*) AS n FROM social_requests").n, 3);
    assert.equal(withdraw(s, "g@g.us", "a", "amizade", "b", now), true);
    assert.throws(
      () => social.respond(s, "g@g.us", "b", "amizade", true, now),
      /não há convite/,
    );
    assert.equal(withdraw(s, "g@g.us", "a", "amizade", null, now), true);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM social_requests").n, 1);
    assert.equal(withdraw(s, "g@g.us", "b", "casamento", null, now), false);
    assert.equal(withdraw(s, "g@g.us", "a", "casamento", "b", now), true);
    assert.throws(() => s.respond("g@g.us", "b", true), /no proposal/);
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM proposals WHERE group_id='outro@g.us'")
        .n,
      1,
    );
    assert.throws(
      () => withdraw(s, "g@g.us", "a", "__proto__", null, now),
      /escolha/,
    );
  } finally {
    s.close();
  }
});

test("retirada pelo roteador usa uma menção somente para desambiguar e respeita expiração", async () => {
  const s = new Store(":memory:");
  s.setSetting("global", "antispam", "off");
  const now = Date.now(),
    responses = [];
  social.request(s, "g@g.us", "1@c.us", "2@c.us", "amizade", now);
  social.request(s, "g@g.us", "1@c.us", "3@c.us", "amizade", now);
  social.request(s, "g@g.us", "1@c.us", "4@c.us", "rivalidade", now - 86400001);
  const route = createRouter({
    store: s,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = (body, mentionedIds = []) =>
    route({
      from: "g@g.us",
      author: "1@c.us",
      body,
      mentionedIds,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => responses.push(text),
    });
  try {
    await send("!retirarpedido amizade");
    assert.match(responses.at(-1), /mais de um/);
    await send("!retirarpedido amizade @2", ["2@c.us"]);
    assert.match(responses.at(-1), /Pedido retirado/);
    await send("!retirarpedido amizade");
    assert.match(responses.at(-1), /Pedido retirado/);
    await send("!retirarpedido rivalidade");
    assert.match(responses.at(-1), /Nenhum pedido enviado e válido/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM social_requests").n, 1);
  } finally {
    s.close();
  }
});
