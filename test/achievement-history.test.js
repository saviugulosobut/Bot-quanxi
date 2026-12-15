"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Store } = require("../src/database/store");
const achievements = require("../src/systems/achievements");
const { cleanHistory } = require("../src/systems/history-cleanup");

test("migração preserva progresso existente e limpeza de histórico não apaga a conquista", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-milestone-")),
    file = path.join(dir, "old.sqlite");
  try {
    const legacy = new DatabaseSync(file);
    legacy.exec(
      "CREATE TABLE command_history(user_id TEXT NOT NULL,chat_id TEXT NOT NULL,command TEXT NOT NULL,at INTEGER NOT NULL); CREATE TABLE achievements(user_id TEXT NOT NULL,achievement TEXT NOT NULL,unlocked INTEGER NOT NULL,PRIMARY KEY(user_id,achievement)); INSERT INTO achievements VALUES('claimed','primeiro_passo',1)",
    );
    const insert = legacy.prepare(
      "INSERT INTO command_history VALUES(?,?,?,?)",
    );
    for (let i = 0; i < 4; i++) insert.run("a", "g", "ping", 0);
    legacy.close();
    let s = new Store(file);
    assert.equal(
      s.get("SELECT total FROM command_milestones WHERE user_id='a'").total,
      4,
    );
    assert.equal(
      s.get("SELECT total FROM command_milestones WHERE user_id='claimed'")
        .total,
      5,
    );
    assert.equal(
      achievements.status(s, "a").find((x) => x.key === "primeiro_passo")
        .eligible,
      false,
    );
    s.run("INSERT INTO command_history VALUES('a','g','ping',1)");
    assert.equal(
      achievements.status(s, "a").find((x) => x.key === "primeiro_passo")
        .eligible,
      true,
    );
    assert.deepEqual(await cleanHistory(s, "comandos", 10), {
      removed: 5,
      stopped: false,
    });
    assert.equal(s.get("SELECT COUNT(*) AS n FROM command_history").n, 0);
    assert.equal(
      achievements.status(s, "a").find((x) => x.key === "primeiro_passo")
        .eligible,
      true,
    );
    assert.equal(achievements.claim(s, "a", "primeiro_passo").reward, 25);
    s.close();
    s = new Store(file);
    assert.equal(
      s.get("SELECT total FROM command_milestones WHERE user_id='a'").total,
      5,
    );
    assert.equal(
      achievements.status(s, "claimed").find((x) => x.key === "primeiro_passo")
        .claimed,
      true,
    );
    assert.throws(
      () => achievements.claim(s, "a", "primeiro_passo"),
      /já foi resgatada/,
    );
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("contagem é limitada a cinco e reverte junto com inserção falha", () => {
  const s = new Store(":memory:");
  try {
    for (let i = 0; i < 8; i++)
      s.run("INSERT INTO command_history VALUES('a','g','ping',0)");
    assert.equal(
      s.get("SELECT total FROM command_milestones WHERE user_id='a'").total,
      5,
    );
    assert.throws(
      () =>
        s.tx(() => {
          s.run("INSERT INTO command_history VALUES('b','g','ping',0)");
          throw Error("synthetic");
        }),
      /synthetic/,
    );
    assert.equal(
      s.get("SELECT total FROM command_milestones WHERE user_id='b'"),
      undefined,
    );
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM command_history WHERE user_id='b'").n,
      0,
    );
  } finally {
    s.close();
  }
});
