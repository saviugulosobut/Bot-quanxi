"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
const reports = require("../src/systems/reports");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("relatos anteriores são preservados e IDs não são reutilizados após exclusão e reinício", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-reports-")),
    file = path.join(dir, "old.sqlite");
  try {
    const legacy = new DatabaseSync(file);
    legacy.exec(
      "CREATE TABLE reports(id INTEGER PRIMARY KEY,user_id TEXT NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL); INSERT INTO reports VALUES(100,'old','relato antigo',1)",
    );
    legacy.close();
    let store = new Store(file);
    assert.equal(reports.create(store, "a", "primeiro"), 101);
    assert.equal(reports.removeOwn(store, "a", "101"), true);
    assert.equal(reports.create(store, "a", "segundo"), 102);
    assert.equal(
      store.get("SELECT body FROM reports WHERE id=100").body,
      "relato antigo",
    );
    store.close();
    store = new Store(file);
    assert.equal(reports.removeOwn(store, "a", "102"), true);
    assert.equal(reports.create(store, "a", "terceiro"), 103);
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='reports_user_id'",
      ),
    );
    store.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("consulta e exclusão são privadas e limitadas a relatos do próprio autor", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry();
  store.setSetting("global", "antispam", "off");
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, group, body) => {
    const replies = [];
    await route({
      from: group ? "g@g.us" : actor,
      author: group ? actor : undefined,
      body,
      getChat: async () => ({ isGroup: group, participants: [] }),
      reply: async (text) => replies.push(text),
    });
    return replies[0];
  };
  try {
    assert.match(
      await send("1@c.us", false, "!reportar primeiro"),
      /Relato #1/,
    );
    assert.match(await send("2@c.us", false, "!reportar segundo"), /Relato #2/);
    assert.match(
      await send("1@c.us", true, "!meusrelatos"),
      /conversa privada/,
    );
    assert.match(
      await send("1@c.us", true, "!apagarrelato 1"),
      /conversa privada/,
    );
    const own = await send("1@c.us", false, "!meusrelatos");
    assert.match(own, /primeiro/);
    assert.doesNotMatch(own, /segundo/);
    assert.match(
      await send("2@c.us", false, "!apagarrelato 1"),
      /Nenhum relato seu/,
    );
    assert.match(
      await send("8@c.us", false, "!apagarrelato 2"),
      /Nenhum relato seu/,
    );
    assert.match(
      await send("1@c.us", false, "!apagarrelato 1;DELETE"),
      /número de relato válido/,
    );
    assert.match(
      await send("1@c.us", false, "!apagarrelato 1"),
      /Backups anteriores e a mensagem original no WhatsApp não foram alterados/,
    );
    assert.match(
      await send("1@c.us", false, "!meusrelatos"),
      /Nenhum relato seu/,
    );
    const admin = await send("8@c.us", false, "!relatos");
    assert.match(admin, /segundo/);
    assert.doesNotMatch(admin, /primeiro/);
  } finally {
    store.close();
  }
});

test("excluir relato do banco atual não altera backup existente", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-reports-backup-"));
  const backup = path.join(dir, "snapshot.sqlite"),
    store = new Store(path.join(dir, "current.sqlite"));
  try {
    const id = reports.create(store, "a", "mensagem preservada na cópia");
    await store.backup(backup);
    const hash = () =>
      crypto.createHash("sha256").update(fs.readFileSync(backup)).digest("hex");
    const before = hash();
    assert.equal(reports.removeOwn(store, "a", String(id)), true);
    assert.equal(hash(), before);
    const saved = new DatabaseSync(backup, { readOnly: true });
    try {
      assert.equal(
        saved.prepare("SELECT body FROM reports WHERE id=?").get(id).body,
        "mensagem preservada na cópia",
      );
    } finally {
      saved.close();
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("falha ao gravar relato reverte a sequência e preserva registros anteriores", () => {
  const store = new Store(":memory:");
  try {
    assert.equal(reports.create(store, "a", "primeiro"), 1);
    store.db.exec(
      "CREATE TRIGGER fail_report BEFORE INSERT ON reports BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => reports.create(store, "a", "segundo"), /synthetic/);
    assert.equal(
      store.get("SELECT last_id FROM report_sequence WHERE singleton=1")
        .last_id,
      1,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM reports").n, 1);
    store.db.exec("DROP TRIGGER fail_report");
    assert.equal(reports.create(store, "a", "segundo"), 2);
  } finally {
    store.close();
  }
});
