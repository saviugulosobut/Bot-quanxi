"use strict";
const { RuleError } = require("../core/rule-error");
const DAY = 86400000;

function withdraw(store, group, sender, kind, target, now = Date.now()) {
  if (!["casamento", "amizade", "rivalidade"].includes(kind))
    throw new RuleError("escolha casamento, amizade ou rivalidade");
  if (!group?.endsWith("@g.us") || !sender)
    throw new RuleError("o pedido precisa pertencer a este grupo");
  const marriage = kind === "casamento";
  const table = marriage ? "proposals" : "social_requests";
  const typeClause = marriage ? "" : " AND kind=?";
  const targetClause = target ? " AND recipient=?" : "";
  const cutoffComparison = marriage ? ">=" : ">";
  const args = [group, sender, now - DAY];
  if (!marriage) args.push(kind);
  if (target) args.push(target);
  return store.tx(() => {
    const rows = store.all(
      `SELECT recipient FROM ${table} WHERE group_id=? AND sender=? AND created${cutoffComparison}?${typeClause}${targetClause} ORDER BY created DESC LIMIT 2`,
      ...args,
    );
    if (!rows.length) return false;
    if (rows.length > 1)
      throw new RuleError("há mais de um pedido desse tipo; marque o destinatário");
    const recipient = rows[0].recipient;
    const removeArgs = [group, sender, recipient];
    if (!marriage) removeArgs.push(kind);
    return !!store.run(
      `DELETE FROM ${table} WHERE group_id=? AND sender=? AND recipient=?${typeClause}`,
      ...removeArgs,
    ).changes;
  });
}
module.exports = { withdraw };
