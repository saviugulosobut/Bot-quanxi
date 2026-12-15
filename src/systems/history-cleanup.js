"use strict";
const { RuleError } = require("../core/rule-error");
const TABLES = Object.freeze({
  comandos: "command_history",
  moderacao: "moderation_history",
});
let running = false;
async function cleanHistory(
  store,
  kind,
  cutoff,
  {
    active = () => true,
    yieldControl = () => new Promise((resolve) => setImmediate(resolve)),
    batch = 500,
  } = {},
) {
  if (
    !Object.hasOwn(TABLES, kind) ||
    !Number.isSafeInteger(cutoff) ||
    !Number.isInteger(batch) ||
    batch < 1 ||
    batch > 1000
  )
    throw new RuleError("parâmetros inválidos");
  if (running) throw new RuleError("já há uma limpeza de histórico em andamento");
  running = true;
  try {
    let removed = 0;
    while (active()) {
      const result = store.run(
        `DELETE FROM ${TABLES[kind]} WHERE rowid IN (SELECT rowid FROM ${TABLES[kind]} WHERE at<? ORDER BY at LIMIT ?)`,
        cutoff,
        batch,
      );
      removed += result.changes;
      if (result.changes < batch) return { removed, stopped: false };
      await yieldControl();
    }
    return { removed, stopped: true };
  } finally {
    running = false;
  }
}
module.exports = { cleanHistory };
