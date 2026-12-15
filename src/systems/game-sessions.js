"use strict";
const TIMEOUT = 30 * 60000;
function cleanup(store, now = Date.now()) {
  store.run(
    `DELETE FROM game_sessions WHERE rowid IN (
    SELECT s.rowid FROM game_session_expiry e JOIN game_sessions s
      ON s.chat_id=e.chat_id AND s.user_id=e.user_id AND s.kind=e.kind
    WHERE e.expires<=? LIMIT 100
  )`,
    now,
  );
  store.run(
    "DELETE FROM game_recent_results WHERE rowid IN (SELECT rowid FROM game_recent_results WHERE expires<=? ORDER BY expires LIMIT 100)",
    now,
  );
}
function read(store, chat, user, kind, now = Date.now()) {
  const row = store.get(
    "SELECT s.state,e.expires FROM game_sessions s LEFT JOIN game_session_expiry e ON e.chat_id=s.chat_id AND e.user_id=s.user_id AND e.kind=s.kind WHERE s.chat_id=? AND s.user_id=? AND s.kind=?",
    chat,
    user,
    kind,
  );
  if (!row) return null;
  // Sessions created before expiry tracking remain available until played.
  if (row.expires != null && row.expires <= now) {
    store.run(
      "DELETE FROM game_sessions WHERE chat_id=? AND user_id=? AND kind=?",
      chat,
      user,
      kind,
    );
    return null;
  }
  return row.state;
}
function save(store, chat, user, kind, state, now = Date.now()) {
  store.run(
    "INSERT INTO game_sessions VALUES(?,?,?,?) ON CONFLICT(chat_id,user_id,kind) DO UPDATE SET state=excluded.state",
    chat,
    user,
    kind,
    JSON.stringify(state),
  );
  store.run(
    "INSERT INTO game_session_expiry VALUES(?,?,?,?) ON CONFLICT(chat_id,user_id,kind) DO UPDATE SET expires=excluded.expires",
    chat,
    user,
    kind,
    now + TIMEOUT,
  );
}
function remove(store, chat, user, kind) {
  store.run(
    "DELETE FROM game_sessions WHERE chat_id=? AND user_id=? AND kind=?",
    chat,
    user,
    kind,
  );
}
function saveResult(store, chat, user, kind, result, now = Date.now()) {
  store.run(
    "INSERT INTO game_recent_results VALUES(?,?,?,?,?) ON CONFLICT(chat_id,user_id,kind) DO UPDATE SET result=excluded.result,expires=excluded.expires",
    chat,
    user,
    kind,
    result,
    now + TIMEOUT,
  );
}
function recentResult(store, chat, user, kind, now = Date.now()) {
  return (
    store.get(
      "SELECT result FROM game_recent_results WHERE chat_id=? AND user_id=? AND kind=? AND expires>?",
      chat,
      user,
      kind,
      now,
    )?.result || null
  );
}
function clearResult(store, chat, user, kind) {
  return store.run(
    "DELETE FROM game_recent_results WHERE chat_id=? AND user_id=? AND kind=?",
    chat,
    user,
    kind,
  ).changes;
}
module.exports = {
  TIMEOUT,
  read,
  save,
  remove,
  cleanup,
  saveResult,
  recentResult,
  clearResult,
};
