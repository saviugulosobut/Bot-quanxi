"use strict";
const { RuleError } = require("../core/rule-error");
const GIFT = 80;
function nextOccurrence(value, now = Date.now()) {
  const match = /^(\d{2})\/(\d{2})$/.exec(value || "");
  if (!match) return null;
  const day = Number(match[1]),
    month = Number(match[2]);
  const valid = new Date(Date.UTC(2000, month - 1, day));
  if (valid.getUTCMonth() !== month - 1 || valid.getUTCDate() !== day)
    return null;
  const current = new Date(now);
  if (!Number.isFinite(current.getTime())) return null;
  const today = Date.UTC(
    current.getUTCFullYear(),
    current.getUTCMonth(),
    current.getUTCDate(),
  );
  for (
    let year = current.getUTCFullYear();
    year <= current.getUTCFullYear() + 8;
    year++
  ) {
    const timestamp = Date.UTC(year, month - 1, day),
      candidate = new Date(timestamp);
    if (
      candidate.getUTCMonth() === month - 1 &&
      candidate.getUTCDate() === day &&
      timestamp >= today
    )
      return timestamp;
  }
  return null;
}
function upcoming(store, group, now = Date.now(), limit = 50) {
  return store
    .all(
      "SELECT key,value FROM settings WHERE scope=? AND key LIKE 'birthday:%'",
      group,
    )
    .map((row) => ({ ...row, next: nextOccurrence(row.value, now) }))
    .filter((row) => row.next !== null)
    .sort((a, b) => a.next - b.next || a.key.localeCompare(b.key))
    .slice(0, limit);
}
function claimGift(store, group, user, now = Date.now()) {
  if (typeof group !== "string" || !group.endsWith("@g.us") || !user)
    throw new RuleError("o presente exige um grupo");
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) throw new RuleError("data inválida");
  const today = `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  const period = `birthday:${date.getUTCFullYear()}`;
  return store.tx(() => {
    if (store.setting(group, "birthday:" + user) !== today)
      throw new RuleError("a data cadastrada neste grupo não é hoje em UTC");
    if (
      store.get(
        "SELECT 1 FROM mission_claims WHERE user_id=? AND period=? AND mission='birthday_gift'",
        user,
        period,
      )
    )
      throw new RuleError("você já resgatou o presente neste ano UTC");
    const before = store.user(user).wallet;
    store.run(
      "INSERT INTO mission_claims VALUES(?,?,?,?)",
      user,
      period,
      "birthday_gift",
      now,
    );
    store.run("UPDATE users SET wallet=wallet+? WHERE id=?", GIFT, user);
    return {
      reward: GIFT,
      before,
      after: before + GIFT,
      year: date.getUTCFullYear(),
    };
  });
}
module.exports = { nextOccurrence, upcoming, claimGift, GIFT };
