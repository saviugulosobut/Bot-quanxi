"use strict";
const { RuleError } = require("../core/rule-error");
const types = new Set(["amizade", "rivalidade"]),
  DAY = 86400000,
  MAX = 100;
function check(type) {
  if (!types.has(type)) throw new RuleError("escolha amizade ou rivalidade");
}
function request(store, group, sender, recipient, type, now = Date.now()) {
  check(type);
  return store.tx(() => {
    if (!sender || !recipient || sender === recipient)
      throw new RuleError("escolha outra pessoa");
    if (store.protected(sender) || store.protected(recipient))
      throw new RuleError("QUANXI não está disponível");
    const [a, b] = [sender, recipient].sort();
    if (
      store.get(
        "SELECT 1 FROM social_links WHERE group_id=? AND kind=? AND a=? AND b=?",
        group,
        type,
        a,
        b,
      )
    )
      throw new RuleError("vocês já possuem esse vínculo fictício");
    store.run(
      "DELETE FROM social_requests WHERE group_id=? AND kind=? AND recipient=? AND created<=?",
      group,
      type,
      recipient,
      now - DAY,
    );
    store.run(
      "DELETE FROM social_requests WHERE rowid IN (SELECT rowid FROM social_requests WHERE created<=? ORDER BY created LIMIT 100)",
      now - DAY,
    );
    if (
      store.get(
        "SELECT 1 FROM social_requests WHERE group_id=? AND kind=? AND recipient=?",
        group,
        type,
        recipient,
      )
    )
      throw new RuleError("a pessoa já tem um convite pendente dessa categoria");
    store.run(
      "INSERT INTO social_requests VALUES(?,?,?,?,?)",
      group,
      type,
      sender,
      recipient,
      now,
    );
  });
}
function respond(store, group, recipient, type, accept, now = Date.now()) {
  check(type);
  return store.tx(() => {
    const r = store.get(
      "SELECT * FROM social_requests WHERE group_id=? AND kind=? AND recipient=? AND created>?",
      group,
      type,
      recipient,
      now - DAY,
    );
    if (!r) throw new RuleError("não há convite válido para você");
    if (accept) {
      if (store.protected(r.sender) || store.protected(recipient))
        throw new RuleError("QUANXI não está disponível");
      for (const user of [r.sender, recipient]) {
        if (
          store.get(
            "SELECT COUNT(*) AS n FROM social_links WHERE group_id=? AND kind=? AND (a=? OR b=?)",
            group,
            type,
            user,
            user,
          ).n >= MAX
        )
          throw new RuleError("um participante atingiu o limite de vínculos");
      }
      const [a, b] = [r.sender, recipient].sort();
      store.run(
        "INSERT INTO social_links VALUES(?,?,?,?,?)",
        group,
        type,
        a,
        b,
        now,
      );
      store.run(
        "INSERT INTO social_history(group_id,kind,a,b,event,at) VALUES(?,?,?,?,?,?)",
        group,
        type,
        a,
        b,
        "aceito",
        now,
      );
    }
    store.run(
      "DELETE FROM social_requests WHERE group_id=? AND kind=? AND recipient=?",
      group,
      type,
      recipient,
    );
    return r.sender;
  });
}
function remove(store, group, user, target, type, now = Date.now()) {
  check(type);
  return store.tx(() => {
    const [a, b] = [user, target].sort();
    if (
      !store.run(
        "DELETE FROM social_links WHERE group_id=? AND kind=? AND a=? AND b=?",
        group,
        type,
        a,
        b,
      ).changes
    )
      throw new RuleError("vínculo não encontrado");
    store.run(
      "INSERT INTO social_history(group_id,kind,a,b,event,at) VALUES(?,?,?,?,?,?)",
      group,
      type,
      a,
      b,
      "encerrado",
      now,
    );
  });
}
module.exports = { request, respond, remove };
