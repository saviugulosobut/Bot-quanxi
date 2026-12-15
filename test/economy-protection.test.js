"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const { risk } = require("../src/systems/economy");

test("roubo fictício protege donos e bot inclusive na transação econômica", () => {
  const s = new Store(":memory:");
  s.setSetting("owners", "4@c.us", "on");
  s.protect("9@c.us");
  for (const id of ["1@c.us", "2@c.us", "4@c.us", "9@c.us"]) {
    s.user(id);
    s.run("UPDATE users SET wallet=500 WHERE id=?", id);
  }
  for (const target of ["1@c.us", "4@c.us", "9@c.us"])
    assert.throws(
      () => risk(s, "2@c.us", "roubar", target, () => 0, { ownerId: "1@c.us" }),
      /protegidos/,
    );
  assert.equal(s.user("2@c.us").wallet, 500);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM cooldowns").n, 0);
  assert.throws(
    () => risk(s, "2@c.us", "desconhecida", null, () => 0),
    /inválida/,
  );
  s.close();
});

test("roubo só aceita participantes verificáveis do grupo", async () => {
  const s = new Store(":memory:");
  s.setSetting("owners", "4@c.us", "on");
  s.protect("9@c.us");
  for (const id of [
    "1@c.us",
    "2@c.us",
    "3@c.us",
    "4@c.us",
    "5@c.us",
    "9@c.us",
  ]) {
    s.user(id);
    s.run("UPDATE users SET wallet=500 WHERE id=?", id);
  }
  let now = Date.now();
  const route = createRouter({
    client: {},
    store: s,
    registry: buildRegistry(),
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: () => (now += 3000),
    logger: { info() {}, error() {} },
  });
  const participants = ["1@c.us", "2@c.us", "3@c.us", "4@c.us", "9@c.us"].map(
    (id) => ({ id: { _serialized: id } }),
  );
  async function send(target, group = true) {
    let reply;
    await route({
      body: "!roubar @alvo",
      from: group ? "g@g.us" : "2@c.us",
      author: group ? "2@c.us" : undefined,
      mentionedIds: [target],
      getChat: async () => ({ isGroup: group, participants }),
      reply: async (value) => {
        reply = value;
      },
    });
    return reply;
  }
  assert.match(await send("3@c.us", false), /exige um grupo/);
  assert.match(await send("5@c.us"), /deste grupo/);
  for (const id of ["1@c.us", "4@c.us", "9@c.us"])
    assert.match(await send(id), /protegidos/);
  assert.match(await send("3@c.us"), /operação fictícia/);
  assert.equal(s.user("5@c.us").wallet, 500);
  assert.equal(s.user("1@c.us").wallet, 500);
  assert.equal(s.user("4@c.us").wallet, 500);
  assert.equal(s.user("9@c.us").wallet, 500);
  s.close();
});
