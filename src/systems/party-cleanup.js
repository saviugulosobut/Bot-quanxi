"use strict";
// Called inside the same transaction that opens the new session. Clear the
// requested slot even when it is behind a large backlog, and bound extra work.
function prepareOpen(store, group, kind, now) {
  store.run(
    "DELETE FROM party_sessions WHERE group_id=? AND kind=? AND expires<=?",
    group,
    kind,
    now,
  );
  store.run(
    "DELETE FROM party_sessions WHERE rowid IN (SELECT rowid FROM party_sessions WHERE expires<=? ORDER BY expires LIMIT 100)",
    now,
  );
}
module.exports = { prepareOpen };
