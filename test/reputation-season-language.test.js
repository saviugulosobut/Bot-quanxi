"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("reconhecimento, favoritos e temporada seguem idioma e protegem identidades", async () => {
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
    const participants = ["1@c.us", "2@c.us", "8@c.us", "9@c.us"].map((id) => ({
      id: { _serialized: id },
    }));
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
      return replies[0];
    }
    assert.match(
      (await send("en@g.us", "1@c.us", "!reputacao"))[0],
      /Your recognition in this group: 0/,
    );
    assert.match(
      (await send("pt@g.us", "1@c.us", "!reputacao"))[0],
      /Seu reconhecimento neste grupo: 0/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!reputacao @1", ["1@c.us"]))[0],
      /choose another person/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!reputacao @9", ["9@c.us"]))[0],
      /does not receive recognition/,
    );
    const owner = await send("en@g.us", "1@c.us", "!reputacao @8", ["8@c.us"]);
    assert.match(owner[0], /Participant received recognition/);
    assert.doesNotMatch(owner[0], /@8/);
    assert.deepEqual(owner[2].mentions, []);
    assert.match(
      (await send("en@g.us", "1@c.us", "!reputacao @2", ["2@c.us"]))[0],
      /already recognized someone/,
    );
    const recognition = await send("en@g.us", "2@c.us", "!rankreputacao");
    assert.match(recognition[0], /GROUP RECOGNITION/);
    assert.doesNotMatch(recognition[0], /@8/);
    assert.deepEqual(recognition[2].mentions, []);
    assert.match(
      (await send("en@g.us", "1@c.us", "!favoritos"))[0],
      /Your list is empty/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!favoritar rps"))[0],
      /!jokenpo saved/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!favoritos"))[0],
      /YOUR FAVORITES/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!favoritar remover rps"))[0],
      /Removed from your favorites/,
    );
    const month = new Date().toISOString().slice(0, 7);
    store.run(
      "INSERT INTO season_scores(group_id,user_id,month,points) VALUES(?,?,?,?)",
      "en@g.us",
      "8@c.us",
      month,
      4,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!temporada"))[0],
      /Your game points: 0/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!ranktemporada 2026-99"))[0],
      /Use a season/,
    );
    const season = await send("en@g.us", "1@c.us", "!ranktemporada");
    assert.match(season[0], /SEASON.*4 points/s);
    assert.doesNotMatch(season[0], /@8/);
    assert.deepEqual(season[2].mentions, []);
  } finally {
    store.close();
  }
});
