"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const social = require("../src/systems/social");
const DAY = 86400000;

test("pedidos antigos são limpos em lotes sem bloquear o destinatário do novo pedido", () => {
  const store = new Store(":memory:"),
    originalNow = Date.now,
    now = 2_000_000_000;
  Date.now = () => now;
  try {
    for (let i = 0; i < 250; i++)
      store.run(
        "INSERT INTO proposals VALUES(?,?,?,?)",
        "old@g.us",
        "sender",
        `old${i}`,
        now - 2 * DAY,
      );
    store.run(
      "INSERT INTO proposals VALUES(?,?,?,?)",
      "g@g.us",
      "previous",
      "target",
      now - 2 * DAY,
    );
    store.run(
      "INSERT INTO proposals VALUES(?,?,?,?)",
      "g@g.us",
      "valid",
      "other",
      now - DAY,
    );
    store.propose("g@g.us", "new", "target");
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM proposals WHERE group_id='old@g.us'")
        .n,
      150,
    );
    assert.equal(
      store.get(
        "SELECT sender FROM proposals WHERE group_id='g@g.us' AND recipient='target'",
      ).sender,
      "new",
    );
    assert.equal(
      store.get(
        "SELECT sender FROM proposals WHERE group_id='g@g.us' AND recipient='other'",
      ).sender,
      "valid",
    );
    assert.throws(
      () => store.propose("g@g.us", "other-sender", "other"),
      /pending/,
    );
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM proposals WHERE group_id='old@g.us'")
        .n,
      150,
    );
  } finally {
    Date.now = originalNow;
    store.close();
  }
});

test("convites sociais expirados são limpos em lotes e o índice é aditivo", () => {
  const store = new Store(":memory:"),
    now = 2_000_000_000;
  try {
    for (let i = 0; i < 250; i++)
      store.run(
        "INSERT INTO social_requests VALUES(?,?,?,?,?)",
        "old@g.us",
        "amizade",
        "sender",
        `old${i}`,
        now - 2 * DAY,
      );
    store.run(
      "INSERT INTO social_requests VALUES(?,?,?,?,?)",
      "g@g.us",
      "amizade",
      "previous",
      "target",
      now - DAY,
    );
    store.run(
      "INSERT INTO social_requests VALUES(?,?,?,?,?)",
      "g@g.us",
      "amizade",
      "valid",
      "other",
      now - DAY + 1,
    );
    social.request(store, "g@g.us", "new", "target", "amizade", now);
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM social_requests WHERE group_id='old@g.us'",
      ).n,
      150,
    );
    assert.equal(
      store.get(
        "SELECT sender FROM social_requests WHERE group_id='g@g.us' AND recipient='target'",
      ).sender,
      "new",
    );
    assert.equal(
      store.get(
        "SELECT sender FROM social_requests WHERE group_id='g@g.us' AND recipient='other'",
      ).sender,
      "valid",
    );
    assert.throws(
      () => social.request(store, "g@g.us", "another", "other", "amizade", now),
      /pendente/,
    );
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM social_requests WHERE group_id='old@g.us'",
      ).n,
      150,
    );
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='social_requests_created'",
      ),
    );
  } finally {
    store.close();
  }
});
