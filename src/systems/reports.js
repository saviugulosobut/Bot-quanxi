"use strict";
const MAX_ID = 999999999999999;

function create(store, user, body, now = Date.now()) {
  if (typeof body !== "string" || !body.trim() || body.length > 500)
    throw Error("informe um relato de até 500 caracteres");
  return store.tx(() => {
    const updated = store.run(
      "UPDATE report_sequence SET last_id=MAX(last_id,COALESCE((SELECT MAX(id) FROM reports),0))+1 WHERE singleton=1 AND MAX(last_id,COALESCE((SELECT MAX(id) FROM reports),0))<?",
      MAX_ID,
    );
    if (!updated.changes)
      throw Error("não há identificadores de relato disponíveis");
    const id = store.get(
      "SELECT last_id FROM report_sequence WHERE singleton=1",
    ).last_id;
    store.run(
      "INSERT INTO reports(id,user_id,body,created) VALUES(?,?,?,?)",
      id,
      user,
      body,
      now,
    );
    return id;
  });
}
function removeOwn(store, user, value) {
  if (!/^[1-9]\d{0,14}$/.test(value || ""))
    throw Error("informe um número de relato válido");
  return !!store.run(
    "DELETE FROM reports WHERE id=? AND user_id=?",
    Number(value),
    user,
  ).changes;
}
module.exports = { create, removeOwn };
