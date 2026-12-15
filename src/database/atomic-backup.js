"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { backup } = require("node:sqlite");

// Create the SQLite snapshot beside its destination, then publish it with a
// same-filesystem rename. A failed or interrupted copy cannot replace an
// existing backup with a partial database.
async function atomicBackup(
  database,
  destination,
  write = backup,
  { signal, rate } = {},
) {
  const dir = path.dirname(path.resolve(destination));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stage = fs.mkdtempSync(path.join(dir, ".quanxi-backup-"));
  const temporary = path.join(stage, "snapshot.sqlite");
  try {
    fs.chmodSync(stage, 0o700);
    const check = () => {
      if (signal?.aborted)
        throw Error("Backup cancelado durante encerramento.");
    };
    check();
    await write(database, temporary, {
      ...(rate ? { rate } : {}),
      progress: check,
    });
    check();
    fs.chmodSync(temporary, 0o600);
    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
module.exports = { atomicBackup };
