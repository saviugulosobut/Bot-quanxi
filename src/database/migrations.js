"use strict";
// Migrações versionadas do SQLite. Cada passo roda uma vez, em transação, e fica
// registrado em schema_migrations. Antes de aplicar qualquer passo pendente é
// feito um backup; se o backup falhar, nada é alterado. Nunca apaga dados.
const fs = require("node:fs");
const path = require("node:path");

const STEPS = [
  { id: 1, name: "roleta-global", up: (store) => require("../systems/roulette").migrate(store) },
  { id: 2, name: "identidades-de-participantes", up: (store) => require("../identity/identities").migrate(store) },
  { id: 3, name: "memoria-da-ia", up: (store) => require("../ai/memory").migrate(store) },
];

function ensureTable(store) {
  store.db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)",
  );
}

// Verificação rápida de integridade do arquivo SQLite.
function checkIntegrity(store) {
  try {
    const row = store.get("PRAGMA quick_check");
    const detail = row ? String(Object.values(row)[0]) : "sem resposta";
    return { ok: detail === "ok", detail };
  } catch (error) {
    return { ok: false, detail: error?.code || error?.name || "erro" };
  }
}

async function runMigrations(store, { backupDir, logger, now = Date.now, steps = STEPS } = {}) {
  const seen = new Set();
  for (const step of steps) {
    if (seen.has(step.id)) throw new Error(`Migração duplicada: ${step.id}.`);
    seen.add(step.id);
  }
  ensureTable(store);
  const done = new Set(store.all("SELECT id FROM schema_migrations").map((r) => r.id));
  const pending = steps.filter((s) => !done.has(s.id)).sort((a, b) => a.id - b.id);
  if (!pending.length) return { applied: [] };

  if (backupDir) {
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    const stamp = new Date(now()).toISOString().replace(/[:.]/g, "-");
    try {
      await store.backup(path.join(backupDir, `pre-migracao-${stamp}.sqlite`));
    } catch {
      throw new Error("Não consegui fazer o backup antes de migrar o banco. Nada foi alterado.");
    }
  }
  const applied = [];
  for (const step of pending) {
    try {
      store.tx(() => {
        step.up(store);
        store.run("INSERT INTO schema_migrations(id,name,applied_at) VALUES(?,?,?)", step.id, step.name, now());
      });
    } catch (error) {
      throw new Error(
        `Falha na migração ${step.id} (${step.name}): ${error?.message || error?.name}. Os dados anteriores foram mantidos${backupDir ? `; backup em ${backupDir}` : ""}.`,
      );
    }
    applied.push(step.id);
    logger?.info(`🗄️ Migração ${step.id} aplicada: ${step.name}`);
  }
  return { applied };
}

module.exports = { STEPS, runMigrations, checkIntegrity };
