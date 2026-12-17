"use strict";
const {
  commandDescription,
  commandUsage,
  permissionLabel,
} = require("./english");
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = old;
    }
  }
  return row[b.length];
}
const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
class Registry {
  constructor() {
    this.commands = new Map();
    this.names = new Map();
  }
  add(def) {
    if (!def.name || !def.run || !def.category || !def.description)
      throw new Error("Invalid command");
    const names = [def.name, ...(def.aliases || [])];
    const unique = new Set();
    for (const name of names) {
      if (this.names.has(name) || unique.has(name))
        throw new Error(`Duplicate command: ${name}`);
      unique.add(name);
    }
    for (const name of names) this.names.set(name, def);
    this.commands.set(def.name, def);
    this.suggestionTerms = undefined;
  }
  get(name) {
    return this.names.get(name.toLowerCase());
  }
  search(term, limit = 8) {
    const query = fold(term.trim());
    // Bound approximate matching so a long user message cannot monopolize the
    // event loop across every command and alias in the catalog.
    if (!query || query.length > 80) return [];
    return [...this.commands.values()]
      .filter((c) => !c.hidden)
      .map((c) => {
        const names = [c.name, ...(c.aliases || [])].map(fold);
        const phrase = fold(
            c.category +
              " " +
              c.description +
              " " +
              commandDescription(c, "en"),
          ),
          closeness = Math.min(...names.map((n) => distance(query, n)));
        return [
          c,
          names.includes(query)
            ? 100
            : names.some((n) => n.startsWith(query))
              ? 80
              : phrase.includes(query)
                ? 60
                : closeness <= 2 && query.length > 3
                  ? 40 - closeness
                  : 0,
        ];
      })
      .filter((x) => x[1] > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map((x) => x[0]);
  }
  suggest(name) {
    if (
      ["youtube", "youtubee", "youtub"].includes(name) &&
      this.names.has("ytsearch")
    )
      return ["play", "yt", "ytsearch", "ytinfo", "menuyt"];
    const music = ["play", "ytmp3", "menuyt"].filter((n) => this.names.has(n));
    if (["musik", "music", "musk"].includes(name) && music.length) return music;
    const direct = [...this.names.keys()]
      .filter((n) => !this.names.get(n).hidden)
      .map((n) => [n, distance(name, n)])
      .filter(([n, d]) => d <= Math.max(2, Math.floor(n.length / 3)))
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([n]) => n);
    if (direct.length) return direct;
    const exact = this.search(name, 3).map((c) => c.name);
    if (exact.length) return exact;

    // Only fall back to approximate category/description terms when names and
    // exact text did not match. Bound the word size and edit distance to keep
    // unsolicited messages inexpensive even as the catalog grows.
    const query = fold(name.trim());
    if (!/^[\p{L}\p{N}]{5,24}$/u.test(query)) return [];
    const maxDistance = query.length < 7 ? 1 : 2;
    const closestCategories = this.categories()
      .map((category) => [category, fold(category)])
      .filter(
        ([, category]) =>
          Math.abs(category.length - query.length) <= maxDistance,
      )
      .map(([category, word]) => [category, distance(query, word)])
      .filter(([, score]) => score <= maxDistance)
      .sort((a, b) => a[1] - b[1]);
    if (closestCategories.length) {
      const category = closestCategories[0][0];
      if (category === "YouTube")
        return ["play", "yt", "ytsearch", "ytinfo", "menuyt"].filter((n) =>
          this.names.has(n),
        );
      return [...this.commands.values()]
        .filter((command) => command.category === category && !command.hidden)
        .slice(0, 3)
        .map((command) => command.name);
    }
    if (!this.suggestionTerms) {
      const terms = new Map();
      for (const command of this.commands.values()) {
        if (command.hidden) continue;
        const words = new Set(
          fold(
            `${command.description} ${commandDescription(command, "en")}`,
          ).match(/[\p{L}\p{N}]{5,24}/gu) || [],
        );
        for (const word of words) {
          if (!terms.has(word)) terms.set(word, []);
          terms.get(word).push(command.name);
        }
      }
      this.suggestionTerms = terms;
    }
    const matches = [];
    for (const [word, commands] of this.suggestionTerms) {
      if (Math.abs(word.length - query.length) > maxDistance) continue;
      const score = distance(query, word);
      if (score <= maxDistance) matches.push({ commands, score });
    }
    matches.sort((a, b) => a.score - b.score);
    return [...new Set(matches.flatMap((match) => match.commands))].slice(0, 3);
  }
  categories() {
    return [...new Set([...this.commands.values()].map((c) => c.category))];
  }
  format(c, prefix, language = "pt") {
    const usage = commandUsage(c, language);
    const tags = [];
    if (c.permission) tags.push(permissionLabel(c.permission, language));
    if (c.vip) tags.push("VIP");
    if (c.private)
      tags.push(language === "en" ? "private chat" : "conversa privada");
    if (c.botAdmin)
      tags.push(language === "en" ? "bot administrator" : "bot administrador");
    if (c.primary)
      tags.push(language === "en" ? "primary owner" : "dono principal");
    const labels = tags.map((tag) => ` [${tag}]`).join("");
    const aliases = c.aliases?.length
      ? ` (aliases: ${c.aliases.map((a) => prefix + a).join(", ")})`
      : "";
    return `${prefix}${c.name}${usage ? " " + usage : ""} — ${commandDescription(c, language)}${labels}${aliases}`;
  }
  menu(category, prefix, language = "pt") {
    const commands = [...this.commands.values()].filter(
      (c) => !c.hidden && (!category || c.category === category),
    );
    return commands.map((c) => this.format(c, prefix, language)).join("\n");
  }
}
module.exports = { Registry, distance };
