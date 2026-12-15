"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const game = require("../src/systems/group-circuit");

test("circuit follows the group language, protects identities and keeps scoring", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    store.setSetting("en@g.us", "group:prefix", "?");
    const participants = ["1@c.us", "2@c.us"].map((id) => ({
      id: { _serialized: id },
    }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "1@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, actor, body) {
      const replies = [];
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (...args) => replies.push(args),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    assert.match(
      (await send("en@g.us", "1@c.us", "?circuito"))[0],
      /Circuit open/,
    );
    assert.match(
      (await send("en@g.us", "2@c.us", "?entrarcircuito"))[0],
      /Joined: 2\/8 participants/,
    );
    assert.match(
      (await send("en@g.us", "2@c.us", "?assumircircuito"))[0],
      /wait \d+ second/,
    );
    game.start(store, "en@g.us", "1@c.us", Date.now(), (n) => n - 1);
    const status = await send("en@g.us", "2@c.us", "?circuitoatual");
    assert.match(status[0], /LANTERN CIRCUIT/);
    assert.match(status[0], /Turn: Current player/);
    assert.doesNotMatch(status[0], /@1/);
    assert.deepEqual(status[2].mentions, []);
    assert.match(
      (await send("en@g.us", "2@c.us", "?acionarcircuito 1"))[0],
      /wait for your turn/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "?acionarcircuito 1"))[0],
      /Moves: 1\/20/,
    );
    assert.match(
      (await send("en@g.us", "2@c.us", "?acionarcircuito 2"))[0],
      /Moves: 2\/20/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "?acionarcircuito 3"))[0],
      /went dark in 3 move/,
    );
    assert.match(
      (await send("en@g.us", "2@c.us", "?circuitoatual"))[0],
      /received one point each/,
    );
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id='en@g.us'",
      ).n,
      2,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "?fecharcircuito"))[0],
      /Result removed/,
    );
    assert.match(
      (await send("pt@g.us", "2@c.us", "!circuito"))[0],
      /Circuito aberto/,
    );
  } finally {
    store.close();
  }
});
