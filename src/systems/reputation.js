'use strict';
const { RuleError } = require("../core/rule-error");
const { dayOf } = require('./missions');
function give(store, group, giver, recipient, now = Date.now()) {
  if (!group.endsWith('@g.us') || !giver || !recipient || giver === recipient)
    throw new RuleError('escolha outra pessoa deste grupo');
  return store.tx(() => {
    if (store.protected(giver) || store.protected(recipient))
      throw new RuleError('QUANXI não recebe reputação');
    const day = dayOf(now);
    if (
      store.get(
        'SELECT 1 FROM reputation_votes WHERE group_id=? AND giver=? AND day=?',
        group,
        giver,
        day,
      )
    )
      throw new RuleError('você já reconheceu alguém hoje neste grupo');
    store.run(
      'INSERT INTO reputation_votes VALUES(?,?,?,?)',
      group,
      giver,
      recipient,
      day,
    );
    return store.get(
      'SELECT COUNT(*) AS n FROM reputation_votes WHERE group_id=? AND recipient=?',
      group,
      recipient,
    ).n;
  });
}
module.exports = { give };
