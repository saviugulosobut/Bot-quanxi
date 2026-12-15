'use strict';
const { RuleError } = require('../core/rule-error');
function invest(store, id, text, now = Date.now()) {
  const amount = Number(text);
  if (!/^\d+$/.test(text || '') || amount < 100 || amount > 5000)
    throw new RuleError('Escolha entre 100 e 5.000 lâminas.');
  return store.tx(() => {
    if (store.get('SELECT 1 FROM investments WHERE user_id=?', id))
      throw new RuleError('Você já tem um investimento ativo.');
    const debit = store.run(
      'UPDATE users SET bank=bank-? WHERE id=? AND bank>=?',
      amount,
      id,
      amount,
    );
    if (!debit.changes) throw new RuleError('Seu banco não cobre esse valor.');
    store.run(
      'INSERT INTO investments VALUES(?,?,?)',
      id,
      amount,
      now + 86400000,
    );
    return amount;
  });
}
function redeem(store, id, now = Date.now()) {
  return store.tx(() => {
    const entry = store.get('SELECT * FROM investments WHERE user_id=?', id);
    if (!entry) throw new RuleError('Você não tem um investimento ativo.');
    if (entry.maturity > now) throw new RuleError('Seu investimento ainda não venceu.');
    const interest = Math.floor((entry.principal * 2) / 100);
    store.run('DELETE FROM investments WHERE user_id=?', id);
    store.run(
      'UPDATE users SET bank=bank+? WHERE id=?',
      entry.principal + interest,
      id,
    );
    return { ...entry, interest };
  });
}
module.exports = { invest, redeem };
