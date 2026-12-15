"use strict";

function clipText(value, max, fallback = "", compact = true) {
  if (typeof value !== "string" || !value.trim()) return fallback;
  const text = compact ? value.replace(/\s+/gu, " ").trim() : value.trim();
  if (text.length <= max) return text;
  let end = max - 1;
  if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
  return text.slice(0, end) + "…";
}
function link(value) {
  if (typeof value !== "string" || value.length > 500)
    return "Fonte indisponível.";
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : "Fonte indisponível.";
  } catch {
    return "Fonte indisponível.";
  }
}
module.exports = { clipText, link };
