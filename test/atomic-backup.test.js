"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
const { atomicBackup } = require("../src/database/atomic-backup");

test("falha de cópia não substitui backup anterior e remove arquivo temporário", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-backup-fail-"));
  try {
    const destination = path.join(dir, "backup.sqlite");
    fs.writeFileSync(destination, "cópia anterior");
    await assert.rejects(
      atomicBackup({}, destination, async (_db, temp) => {
        fs.writeFileSync(temp, "parcial");
        throw Error("disco falhou");
      }),
      /disco falhou/,
    );
    assert.equal(fs.readFileSync(destination, "utf8"), "cópia anterior");
    assert.deepEqual(fs.readdirSync(dir), ["backup.sqlite"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("backup real publica SQLite consistente e privado por renomeação", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-backup-ok-"));
  try {
    const store = new Store(":memory:");
    store.user("1@c.us");
    store.run("UPDATE users SET wallet=123 WHERE id=?", "1@c.us");
    const destination = path.join(dir, "backup.sqlite");
    fs.writeFileSync(destination, "versão anterior");
    await store.backup(destination);
    const copy = new DatabaseSync(destination, { readOnly: true });
    assert.equal(
      copy.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.equal(
      copy.prepare("SELECT wallet FROM users WHERE id=?").get("1@c.us").wallet,
      123,
    );
    copy.close();
    store.close();
    assert.equal(fs.statSync(destination).mode & 0o777, 0o600);
    assert.deepEqual(fs.readdirSync(dir), ["backup.sqlite"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("encerramento cancela cópia em andamento antes de fechar conexão e preserva backup anterior", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-backup-stop-"));
  try {
    const store = new Store(":memory:");
    store.db.exec(
      "CREATE TABLE large_fixture(data BLOB); INSERT INTO large_fixture VALUES(randomblob(4000000));",
    );
    const destination = path.join(dir, "backup.sqlite");
    fs.writeFileSync(destination, "cópia anterior");
    const pending = store.backup(destination, { rate: 1 });
    const rejected = assert.rejects(pending, /cancelado|encerramento/i);
    await store.stopBackups();
    await rejected;
    assert.equal(fs.readFileSync(destination, "utf8"), "cópia anterior");
    assert.deepEqual(fs.readdirSync(dir), ["backup.sqlite"]);
    await assert.rejects(
      store.backup(path.join(dir, "outra.sqlite")),
      /encerramento/i,
    );
    store.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
