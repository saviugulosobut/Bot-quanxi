"use strict";
const { phoneId } = require("./router");
function isOwner(store, ownerId, id) {
  return id === ownerId || store.setting("owners", id) === "on";
}
async function publicIdentity(c, id, label = "Participante") {
  const phone = await phoneId(c.client, id, { isActive: c.isActive });
  return publicResolvedIdentity(c, id, phone, label);
}
function publicResolvedIdentity(c, id, phone, label = "Participante") {
  if (c.isActive && !c.isActive()) return { label, mention: null };
  if (!phone || isOwner(c.store, c.ownerId, phone))
    return { label, mention: null };
  return { label: "@" + id.split("@")[0], mention: id };
}
async function resolvePhones(client, ids, options) {
  const resolved = new Map();
  const lids = [...new Set(ids.filter((id) => /^\d+@lid$/.test(id || "")))];
  // WhatsApp resolves a batch in one browser call. Limit each batch so a large
  // group does not create hundreds of concurrent browser operations.
  for (let i = 0; i < lids.length; i += 50) {
    const batch = lids.slice(i, i + 50);
    const lookup = await require("./contact-resolution").resolveContacts(
      client,
      batch,
      options,
    );
    if (["timeout", "busy", "stopped"].includes(lookup.status)) break;
    if (lookup.status === "ok") {
      const result = lookup.contacts;
      for (let j = 0; j < batch.length; j++) {
        const contact = result?.[j];
        if (contact?.lid === batch[j] && /^\d+@c\.us$/.test(contact?.pn || ""))
          resolved.set(batch[j], contact.pn);
      }
    }
  }
  return ids.map((id) =>
    /^\d+@c\.us$/.test(id || "") ? id : resolved.get(id) || null,
  );
}
async function publicIdentities(c, ids, label = "Participante") {
  const phones = await resolvePhones(c.client, ids, { isActive: c.isActive });
  return ids.map((id, index) => {
    const phone = phones[index];
    return publicResolvedIdentity(c, id, phone, label);
  });
}
async function publicGroupMembers(c, ids, label = "Participante indisponível") {
  const inGroup = c.chat?.isGroup || c.chatId?.endsWith("@g.us");
  if (!inGroup) return publicIdentities(c, ids, label);
  if (!Array.isArray(c.chat?.participants))
    return ids.map(() => ({ label, mention: null }));
  const raw = c.chat.participants.map((p) => p.id?._serialized).filter(Boolean);
  const rawSet = new Set(raw),
    requested = new Set(ids);
  const needsLookup = ids.some(
    (id) => /^\d+@c\.us$/.test(id || "") && !rawSet.has(id),
  );
  const candidates = raw.filter(
    (id) => !id.endsWith("@lid") || needsLookup || requested.has(id),
  );
  const phones = await resolvePhones(c.client, candidates, {
    isActive: c.isActive,
  });
  const members = new Map();
  for (let i = 0; i < candidates.length; i++) {
    const entry = { raw: candidates[i], phone: phones[i] };
    if (!members.has(candidates[i])) members.set(candidates[i], entry);
    if (phones[i] && !members.has(phones[i])) members.set(phones[i], entry);
  }
  return ids.map((id) => {
    const member = members.get(id);
    return member
      ? publicResolvedIdentity(c, member.raw, member.phone, label)
      : { label, mention: null };
  });
}
module.exports = {
  isOwner,
  publicIdentity,
  publicResolvedIdentity,
  publicIdentities,
  publicGroupMembers,
  resolvePhones,
};
