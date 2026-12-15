"use strict";
const crypto = require("node:crypto");
const { Store } = require("./store");
const quote = (name) => '"' + name.replace(/"/g, '""') + '"';
function hasAutoincrement(sql) {
  const keywords = sql.replace(
    /'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|--[^\r\n]*|\/\*[\s\S]*?\*\//g,
    " ",
  );
  return /\bAUTOINCREMENT\b/i.test(keywords);
}

// The old RPG traits table may legitimately lack this now-unused legacy
// column. All other missing columns would break code in the current version.
const OPTIONAL_COLUMNS = new Set(["rpg_traits.armor"]);
const GENERATED_ROWID_TABLES = new Set([
  "currency_history",
  "reminders",
  "moderation_history",
]);
function validateSchema(expected, candidate) {
  const tables = expected.all(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
  );
  for (const { name } of tables) {
    const wantedColumns = expected.all(`PRAGMA table_info(${quote(name)})`);
    const actualColumns = candidate.all(`PRAGMA table_info(${quote(name)})`);
    const actual = new Map(actualColumns.map((col) => [col.name, col]));
    const missing = wantedColumns
      .map((col) => col.name)
      .filter(
        (column) =>
          !actual.has(column) && !OPTIONAL_COLUMNS.has(name + "." + column),
      );
    if (missing.length)
      throw Error(
        `Backup incompatível: tabela ${name} sem coluna(s) ${missing.join(", ")}.`,
      );
    const keyColumns = wantedColumns.filter((col) => col.pk > 0);
    if (!keyColumns.length) continue;
    const keyNames = keyColumns.map((col) => col.name);
    const sameColumns = (columns) =>
      columns.length === keyNames.length &&
      keyNames.every((key) => columns.includes(key));
    let notNullPreserved = keyColumns.every(
      (col) => !col.notnull || actual.get(col.name).notnull,
    );
    const actualPrimary = actualColumns
      .filter((col) => col.pk > 0)
      .map((col) => col.name);
    const integerRowidKey =
      keyColumns.length === 1 && keyColumns[0].type.toUpperCase() === "INTEGER";
    const indexes = candidate.all(`PRAGMA index_list(${quote(name)})`);
    let unique = sameColumns(actualPrimary),
      requiresRowid = false;
    if (integerRowidKey) {
      const col = actual.get(keyNames[0]);
      const isRowid =
        unique &&
        col.type.toUpperCase() === "INTEGER" &&
        !indexes.some((index) => index.origin === "pk");
      const expectedSql =
        expected.get(
          "SELECT sql FROM sqlite_master WHERE type='table' AND name=?",
          name,
        )?.sql || "";
      const requiresAutoincrement = hasAutoincrement(expectedSql);
      requiresRowid = requiresAutoincrement || GENERATED_ROWID_TABLES.has(name);
      if (requiresRowid) {
        const candidateSql =
          candidate.get(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name=?",
            name,
          )?.sql || "";
        unique =
          isRowid && (!requiresAutoincrement || hasAutoincrement(candidateSql));
      } else {
        notNullPreserved &&= isRowid || !!col.notnull;
      }
    }
    if (!unique && !requiresRowid) {
      unique = indexes.some((index) => {
        if (!index.unique || index.partial) return false;
        const columns = candidate
          .all(`PRAGMA index_info(${quote(index.name)})`)
          .map((col) => col.name);
        return sameColumns(columns);
      });
    }
    if (!notNullPreserved || !unique)
      throw Error(
        `Backup incompatível: chave ou unicidade ausente na tabela ${name}.`,
      );
  }
}
function validateProtectedTriggers(candidate) {
  const token = crypto.randomBytes(12).toString("hex");
  const group = `restore-check-${token}@g.us`,
    a = `a${token}@c.us`,
    b = `b${token}@c.us`,
    protectedId = `z${token}@c.us`;
  const cases = [
    {
      setup: () =>
        candidate.run(
          "INSERT INTO proposals(group_id,sender,recipient,created) VALUES(?,?,?,?)",
          group,
          a,
          b,
          0,
        ),
      insert: () =>
        candidate.run(
          "INSERT INTO proposals(group_id,sender,recipient,created) VALUES(?,?,?,?)",
          group,
          a,
          protectedId,
          0,
        ),
      update: () =>
        candidate.run(
          "UPDATE proposals SET recipient=? WHERE group_id=? AND recipient=?",
          protectedId,
          group,
          b,
        ),
    },
    {
      setup: () =>
        candidate.run(
          "INSERT INTO relationships(group_id,a,b,since) VALUES(?,?,?,?)",
          group,
          a,
          b,
          0,
        ),
      insert: () =>
        candidate.run(
          "INSERT INTO relationships(group_id,a,b,since) VALUES(?,?,?,?)",
          group,
          a,
          protectedId,
          0,
        ),
      update: () =>
        candidate.run(
          "UPDATE relationships SET b=? WHERE group_id=? AND a=? AND b=?",
          protectedId,
          group,
          a,
          b,
        ),
    },
    {
      setup: () =>
        candidate.run(
          "INSERT INTO social_requests(group_id,kind,sender,recipient,created) VALUES(?,?,?,?,?)",
          group,
          "amizade",
          a,
          b,
          0,
        ),
      insert: () =>
        candidate.run(
          "INSERT INTO social_requests(group_id,kind,sender,recipient,created) VALUES(?,?,?,?,?)",
          group,
          "amizade",
          a,
          protectedId,
          0,
        ),
      update: () =>
        candidate.run(
          "UPDATE social_requests SET recipient=? WHERE group_id=? AND kind=? AND recipient=?",
          protectedId,
          group,
          "amizade",
          b,
        ),
    },
    {
      setup: () =>
        candidate.run(
          "INSERT INTO social_links(group_id,kind,a,b,created) VALUES(?,?,?,?,?)",
          group,
          "amizade",
          a,
          b,
          0,
        ),
      insert: () =>
        candidate.run(
          "INSERT INTO social_links(group_id,kind,a,b,created) VALUES(?,?,?,?,?)",
          group,
          "amizade",
          a,
          protectedId,
          0,
        ),
      update: () =>
        candidate.run(
          "UPDATE social_links SET b=? WHERE group_id=? AND kind=? AND a=? AND b=?",
          protectedId,
          group,
          "amizade",
          a,
          b,
        ),
    },
  ];
  candidate.db.exec("SAVEPOINT verify_restore");
  try {
    candidate.run("INSERT INTO protected_ids(id) VALUES(?)", protectedId);
    for (const check of cases) {
      check.setup();
      for (const operation of [check.insert, check.update]) {
        let blocked = false;
        try {
          operation();
        } catch (error) {
          blocked = /protected identity/.test(error.message);
        }
        if (!blocked)
          throw Error(
            "Backup incompatível: proteção de identidade não está ativa.",
          );
      }
    }
  } finally {
    candidate.db.exec("ROLLBACK TO verify_restore; RELEASE verify_restore");
  }
}
function validateHistoryAndScores(candidate) {
  const token = crypto.randomBytes(12).toString("hex");
  const user = `restore-stats-${token}@c.us`,
    group = `restore-stats-${token}@g.us`;
  candidate.db.exec("SAVEPOINT verify_history_and_scores");
  try {
    candidate.run("INSERT INTO users(id) VALUES(?)", user);
    candidate.run("UPDATE users SET wallet=120,bank=40 WHERE id=?", user);
    const movement = candidate.get(
      "SELECT wallet_delta,bank_delta,wallet_after,bank_after FROM currency_history WHERE user_id=?",
      user,
    );
    if (
      !movement ||
      movement.wallet_delta !== 120 ||
      movement.bank_delta !== 40 ||
      movement.wallet_after !== 120 ||
      movement.bank_after !== 40
    )
      throw Error("movimentação não registrada");
    candidate.run("UPDATE users SET wallet=wallet WHERE id=?", user);
    if (
      candidate.get(
        "SELECT COUNT(*) AS n FROM currency_history WHERE user_id=?",
        user,
      ).n !== 1
    )
      throw Error("movimentação duplicada");
    for (let i = 0; i < 101; i++)
      candidate.run("UPDATE users SET wallet=wallet+1 WHERE id=?", user);
    const history = candidate.get(
      "SELECT COUNT(*) AS n,MIN(wallet_after) AS first,MAX(wallet_after) AS last FROM currency_history WHERE user_id=?",
      user,
    );
    if (history.n !== 100 || history.first !== 122 || history.last !== 221)
      throw Error("limite do extrato inválido");
    for (let i = 0; i < 6; i++)
      candidate.run(
        "INSERT INTO command_history VALUES(?,?,?,?)",
        user,
        group,
        "restore-check",
        i,
      );
    candidate.run("DELETE FROM command_history WHERE user_id=?", user);
    if (
      candidate.get(
        "SELECT total FROM command_milestones WHERE user_id=?",
        user,
      )?.total !== 5
    )
      throw Error("progresso de conquista inválido");
    candidate.run("INSERT INTO game_scores VALUES(?,?,2)", group, user);
    candidate.run(
      "UPDATE game_scores SET points=5 WHERE chat_id=? AND user_id=?",
      group,
      user,
    );
    candidate.run(
      "UPDATE game_scores SET points=5 WHERE chat_id=? AND user_id=?",
      group,
      user,
    );
    const points = candidate.get(
      "SELECT COALESCE(SUM(points),0) AS n FROM season_scores WHERE group_id=? AND user_id=?",
      group,
      user,
    ).n;
    if (points !== 5) throw Error("pontuação de temporada inválida");
  } catch (cause) {
    throw new Error(
      "Backup incompatível: regras de histórico e pontuação não estão ativas.",
      { cause },
    );
  } finally {
    candidate.db.exec(
      "ROLLBACK TO verify_history_and_scores; RELEASE verify_history_and_scores",
    );
  }
}
function validateRestore(file) {
  const expected = new Store(":memory:");
  let candidate;
  try {
    candidate = new Store(file);
    validateSchema(expected, candidate);
    validateProtectedTriggers(candidate);
    validateHistoryAndScores(candidate);
  } finally {
    candidate?.close();
    expected.close();
  }
}
module.exports = { validateRestore };
