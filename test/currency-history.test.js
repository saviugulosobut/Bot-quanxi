"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
const { createRouter } = require("../src/core/router");
const { buildRegistry } = require("../src/core/build-registry");

test("extrato registra deltas reais, mantém no máximo cem por pessoa e respeita rollback", () => {
  const s = new Store(":memory:");
  try {
    s.user("a");
    s.user("b");
    s.run("UPDATE users SET wallet=500 WHERE id='a'");
    s.run("DELETE FROM currency_history");
    s.transfer("a", "a", 100, "wallet", "bank");
    const rows = s.all(
      "SELECT wallet_delta,bank_delta,wallet_after,bank_after FROM currency_history WHERE user_id='a' ORDER BY id",
    );
    assert.deepEqual(
      rows.map((r) => [
        r.wallet_delta,
        r.bank_delta,
        r.wallet_after,
        r.bank_after,
      ]),
      [
        [-100, 0, 400, 0],
        [0, 100, 400, 100],
      ],
    );
    s.transfer("a", "b", 50);
    assert.equal(
      s.get("SELECT wallet_delta FROM currency_history WHERE user_id='b'")
        .wallet_delta,
      50,
    );
    const before = s.get("SELECT COUNT(*) AS n FROM currency_history").n;
    assert.throws(
      () =>
        s.tx(() => {
          s.run("UPDATE users SET wallet=wallet+1 WHERE id='a'");
          throw Error("synthetic");
        }),
      /synthetic/,
    );
    assert.equal(s.get("SELECT COUNT(*) AS n FROM currency_history").n, before);
    assert.equal(s.user("a").wallet, 350);
    for (let i = 0; i < 105; i++)
      s.run("UPDATE users SET wallet=wallet+1 WHERE id='a'");
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM currency_history WHERE user_id='a'").n,
      100,
    );
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM currency_history WHERE user_id='b'").n,
      1,
    );
    assert.equal(
      s.get(
        "SELECT wallet_after FROM currency_history WHERE user_id='a' ORDER BY id DESC LIMIT 1",
      ).wallet_after,
      455,
    );
  } finally {
    s.close();
  }
});

test("extrato é privado, limitado ao autor e limpeza não muda saldos ou outros registros", async () => {
  const s = new Store(":memory:"),
    registry = buildRegistry();
  s.setSetting("global", "antispam", "off");
  for (const id of ["1@c.us", "2@c.us"]) {
    s.user(id);
    s.run("UPDATE users SET wallet=100 WHERE id=?", id);
  }
  const route = createRouter({
    store: s,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, group, body) => {
    let response;
    await route({
      from: group ? "g@g.us" : actor,
      author: group ? actor : undefined,
      body,
      getChat: async () => ({ isGroup: group, participants: [] }),
      reply: async (text) => {
        response = text;
      },
    });
    return response;
  };
  try {
    assert.match(await send("1@c.us", true, "!extrato"), /conversa privada/);
    assert.match(
      await send("1@c.us", true, "!limparextrato"),
      /conversa privada/,
    );
    const own = await send("1@c.us", false, "!extrato");
    assert.match(own, /carteira \+100/);
    assert.match(own, /desde a ativação/);
    assert.match(own, /origem não é registrada/);
    assert.doesNotMatch(own, /2@c\.us/);
    assert.match(
      await send("1@c.us", false, "!limparextrato extra"),
      /sem argumentos/,
    );
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM currency_history WHERE user_id='1@c.us'")
        .n,
      1,
    );
    assert.match(await send("1@c.us", false, "!limparextrato"), /1 registro/);
    assert.equal(s.user("1@c.us").wallet, 100);
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM currency_history WHERE user_id='1@c.us'")
        .n,
      0,
    );
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM currency_history WHERE user_id='2@c.us'")
        .n,
      1,
    );
    assert.match(
      await send("1@c.us", false, "!extrato"),
      /Não há movimentações/,
    );
  } finally {
    s.close();
  }
});

test("migração não inventa histórico e limpeza não altera backup", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-ledger-")),
    file = path.join(dir, "old.sqlite"),
    backup = path.join(dir, "backup.sqlite");
  try {
    const old = new DatabaseSync(file);
    old.exec(
      "CREATE TABLE users(id TEXT PRIMARY KEY,wallet INTEGER NOT NULL DEFAULT 0,bank INTEGER NOT NULL DEFAULT 0,vip INTEGER NOT NULL DEFAULT 0,banned INTEGER NOT NULL DEFAULT 0); INSERT INTO users VALUES('a',100,20,0,0)",
    );
    old.close();
    const s = new Store(file);
    try {
      assert.equal(s.get("SELECT COUNT(*) AS n FROM currency_history").n, 0);
      s.run("UPDATE users SET wallet=wallet+5 WHERE id='a'");
      await s.backup(backup);
      const hash = () =>
        crypto
          .createHash("sha256")
          .update(fs.readFileSync(backup))
          .digest("hex");
      const before = hash();
      s.run("DELETE FROM currency_history WHERE user_id='a'");
      assert.equal(hash(), before);
      const copy = new DatabaseSync(backup, { readOnly: true });
      try {
        assert.equal(
          copy.prepare("SELECT COUNT(*) AS n FROM currency_history").get().n,
          1,
        );
      } finally {
        copy.close();
      }
      assert.equal(s.user("a").wallet, 105);
    } finally {
      s.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
