"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const stop = require("../src/systems/group-stop");

test("Stop uses each group's language in public and only for enrolled players in private", async () => {
  const store = new Store(":memory:");
  const ids = ["1@c.us", "2@c.us", "3@c.us"],
    participants = ids.map((id) => ({ id: { _serialized: id } }));
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    store.setSetting("en@g.us", "group:prefix", "?");
    const registry = buildRegistry();
    for (const group of ["en@g.us", "pt@g.us"]) {
      stop.open(store, group, ids[0]);
      stop.join(store, group, ids[1]);
      stop.start(store, group, ids[0], Date.now(), () => 0);
    }
    const enCode = stop.status(store, "en@g.us").code,
      ptCode = stop.status(store, "pt@g.us").code;
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: ids[0],
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, author, body) {
      const replies = [];
      await route({
        from,
        author,
        body,
        getChat: async () => ({
          isGroup: from.endsWith("@g.us"),
          participants,
        }),
        reply: async (text) => replies.push(text),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    assert.match(
      await send("en@g.us", ids[0], "?stopatual"),
      /letter A.*answers: 0\/2/,
    );
    assert.match(
      await send("pt@g.us", ids[0], "!stopatual"),
      /letra A.*respostas: 0\/2/,
    );
    assert.match(
      await send("en@g.us", ids[0], "?stoplista a"),
      /Fruit:.*Color:/s,
    );
    assert.match(
      await send(
        ids[0],
        undefined,
        `!responderstop ${enCode} | abelha | banana | azul`,
      ),
      /fruit is not in the accepted list/,
    );
    assert.match(
      await send(
        ids[2],
        undefined,
        `!responderstop ${enCode} | abelha | amora | azul`,
      ),
      /não participa/,
    );
    assert.match(
      await send(
        ids[0],
        undefined,
        `!responderstop ${enCode} | abelha | amora | azul`,
      ),
      /Answers recorded.*1 player/,
    );
    assert.match(
      await send(
        ids[1],
        undefined,
        `!responderstop ${enCode} | anta | amora | anil`,
      ),
      /Answers recorded.*0 player/,
    );
    assert.match(
      await send(
        ids[0],
        undefined,
        `!responderstop ${ptCode} | abelha | amora | azul`,
      ),
      /Respostas registradas/,
    );
    const enResult = await send("en@g.us", ids[1], "?finalizarstop");
    assert.match(enResult, /points.*animal \/ fruit \/ color/s);
    assert.doesNotMatch(enResult, /@1\b|1@c\.us/);
    assert.equal(stop.status(store, "pt@g.us").received, 1);
    assert.match(
      await send("en@g.us", ids[0], "?cancelarstop"),
      /result removed.*Points remain/,
    );
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id='en@g.us'",
      ).n,
      10,
    );
  } finally {
    store.close();
  }
});
