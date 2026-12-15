"use strict";
const crypto = require("node:crypto");
const { RuleError } = require("../core/rule-error");

// Call inside the room-opening transaction, which holds SQLite's write lock.
function freshRoomCode(store) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = crypto.randomBytes(6).toString("hex");
    if (!store.get("SELECT 1 FROM party_sessions WHERE code=?", code))
      return code;
  }
  throw new RuleError("não foi possível criar um código de partida");
}
module.exports = { freshRoomCode };
