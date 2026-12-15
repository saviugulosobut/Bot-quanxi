"use strict";
const { createBoundedLookup } = require("./bounded-lookup");
const lookup = createBoundedLookup({
  maxActive: 4,
  maxWaiting: 1024,
  resultKey: "contacts",
});
function resolveContacts(client, ids, { timeoutMs = 1500, isActive } = {}) {
  if (!client || typeof client.getContactLidAndPhone !== "function")
    return Promise.resolve({ status: "failed" });
  return lookup(client, () => client.getContactLidAndPhone(ids), {
    timeoutMs,
    isActive,
  });
}
module.exports = { resolveContacts };
