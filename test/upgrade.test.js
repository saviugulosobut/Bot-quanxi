"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
test("abertura de banco anterior preserva saldos, vínculos, configurações e adiciona tabelas", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-upgrade-")),
    file = path.join(dir, "old.sqlite");
  try {
    const db = new DatabaseSync(file);
    db.exec(`
   CREATE TABLE users (id TEXT PRIMARY KEY,wallet INTEGER NOT NULL DEFAULT 0,bank INTEGER NOT NULL DEFAULT 0,vip INTEGER NOT NULL DEFAULT 0,banned INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE settings (scope TEXT NOT NULL,key TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(scope,key));
   CREATE TABLE inventory (user_id TEXT NOT NULL,item TEXT NOT NULL,quantity INTEGER NOT NULL,PRIMARY KEY(user_id,item));
   CREATE TABLE rpg_players (user_id TEXT PRIMARY KEY,class TEXT NOT NULL,level INTEGER NOT NULL DEFAULT 1,xp INTEGER NOT NULL DEFAULT 0,wins INTEGER NOT NULL DEFAULT 0,weapon TEXT NOT NULL DEFAULT 'lâmina comum');
   CREATE TABLE relationships (group_id TEXT NOT NULL,a TEXT NOT NULL,b TEXT NOT NULL,since INTEGER NOT NULL,PRIMARY KEY(group_id,a,b));
   CREATE TABLE game_sessions (chat_id TEXT NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL,state TEXT NOT NULL,PRIMARY KEY(chat_id,user_id,kind));
   CREATE TABLE reminders (id INTEGER PRIMARY KEY, chat_id TEXT NOT NULL, user_id TEXT NOT NULL, body TEXT NOT NULL, due INTEGER NOT NULL);
   INSERT INTO users VALUES('123@c.us',20,35,1,0);
   INSERT INTO settings VALUES('global','prefix','?');
   INSERT INTO inventory VALUES('123@c.us','pocao',3);
   INSERT INTO rpg_players VALUES('123@c.us','cacador',2,30,4,'lâmina comum');
   INSERT INTO relationships VALUES('g@g.us','123@c.us','456@c.us',10);
   INSERT INTO game_sessions VALUES('g@g.us','123@c.us','quiz','{"answer":"marte","remaining":2}');
   INSERT INTO reminders VALUES(7,'g@g.us','123@c.us','lembrar',123456);
  `);
    db.close();
    const store = new Store(file);
    assert.equal(store.user("123@c.us").wallet, 20);
    assert.equal(store.user("123@c.us").bank, 35);
    assert.equal(store.setting("global", "prefix"), "?");
    assert.equal(
      store.get("SELECT quantity FROM inventory WHERE user_id=?", "123@c.us")
        .quantity,
      3,
    );
    assert.equal(store.partner("g@g.us", "123@c.us").b, "456@c.us");
    assert.equal(
      store.get("SELECT level FROM rpg_players WHERE user_id=?", "123@c.us")
        .level,
      2,
    );
    assert.ok(
      store.get("SELECT name FROM sqlite_master WHERE name='market_listings'"),
    );
    assert.ok(store.get("SELECT name FROM sqlite_master WHERE name='guilds'"));
    assert.equal(store.get("SELECT body FROM reminders WHERE id=7").body, "lembrar");
    assert.equal(store.get("SELECT COUNT(*) AS n FROM reminder_holds").n, 0);
    assert.match(
      require("../src/systems/games").answer(
        store,
        "g@g.us",
        "123@c.us",
        "quiz",
        "marte",
      ),
      /Acertou/,
    );
    store.close();
    const second = new Store(file);
    assert.equal(second.user("123@c.us").wallet, 20);
    assert.equal(
      second.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        "g@g.us",
        "123@c.us",
      ).points,
      1,
    );
    second.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
