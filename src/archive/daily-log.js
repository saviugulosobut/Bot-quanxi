"use strict";
// Registro diário de mensagens de grupo, em arquivos NDJSON:
//   data/archive/<grupo>/<AAAA-MM-DD>.ndjson   (um objeto JSON por linha)
// Desligado por padrão; o proprietário liga por grupo com !registro on, e o
// grupo é avisado. Guarda só texto e legendas (mídia vira "[image]" etc.).
// Retenção: ARCHIVE_RETENTION_DAYS (padrão 30; 0 = nunca apagar).
// Tamanho: ARCHIVE_MAX_MB por dia e por grupo (padrão 5; 0 = sem limite).
const fsp = require("node:fs/promises");
const path = require("node:path");

const DAY_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FILE = /^(\d{4}-\d{2}-\d{2})\.ndjson$/;
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

const defaultRoot = (env = process.env) => path.resolve(env.DATA_DIR || "./data");
const archiveDir = (root) => path.join(root, "archive");
const chatDir = (root, chatId) =>
  path.join(archiveDir(root), String(chatId).replace(/[^0-9A-Za-z-]/g, "_").slice(0, 80));
const dayOf = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
// 0 = guardar para sempre.
function retentionDays(env = process.env) {
  if (String(env.ARCHIVE_RETENTION_DAYS).trim() === "0") return 0;
  const n = Number(env.ARCHIVE_RETENTION_DAYS);
  return Number.isInteger(n) && n >= 1 && n <= 3650 ? n : 30;
}
// Infinity = sem limite por dia.
function dayLimit(env = process.env) {
  if (String(env.ARCHIVE_MAX_MB).trim() === "0") return Infinity;
  const n = Number(env.ARCHIVE_MAX_MB);
  return Number.isFinite(n) && n > 0 && n <= 10240 ? n * 1024 * 1024 : DAY_BYTES;
}
const isOn = (store, chatId) => store.setting(chatId, "archive:on") === "on";
const clean = (text) => String(text ?? "").replace(CONTROL, " ").slice(0, MAX_TEXT);

// Remove arquivos mais antigos que a retenção. Só toca em AAAA-MM-DD.ndjson.
// retention 0 não apaga nada.
async function sweep({ root = defaultRoot(), retention = 30, now = Date.now() } = {}) {
  if (!retention) return 0;
  const limit = dayOf(new Date(now - retention * 86400000));
  let removed = 0;
  for (const chat of await fsp.readdir(archiveDir(root)).catch(() => [])) {
    const dir = path.join(archiveDir(root), chat);
    for (const name of await fsp.readdir(dir).catch(() => [])) {
      const match = FILE.exec(name);
      if (match && match[1] < limit) {
        await fsp.rm(path.join(dir, name), { force: true });
        removed++;
      }
    }
    if (!(await fsp.readdir(dir).catch(() => [1])).length) await fsp.rmdir(dir).catch(() => {});
  }
  return removed;
}

// Grava em fila (uma escrita por vez), sem bloquear o processamento de mensagens.
function createWriter({ root = defaultRoot(), env = process.env, now = Date.now, maxDayBytes = dayLimit(env) } = {}) {
  let chain = Promise.resolve();
  let sweptDay = null;
  async function write(chatId, entry) {
    const dir = chatDir(root, chatId);
    await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
    const day = dayOf(new Date(now()));
    if (sweptDay !== day) {
      sweptDay = day;
      await sweep({ root, retention: retentionDays(env), now: now() }).catch(() => {});
    }
    const file = path.join(dir, `${day}.ndjson`);
    const line = `${JSON.stringify({ t: entry.t, from: entry.from, type: entry.type, text: clean(entry.text) })}\n`;
    if (Number.isFinite(maxDayBytes)) {
      const size = (await fsp.stat(file).catch(() => null))?.size || 0;
      if (size + Buffer.byteLength(line) > maxDayBytes) return false;
    }
    await fsp.appendFile(file, line, { mode: 0o600 });
    return true;
  }
  return {
    append(chatId, entry) {
      const job = chain.then(() => write(chatId, entry));
      chain = job.catch(() => {});
      return job;
    },
    flush: () => chain,
  };
}

async function readDay(root, chatId, date) {
  if (!DATE.test(String(date))) return [];
  const text = await fsp.readFile(path.join(chatDir(root, chatId), `${date}.ndjson`), "utf8").catch(() => "");
  const entries = [];
  for (const line of text.split("\n")) {
    if (!line) continue;
    try {
      const e = JSON.parse(line);
      if (e && typeof e.t === "string" && typeof e.from === "string") entries.push(e);
    } catch {
      /* linha incompleta: ignora */
    }
    if (entries.length >= 5000) break;
  }
  return entries;
}

async function listDays(root, chatId) {
  return (await fsp.readdir(chatDir(root, chatId)).catch(() => []))
    .map((name) => FILE.exec(name)?.[1])
    .filter(Boolean)
    .sort();
}

async function deleteGroup(root, chatId) {
  const count = (await listDays(root, chatId)).length;
  await fsp.rm(chatDir(root, chatId), { recursive: true, force: true });
  return count;
}

// Apaga as mensagens de uma pessoa (em um grupo ou em todos). Reescreve cada
// arquivo afetado por inteiro, de forma atômica.
async function purgeActor(root, actor, { chatId } = {}) {
  const dirs = chatId
    ? [chatDir(root, chatId)]
    : (await fsp.readdir(archiveDir(root)).catch(() => [])).map((n) => path.join(archiveDir(root), n));
  let removed = 0;
  for (const dir of dirs)
    for (const name of await fsp.readdir(dir).catch(() => [])) {
      if (!FILE.test(name)) continue;
      const file = path.join(dir, name);
      const lines = (await fsp.readFile(file, "utf8").catch(() => "")).split("\n").filter(Boolean);
      const keep = lines.filter((line) => {
        try {
          return JSON.parse(line).from !== actor;
        } catch {
          return true;
        }
      });
      if (keep.length === lines.length) continue;
      removed += lines.length - keep.length;
      const tmp = `${file}.tmp`;
      await fsp.writeFile(tmp, keep.length ? `${keep.join("\n")}\n` : "", { mode: 0o600 });
      await fsp.rename(tmp, file);
    }
  return removed;
}

// Texto legível do dia, sem números: nome salvo ou "Membro N".
function formatDay(entries, nameOf) {
  const labels = new Map();
  const label = (jid) => {
    if (!labels.has(jid)) labels.set(jid, nameOf(jid) || `Membro ${labels.size + 1}`);
    return labels.get(jid);
  };
  const clock = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const lines = entries.map((e) => {
    const when = Number.isNaN(Date.parse(e.t)) ? "--:--" : clock.format(new Date(e.t));
    return `[${when}] ${label(e.from)}: ${String(e.text ?? "").replace(/\s+/g, " ")}`;
  });
  return { lines, speakers: labels.size };
}

module.exports = {
  DAY_BYTES, MAX_TEXT, defaultRoot, chatDir, dayOf, retentionDays, dayLimit, isOn, sweep, createWriter,
  readDay, listDays, deleteGroup, purgeActor, formatDay,
};
