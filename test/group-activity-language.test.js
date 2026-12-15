"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("group activity and birthdays follow language while hiding protected or absent identities", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    store.setSetting("en@g.us", "birthday:8@c.us", "15/06");
    store.setSetting("en@g.us", "birthday:3@c.us", "15/06");
    store.setSetting("pt@g.us", "birthday:1@c.us", "01/01");
    const participants = ["1@c.us", "2@c.us", "8@c.us"].map((id) => ({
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
      (await send("en@g.us", "1@c.us", "!contador"))[0],
      /3 participants/,
    );
    assert.match(
      (await send("pt@g.us", "1@c.us", "!contador"))[0],
      /3 participantes/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!aniversario 31/04"))[0],
      /Invalid date/,
    );
    assert.match(
      (await send("en@g.us", "1@c.us", "!aniversario 15/06"))[0],
      /Birthday registered.*once per year/s,
    );
    const birthdays = await send("en@g.us", "1@c.us", "!aniversario");
    assert.match(birthdays[0], /Upcoming birthdays/);
    assert.doesNotMatch(birthdays[0], /@8|@3/);
    assert.deepEqual(birthdays[2].mentions, ["1@c.us"]);
    assert.match(
      (await send("en@g.us", "1@c.us", "!atividade"))[0],
      /You used .* last 7 days/,
    );
    store.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      "8@c.us",
      "en@g.us",
      "daily",
      Date.now(),
    );
    store.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      "3@c.us",
      "en@g.us",
      "daily",
      Date.now(),
    );
    const rank = await send("en@g.us", "1@c.us", "!rankgrupo");
    assert.match(rank[0], /not online presence/);
    assert.doesNotMatch(rank[0], /@8|@3/);
    assert.deepEqual(rank[2].mentions, ["1@c.us"]);
    assert.match(
      (await send("en@g.us", "1@c.us", "!aniversario off"))[0],
      /Birthday removed/,
    );
    assert.equal(store.setting("pt@g.us", "birthday:1@c.us"), "01/01");
    assert.match(
      (await send("pt@g.us", "1@c.us", "!aniversario off"))[0],
      /Data removida/,
    );
  } finally {
    store.close();
  }
});
