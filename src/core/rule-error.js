"use strict";

// Only messages deliberately raised for a game rule are safe to show to users.
class RuleError extends Error {}

function rethrowUnexpected(error) {
  if (!(error instanceof RuleError)) throw error;
}

module.exports = { RuleError, rethrowUnexpected };
