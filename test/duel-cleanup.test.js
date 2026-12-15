"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");

test("duelos vencidos são limpos em lotes na abertura e falha reverte a limpeza", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    now = Date.now();
  const ctx = {
    store,
    chatId: "target@g.us",
    actor: "a",
    prefix: "!",
    target: async () => "b",
    chat: { participants: [{ id: { _serialized: "b" } }] },
    message: { mentionedIds: ["b"], reply: async () => {} },
  };
  try {
    store.tx(() => {
      for (let i = 0; i < 250; i++)
        store.run(
          "INSERT INTO group_duels VALUES(?,?,?)",
          `${i}@g.us`,
          "{}",
          i + 1,
        );
      store.run(
        "INSERT INTO group_duels VALUES(?,?,?)",
        ctx.chatId,
        "{}",
        now - 1,
      );
      store.run(
        "INSERT INTO group_duels VALUES(?,?,?)",
        "valid@g.us",
        "{}",
        now + 600000,
      );
    });
    store.db.exec(
      "CREATE TRIGGER fail_duel BEFORE INSERT ON group_duels BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    await assert.rejects(reg.get("duelo").run(ctx), /synthetic/);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM group_duels WHERE expires<=?", now)
        .n,
      251,
    );
    store.db.exec("DROP TRIGGER fail_duel");
    await reg.get("duelo").run(ctx);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM group_duels WHERE expires<=?", now)
        .n,
      150,
    );
    assert.ok(
      store.get(
        "SELECT 1 FROM group_duels WHERE chat_id='valid@g.us' AND expires>?",
        now,
      ),
    );
    assert.ok(
      store.get(
        "SELECT 1 FROM group_duels WHERE chat_id=? AND expires>?",
        ctx.chatId,
        now,
      ),
    );
    const plan = store
      .all(
        "EXPLAIN QUERY PLAN SELECT rowid FROM group_duels WHERE expires<=? ORDER BY expires LIMIT 100",
        now,
      )
      .map((row) => row.detail)
      .join(" ");
    assert.match(plan, /group_duels_expires/);
  } finally {
    store.close();
  }
});

test("índice de expiração é criado em banco antigo sem remover partidas", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-duel-index-")),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    store.run(
      "INSERT INTO group_duels VALUES(?,?,?)",
      "g@g.us",
      '{"accepted":true}',
      1234,
    );
    store.run("DROP INDEX group_duels_expires");
    store.close();
    store = new Store(file);
    assert.equal(
      store.get("SELECT state FROM group_duels WHERE chat_id='g@g.us'").state,
      '{"accepted":true}',
    );
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='group_duels_expires'",
      ),
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
