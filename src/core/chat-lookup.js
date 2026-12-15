"use strict";
const { createBoundedLookup } = require("./bounded-lookup");
const lookup = createBoundedLookup({
  maxActive: 8,
  maxWaiting: 1024,
  resultKey: "chat",
});
function lookupChat(client, message, { timeoutMs = 5000, isActive } = {}) {
  return lookup(client, () => message.getChat(), { timeoutMs, isActive });
}
module.exports = { lookupChat };
