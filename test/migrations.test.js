"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { runMigrations, checkIntegrity, STEPS } = require("../src/database/migrations");

const has = (store, table) =>
  !!store.get("SELECT name FROM sqlite_master WHERE type='table' AND name=?", table);

test("aplica as migrações reais e é idempotente", async () => {
  const s = new Store(":memory:");
  const first = await runMigrations(s);
  assert.deepEqual(first.applied, STEPS.map((x) => x.id));
  for (const table of ["roulette_state", "participant_identities", "participant_identity_audit", "ai_memory"])
    assert.equal(has(s, table), true, table);
  assert.deepEqual((await runMigrations(s)).applied, []);
  assert.equal(s.all("SELECT id FROM schema_migrations").length, STEPS.length);
  s.close();
});

test("passo que falha desfaz só ele, para a fila e mantém os dados", async () => {
  const s = new Store(":memory:");
  let broken = true;
  const steps = [
    { id: 1, name: "a", up: (st) => st.db.exec("CREATE TABLE t1(x)") },
    { id: 2, name: "b", up: (st) => { st.db.exec("CREATE TABLE t2(x)"); if (broken) throw new Error("boom"); } },
    { id: 3, name: "c", up: (st) => st.db.exec("CREATE TABLE t3(x)") },
  ];
  await assert.rejects(runMigrations(s, { steps }), /migração 2 \(b\).*boom/i);
  assert.equal(has(s, "t1"), true);
  assert.equal(has(s, "t2"), false); // desfeito junto com o registro
  assert.equal(has(s, "t3"), false);
  assert.deepEqual(s.all("SELECT id FROM schema_migrations").map((r) => r.id), [1]);
  broken = false;
  assert.deepEqual((await runMigrations(s, { steps })).applied, [2, 3]);
  s.close();
});

test("ids duplicados são recusados antes de mexer no banco", async () => {
  const s = new Store(":memory:");
  const steps = [{ id: 1, name: "a", up() {} }, { id: 1, name: "b", up() {} }];
  await assert.rejects(runMigrations(s, { steps }), /duplicada/);
  s.close();
});

test("faz backup antes de migrar e não repete quando não há passos pendentes", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "migr-"));
  try {
    const s = new Store(path.join(dir, "bot.sqlite"));
    const backupDir = path.join(dir, "backups");
    const steps = [{ id: 1, name: "a", up: (st) => st.db.exec("CREATE TABLE t1(x)") }];
    await runMigrations(s, { backupDir, steps });
    const files = fs.readdirSync(backupDir);
    assert.equal(files.length, 1);
    assert.match(files[0], /^pre-migracao-.*\.sqlite$/);
    await runMigrations(s, { backupDir, steps });
    assert.equal(fs.readdirSync(backupDir).length, 1);
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("se o backup falhar, nenhum passo é aplicado", async () => {
  const s = new Store(":memory:");
  s.backup = async () => { throw new Error("disco cheio"); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "migr-"));
  try {
    const steps = [{ id: 1, name: "a", up: (st) => st.db.exec("CREATE TABLE t1(x)") }];
    await assert.rejects(runMigrations(s, { backupDir: path.join(dir, "b"), steps }), /backup antes de migrar/);
    assert.equal(has(s, "t1"), false);
    assert.equal(s.all("SELECT id FROM schema_migrations").length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    s.close();
  }
});

test("checkIntegrity aprova um banco saudável", () => {
  const s = new Store(":memory:");
  assert.deepEqual(checkIntegrity(s), { ok: true, detail: "ok" });
  s.close();
});
