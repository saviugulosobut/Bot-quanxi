"use strict";

function booleanResult(value, success) {
  if (value === true) return success;
  if (value === false) return "⚠️ O WhatsApp recusou a alteração.";
  return "⚠️ O WhatsApp não confirmou o resultado. Confira o estado antes de repetir.";
}
module.exports = { booleanResult };
