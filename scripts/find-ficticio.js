#!/usr/bin/env node
"use strict";
// Lista onde ainda aparece "fictício/fictícia/fictional" no código do bot.
// Uso: node scripts/find-ficticio.js [pasta ...]   (padrão: src)
// Com --strict, sai com código 1 se achar algo.
const fs = require("node:fs");
const path = require("node:path");

const PATTERN = /fict[ií]c|fictional|fiction[aá]l/i;
const args = process.argv.slice(2);
const strict = args.includes("--strict");
const roots = args.filter((a) => !a.startsWith("--"));
if (!roots.length) roots.push("src");

let found = 0;
function walk(entry) {
  const stat = fs.statSync(entry, { throwIfNoEntry: false });
  if (!stat) return;
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(entry)) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      walk(path.join(entry, name));
    }
    return;
  }
  if (!/\.(js|json|md)$/.test(entry)) return;
  fs.readFileSync(entry, "utf8")
    .split("\n")
    .forEach((line, index) => {
      if (!PATTERN.test(line)) return;
      found++;
      console.log(`${entry}:${index + 1}: ${line.trim().slice(0, 120)}`);
    });
}
for (const root of roots) walk(root);
console.log(found ? `\n${found} ocorrência(s).` : "Nenhuma ocorrência.");
process.exitCode = strict && found ? 1 : 0;
