"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
function oldDatabase(file, withArmorTable) {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE rpg_players(user_id TEXT PRIMARY KEY,class TEXT NOT NULL,level INTEGER NOT NULL DEFAULT 1,xp INTEGER NOT NULL DEFAULT 0,wins INTEGER NOT NULL DEFAULT 0,weapon TEXT NOT NULL DEFAULT 'lâmina comum');
    CREATE TABLE rpg_traits(user_id TEXT PRIMARY KEY,origin TEXT NOT NULL,armor TEXT NOT NULL DEFAULT 'nenhuma');
    CREATE TABLE inventory(user_id TEXT NOT NULL,item TEXT NOT NULL,quantity INTEGER NOT NULL,PRIMARY KEY(user_id,item));
    INSERT INTO rpg_players(user_id,class) VALUES('a','cacador'),('b','cacador'),('c','cacador');
    INSERT INTO rpg_traits VALUES('a','guardiao','armadura'),('b','humano','armadura'),('c','humano','nenhuma');
    INSERT INTO inventory VALUES('a','armadura',1),('b','armadura',0),('c','armadura',1);
  `);
  if (withArmorTable)
    db.exec(
      "CREATE TABLE rpg_armor(user_id TEXT PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE,armor TEXT NOT NULL); INSERT INTO rpg_armor VALUES('c','armadura');",
    );
  db.close();
}

test("atualização direta migra armadura antiga somente quando ela existe no inventário", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-armor-")),
    file = path.join(dir, "db.sqlite");
  try {
    oldDatabase(file, false);
    let s = new Store(file);
    assert.equal(
      s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "a").armor,
      "armadura",
    );
    assert.equal(
      s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "b"),
      undefined,
    );
    assert.equal(
      s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "c"),
      undefined,
    );
    assert.equal(
      s.get("SELECT origin FROM rpg_traits WHERE user_id=?", "a").origin,
      "guardiao",
    );
    assert.equal(
      s.get("SELECT armor FROM rpg_traits WHERE user_id=?", "a").armor,
      "nenhuma",
    );
    s.run("DELETE FROM rpg_armor WHERE user_id=?", "a");
    s.close();
    s = new Store(file);
    assert.equal(
      s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "a"),
      undefined,
    );
    assert.equal(
      s.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item=?",
        "a",
        "armadura",
      ).quantity,
      1,
    );
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("atualização intermediária respeita equipamento atual sem reativar valor legado ambíguo", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-armor-")),
    file = path.join(dir, "db.sqlite");
  try {
    oldDatabase(file, true);
    const s = new Store(file);
    assert.equal(
      s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "a"),
      undefined,
    );
    assert.equal(
      s.get("SELECT armor FROM rpg_armor WHERE user_id=?", "c").armor,
      "armadura",
    );
    assert.equal(
      s.get("SELECT armor FROM rpg_traits WHERE user_id=?", "a").armor,
      "armadura",
    );
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("falha na atualização reverte novas tabelas e mantém dados anteriores", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-schema-")),
    file = path.join(dir, "db.sqlite");
  try {
    const db = new DatabaseSync(file);
    db.exec(
      "CREATE TABLE market_listings(id INTEGER PRIMARY KEY); INSERT INTO market_listings VALUES(77);",
    );
    db.close();
    assert.throws(() => new Store(file));
    const after = new DatabaseSync(file);
    assert.equal(after.prepare("SELECT id FROM market_listings").get().id, 77);
    assert.equal(
      after
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='rpg_armor'",
        )
        .get(),
      undefined,
    );
    assert.equal(
      after
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='settings'",
        )
        .get(),
      undefined,
    );
    after.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
