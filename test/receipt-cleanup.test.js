"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter } = require("../src/core/router");
const DAY = 86400000,
  now = 1_000_000_000;
const tick = () => new Promise((resolve) => setImmediate(resolve));

function fixture() {
  const store = new Store(":memory:"),
    registry = new Registry(),
    errors = [];
  store.setSetting("global", "antispam", "off");
  registry.add({
    name: "noop",
    category: "Teste",
    description: "teste",
    run: async () => {},
  });
  store.tx(() => {
    for (let i = 0; i < 1201; i++)
      store.run(
        "INSERT INTO message_receipts VALUES(?,?)",
        `old-${i}`,
        now - 8 * DAY,
      );
    store.run(
      "INSERT INTO message_receipts VALUES('boundary',?)",
      now - 7 * DAY,
    );
  });
  let active = true;
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    now: () => now,
    isActive: () => active,
    logger: {
      info() {},
      error(e) {
        errors.push(e);
      },
    },
  });
  const message = (i) => ({
    id: { _serialized: `new-${i}` },
    from: "1@c.us",
    body: "!noop",
    getChat: async () => ({ isGroup: false }),
    reply: async () => {},
  });
  return {
    store,
    route,
    message,
    errors,
    stop: () => {
      active = false;
    },
  };
}

test("limpeza de recibos usa lotes e preserva IDs dentro do prazo", async () => {
  const f = fixture();
  try {
    await Promise.all(
      Array.from({ length: 1000 }, (_, i) => f.route(f.message(i))),
    );
    assert.equal(
      f.store.get(
        "SELECT COUNT(*) AS n FROM message_receipts WHERE id LIKE 'old-%'",
      ).n,
      1201,
    );
    await tick();
    assert.equal(
      f.store.get(
        "SELECT COUNT(*) AS n FROM message_receipts WHERE id LIKE 'old-%'",
      ).n,
      701,
    );
    await tick();
    await tick();
    assert.equal(
      f.store.get(
        "SELECT COUNT(*) AS n FROM message_receipts WHERE id LIKE 'old-%'",
      ).n,
      0,
    );
    assert.ok(
      f.store.get("SELECT id FROM message_receipts WHERE id='boundary'"),
    );
    assert.equal(
      f.store.get(
        "SELECT COUNT(*) AS n FROM message_receipts WHERE id LIKE 'new-%'",
      ).n,
      1000,
    );
    assert.deepEqual(f.errors, []);
  } finally {
    f.stop();
    await tick();
    f.store.close();
  }
});

test("parada interrompe limpeza pendente antes de acessar banco fechado", async () => {
  const f = fixture();
  await Promise.all(
    Array.from({ length: 1000 }, (_, i) => f.route(f.message(i))),
  );
  await tick();
  assert.equal(
    f.store.get(
      "SELECT COUNT(*) AS n FROM message_receipts WHERE id LIKE 'old-%'",
    ).n,
    701,
  );
  f.stop();
  f.store.close();
  await tick();
  assert.deepEqual(f.errors, []);
});
