"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
const { validateRestore } = require("../src/database/validate-restore");
const { queueRestore, applyRestore } = require("../src/database/recovery");

const schemas = {
  mission_claims:
    "user_id TEXT NOT NULL,period TEXT NOT NULL,mission TEXT NOT NULL,claimed INTEGER NOT NULL",
  achievements:
    "user_id TEXT NOT NULL,achievement TEXT NOT NULL,unlocked INTEGER NOT NULL",
  game_milestones:
    "user_id TEXT NOT NULL,kind TEXT NOT NULL,first_completed INTEGER NOT NULL",
  inventory:
    "user_id TEXT NOT NULL,item TEXT NOT NULL,quantity INTEGER NOT NULL",
};

test("restauração rejeita tabelas com colunas corretas mas sem unicidade da chave", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-restore-keys-"));
  try {
    for (const [table, schema] of Object.entries(schemas)) {
      const file = path.join(dir, `${table}.sqlite`),
        db = new DatabaseSync(file);
      db.exec(`CREATE TABLE ${table} (${schema})`);
      db.close();
      assert.throws(() => validateRestore(file), /chave|unicidade/i, table);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("índice único equivalente é aceito e índice parcial ou chave anulável são recusados", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-restore-unique-"));
  try {
    for (const [name, suffix, valid] of [
      ["unique", ", UNIQUE(user_id,period,mission)", true],
      ["reordered", ", UNIQUE(mission,period,user_id)", true],
      ["nullable", ", UNIQUE(user_id,period,mission)", false],
    ]) {
      const file = path.join(dir, `${name}.sqlite`),
        db = new DatabaseSync(file);
      const schema =
        name === "nullable"
          ? schemas.mission_claims.replace(
              "user_id TEXT NOT NULL",
              "user_id TEXT",
            )
          : schemas.mission_claims;
      db.exec(`CREATE TABLE mission_claims (${schema}${suffix})`);
      db.close();
      if (valid) assert.doesNotThrow(() => validateRestore(file));
      else assert.throws(() => validateRestore(file), /chave|unicidade/i);
    }
    const file = path.join(dir, "partial.sqlite"),
      db = new DatabaseSync(file);
    db.exec(
      `CREATE TABLE mission_claims (${schemas.mission_claims}); CREATE UNIQUE INDEX partial_claims ON mission_claims(user_id,period,mission) WHERE mission='test';`,
    );
    db.close();
    assert.throws(() => validateRestore(file), /chave|unicidade/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("rejeição por chave ausente preserva banco atual e marcador de restauração", async () => {
  const dir = fs.mkdtempSync(
      path.join(os.tmpdir(), "quanxi-restore-keys-live-"),
    ),
    live = path.join(dir, "live.sqlite"),
    backups = path.join(dir, "backups"),
    source = path.join(backups, "quanxi-2026-12-15.sqlite");
  try {
    const current = new Store(live);
    current.user("a");
    current.run("UPDATE users SET wallet=77 WHERE id='a'");
    current.close();
    fs.mkdirSync(backups, { recursive: true });
    const bad = new DatabaseSync(source);
    bad.exec(
      `CREATE TABLE users(id TEXT PRIMARY KEY,wallet INTEGER NOT NULL DEFAULT 0,bank INTEGER NOT NULL DEFAULT 0,vip INTEGER NOT NULL DEFAULT 0,banned INTEGER NOT NULL DEFAULT 0); CREATE TABLE achievements (${schemas.achievements});`,
    );
    bad.close();
    queueRestore(dir, source);
    await assert.rejects(applyRestore(dir, live), /chave|unicidade/i);
    const reopened = new Store(live);
    assert.equal(reopened.user("a").wallet, 77);
    reopened.close();
    assert.ok(fs.existsSync(path.join(dir, "restore-pending")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("chave inteira deve preservar geração automática de identificador", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-restore-rowid-"));
  try {
    for (const [name, schema] of [
      [
        "descending",
        "id INTEGER PRIMARY KEY DESC, chat_id TEXT NOT NULL, user_id TEXT NOT NULL, body TEXT NOT NULL, due INTEGER NOT NULL",
      ],
      [
        "without-rowid",
        "id INTEGER PRIMARY KEY, chat_id TEXT NOT NULL, user_id TEXT NOT NULL, body TEXT NOT NULL, due INTEGER NOT NULL",
      ],
    ]) {
      const file = path.join(dir, `${name}.sqlite`),
        db = new DatabaseSync(file);
      db.exec(
        `CREATE TABLE reminders (${schema})${name === "without-rowid" ? " WITHOUT ROWID" : ""}`,
      );
      db.close();
      assert.throws(() => validateRestore(file), /chave|unicidade/i);
    }
    const file = path.join(dir, "explicit-key.sqlite"),
      db = new DatabaseSync(file);
    db.exec(
      "CREATE TABLE guild_raids (guild_id INTEGER PRIMARY KEY, state TEXT NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID",
    );
    db.close();
    assert.doesNotThrow(() => validateRestore(file));
    const noAuto = path.join(dir, "no-autoincrement.sqlite"),
      marketDb = new DatabaseSync(noAuto);
    marketDb.exec(
      "CREATE TABLE market_listings (id INTEGER PRIMARY KEY, group_id TEXT NOT NULL, seller TEXT NOT NULL, item TEXT NOT NULL, quantity INTEGER NOT NULL, kind TEXT NOT NULL, price INTEGER NOT NULL, highest_bidder TEXT, expires INTEGER NOT NULL, state TEXT NOT NULL)",
    );
    marketDb.close();
    assert.throws(() => validateRestore(noAuto), /chave|unicidade/i);
    const fakeAuto = path.join(dir, "comment-autoincrement.sqlite"),
      fakeDb = new DatabaseSync(fakeAuto);
    fakeDb.exec(
      "CREATE TABLE market_listings (id INTEGER PRIMARY KEY /* AUTOINCREMENT */, group_id TEXT NOT NULL, seller TEXT NOT NULL, item TEXT NOT NULL, quantity INTEGER NOT NULL, kind TEXT NOT NULL, price INTEGER NOT NULL, highest_bidder TEXT, expires INTEGER NOT NULL, state TEXT NOT NULL)",
    );
    fakeDb.close();
    assert.throws(() => validateRestore(fakeAuto), /chave|unicidade/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
