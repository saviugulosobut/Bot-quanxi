"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync, backup } = require("node:sqlite");
const { atomicBackup } = require("./atomic-backup");
const marker = (root) => path.join(root, "restore-pending");
function queueRestore(root, file) {
  const expected = path.resolve(root, "backups");
  if (
    path.dirname(file) !== expected ||
    !/^quanxi-[0-9-]{8,20}\.sqlite$/.test(path.basename(file)) ||
    !fs.lstatSync(file).isFile()
  )
    throw new Error("Backup inválido.");
  fs.writeFileSync(marker(root) + ".tmp", path.basename(file), { mode: 0o600 });
  fs.renameSync(marker(root) + ".tmp", marker(root));
}
async function applyRestore(root, database) {
  if (!fs.existsSync(marker(root))) return false;
  const basename = fs.readFileSync(marker(root), "utf8").trim();
  if (!/^quanxi-[0-9-]{8,20}\.sqlite$/.test(basename))
    throw new Error("Nome do backup inválido.");
  const file = path.join(root, "backups", basename);
  if (!fs.lstatSync(file).isFile())
    throw new Error("Backup não é arquivo regular.");
  const stage = fs.mkdtempSync(path.join(root, "restore-")),
    staged = path.join(stage, "stage.sqlite");
  const before = path.join(root, "backups", `quanxi-${Date.now()}.sqlite`);
  try {
    const source = new DatabaseSync(file, { readOnly: true });
    try {
      const check = source.prepare("PRAGMA integrity_check").get();
      if (
        check?.integrity_check !== "ok" ||
        !source
          .prepare(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'",
          )
          .get()
      )
        throw new Error("Backup inválido ou corrompido.");
      await backup(source, staged);
    } finally {
      source.close();
    }
    require("./validate-restore").validateRestore(staged);
    const stageDb = new DatabaseSync(staged);
    try {
      stageDb.exec("PRAGMA journal_mode=DELETE");
    } finally {
      stageDb.close();
    }
    fs.chmodSync(staged, 0o600);
    if (fs.existsSync(database)) {
      const old = new DatabaseSync(database);
      try {
        const checkpoint = old.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
        if (checkpoint?.busy)
          throw new Error("O banco está em uso por outro processo.");
        await atomicBackup(old, before);
      } finally {
        old.close();
      }
    }
    for (const suffix of ["-wal", "-shm"])
      fs.rmSync(database + suffix, { force: true });
    fs.renameSync(staged, database);
    fs.unlinkSync(marker(root));
    return true;
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
module.exports = { applyRestore, queueRestore };
