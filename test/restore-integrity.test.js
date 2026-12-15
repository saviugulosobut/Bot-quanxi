"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
const { queueRestore, applyRestore } = require("../src/database/recovery");

test("backup SQLite incompatível é recusado antes de substituir banco atual", async () => {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "quanxi-invalid-restore-"),
  );
  const live = path.join(root, "quanxi.sqlite"),
    folder = path.join(root, "backups"),
    source = path.join(folder, "quanxi-2026-12-15.sqlite");
  try {
    const current = new Store(live);
    current.user("1@c.us");
    current.run("UPDATE users SET wallet=77 WHERE id=?", "1@c.us");
    current.close();
    fs.mkdirSync(folder, { recursive: true });
    const invalid = new DatabaseSync(source);
    invalid.exec(
      "CREATE TABLE users (id TEXT PRIMARY KEY); INSERT INTO users VALUES ('1@c.us');",
    );
    invalid.close();
    queueRestore(root, source);
    await assert.rejects(applyRestore(root, live), /incompatível|coluna/i);
    const reopened = new Store(live);
    assert.equal(reopened.user("1@c.us").wallet, 77);
    reopened.close();
    assert.ok(fs.existsSync(path.join(root, "restore-pending")));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("backup com proteção de casamento adulterada é recusado sem tocar no banco atual", async () => {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "quanxi-trigger-restore-"),
  );
  const live = path.join(root, "quanxi.sqlite"),
    folder = path.join(root, "backups"),
    source = path.join(folder, "quanxi-2026-12-15.sqlite");
  try {
    const current = new Store(live);
    current.setSetting("global", "prefix", "?");
    current.close();
    fs.mkdirSync(folder, { recursive: true });
    const invalid = new Store(source);
    invalid.db.exec(
      "DROP TRIGGER protected_relationship_insert; CREATE TRIGGER protected_relationship_insert BEFORE INSERT ON relationships BEGIN SELECT 1; END;",
    );
    invalid.close();
    queueRestore(root, source);
    await assert.rejects(applyRestore(root, live), /proteção de identidade/);
    const reopened = new Store(live);
    assert.equal(reopened.setting("global", "prefix"), "?");
    assert.equal(reopened.get("SELECT COUNT(*) AS n FROM relationships").n, 0);
    reopened.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("backup antigo compatível é migrado e os dados temporários de validação não persistem", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-old-restore-"));
  const live = path.join(root, "quanxi.sqlite"),
    folder = path.join(root, "backups"),
    source = path.join(folder, "quanxi-2025-01-01.sqlite");
  try {
    const current = new Store(live);
    current.close();
    fs.mkdirSync(folder, { recursive: true });
    const legacy = new DatabaseSync(source);
    legacy.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, wallet INTEGER NOT NULL DEFAULT 0, bank INTEGER NOT NULL DEFAULT 0, vip INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE rpg_players (user_id TEXT PRIMARY KEY, class TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 1, xp INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, weapon TEXT NOT NULL DEFAULT 'lâmina comum');
      CREATE TABLE rpg_traits (user_id TEXT PRIMARY KEY, origin TEXT NOT NULL);
      INSERT INTO users VALUES ('3@c.us', 120, 40, 0, 0);
      INSERT INTO rpg_players(user_id,class) VALUES ('3@c.us','cacador');
      INSERT INTO rpg_traits VALUES ('3@c.us','guardiao');`);
    legacy.close();
    queueRestore(root, source);
    assert.equal(await applyRestore(root, live), true);
    const restored = new Store(live);
    assert.equal(restored.user("3@c.us").wallet, 120);
    assert.equal(
      restored.get("SELECT origin FROM rpg_traits WHERE user_id=?", "3@c.us")
        .origin,
      "guardiao",
    );
    for (const table of [
      "protected_ids",
      "proposals",
      "relationships",
      "social_requests",
      "social_links",
    ])
      assert.equal(
        restored.get(`SELECT COUNT(*) AS n FROM ${table}`).n,
        0,
        table,
      );
    restored.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("validação detecta ausência funcional das oito proteções de identidade", () => {
  const { validateRestore } = require("../src/database/validate-restore");
  const triggers = [
    ["protected_proposal_insert", "INSERT", "proposals"],
    ["protected_proposal_update", "UPDATE", "proposals"],
    ["protected_relationship_insert", "INSERT", "relationships"],
    ["protected_relationship_update", "UPDATE", "relationships"],
    ["protected_social_requests_insert", "INSERT", "social_requests"],
    ["protected_social_requests_update", "UPDATE", "social_requests"],
    ["protected_social_links_insert", "INSERT", "social_links"],
    ["protected_social_links_update", "UPDATE", "social_links"],
  ];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-protections-"));
  try {
    for (const [name, event, table] of triggers) {
      const file = path.join(root, `${name}.sqlite`);
      const store = new Store(file);
      store.db.exec(
        `DROP TRIGGER ${name}; CREATE TRIGGER ${name} BEFORE ${event} ON ${table} BEGIN SELECT 1; END;`,
      );
      store.close();
      assert.throws(
        () => validateRestore(file),
        /proteção de identidade/,
        name,
      );
      const reopened = new Store(file);
      for (const checked of [
        "protected_ids",
        "proposals",
        "relationships",
        "social_requests",
        "social_links",
      ])
        assert.equal(
          reopened.get(`SELECT COUNT(*) AS n FROM ${checked}`).n,
          0,
          `${name}: ${checked}`,
        );
      reopened.close();
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("backup com gatilho adulterado de extrato, conquista ou temporada é recusado", () => {
  const { validateRestore } = require("../src/database/validate-restore");
  const triggers = [
    ["currency_history_update", "UPDATE", "users"],
    ["command_milestone_insert", "INSERT", "command_history"],
    ["season_points_insert", "INSERT", "game_scores"],
    ["season_points_update", "UPDATE", "game_scores"],
  ];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-stats-restore-"));
  try {
    for (const [name, event, table] of triggers) {
      const file = path.join(root, `${name}.sqlite`);
      const store = new Store(file);
      store.user("original@c.us");
      store.run("UPDATE users SET wallet=77 WHERE id=?", "original@c.us");
      store.db.exec(
        `DROP TRIGGER ${name}; CREATE TRIGGER ${name} AFTER ${event} ON ${table} BEGIN SELECT 1; END;`,
      );
      store.close();
      assert.throws(() => validateRestore(file), /histórico e pontuação/, name);
      const reopened = new Store(file);
      assert.equal(reopened.user("original@c.us").wallet, 77, name);
      assert.equal(reopened.get("SELECT COUNT(*) AS n FROM users").n, 1, name);
      assert.equal(
        reopened.get("SELECT COUNT(*) AS n FROM command_history").n,
        0,
        name,
      );
      assert.equal(
        reopened.get("SELECT COUNT(*) AS n FROM game_scores").n,
        0,
        name,
      );
      reopened.close();
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("restauração não substitui banco atual quando pontuação do backup está adulterada", async () => {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "quanxi-stats-live-restore-"),
  );
  const live = path.join(root, "quanxi.sqlite"),
    folder = path.join(root, "backups"),
    source = path.join(folder, "quanxi-2026-12-15.sqlite");
  try {
    const current = new Store(live);
    current.user("1@c.us");
    current.run("UPDATE users SET wallet=77 WHERE id=?", "1@c.us");
    current.close();
    fs.mkdirSync(folder, { recursive: true });
    const bad = new Store(source);
    bad.db.exec(
      "DROP TRIGGER season_points_update; CREATE TRIGGER season_points_update AFTER UPDATE ON game_scores BEGIN SELECT 1; END;",
    );
    bad.close();
    queueRestore(root, source);
    await assert.rejects(applyRestore(root, live), /histórico e pontuação/);
    const reopened = new Store(live);
    assert.equal(reopened.user("1@c.us").wallet, 77);
    reopened.close();
    assert.ok(fs.existsSync(path.join(root, "restore-pending")));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
