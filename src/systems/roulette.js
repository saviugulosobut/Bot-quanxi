"use strict";
// Roleta-russa: 6 rodadas por partida, com chance de haver uma bala no tambor.
// Quem leva o tiro fica em silêncio por 5 minutos; a moderação apaga as
// mensagens dessa pessoa até o prazo acabar.
//
// Tambor GLOBAL (pullGlobal): um único tambor compartilhado por todos os
// usuários e grupos, guardado no SQLite. A rodada não depende de quem puxa:
// João = 1, Pedro = 2, Ana = 3, João de novo = 4.
// O silêncio (mute) continua em memória; só o tambor foi persistido.
const crypto = require("node:crypto");

const ROUNDS = 6;
const MUTE_MS = 5 * 60 * 1000;
const SESSION_MS = 10 * 60 * 1000;
const RECEIPT_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 5000;

function bulletChance(env = process.env) {
  const value = Number(env.ROLETA_CHANCE);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : 0.5;
}

const games = new Map(); // legado: "chat|pessoa" -> { bullet, round, expires }
const mutes = new Map(); // chat -> Map(pessoa -> expira)

const key = (chat, actor) => `${chat}|${actor}`;
function trim(map, limit = MAX_ENTRIES) {
  while (map.size > limit) map.delete(map.keys().next().value);
}

function newBullet(random, env) {
  const loaded = random(1000) < bulletChance(env) * 1000;
  return loaded ? 1 + random(ROUNDS) : 0;
}

// ---- Tambor global persistido ----------------------------------------------
const prepared = new WeakSet();
function ensureTables(store) {
  if (prepared.has(store)) return;
  store.db.exec(`
    CREATE TABLE IF NOT EXISTS roulette_state (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1),
      round INTEGER NOT NULL CHECK(round BETWEEN 0 AND ${ROUNDS}),
      bullet INTEGER NOT NULL CHECK(bullet BETWEEN 0 AND ${ROUNDS}),
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS roulette_pulls (
      request_id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      round INTEGER NOT NULL,
      fresh INTEGER NOT NULL,
      at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS roulette_pulls_at ON roulette_pulls(at);
  `);
  prepared.add(store);
}

// Puxa o gatilho do tambor global. Tudo acontece em uma transação
// BEGIN IMMEDIATE (Store.tx), então duas puxadas nunca leem o mesmo contador.
// requestId (opcional) torna a chamada idempotente: repetir o mesmo id devolve
// o resultado já registrado, sem avançar o tambor.
// Devolve { state, round, fresh } com state: "click" | "bang" | "empty".
function pullGlobal(
  store,
  { requestId, now = Date.now(), env = process.env, rand } = {},
) {
  ensureTables(store);
  const random = rand || ((n) => crypto.randomInt(n));
  return store.tx(() => {
    if (requestId) {
      const seen = store.get(
        "SELECT state,round,fresh FROM roulette_pulls WHERE request_id=?",
        requestId,
      );
      if (seen)
        return {
          state: seen.state,
          round: seen.round,
          fresh: !!seen.fresh,
          repeated: true,
        };
    }
    let game = store.get(
      "SELECT round,bullet,expires FROM roulette_state WHERE singleton=1",
    );
    const fresh = !game || game.expires <= now;
    if (fresh) game = { round: 0, bullet: newBullet(random, env), expires: 0 };
    const round = game.round + 1;
    let state = "click";
    if (round === game.bullet) state = "bang";
    else if (round >= ROUNDS) state = "empty";
    if (state === "click")
      store.run(
        `INSERT INTO roulette_state(singleton,round,bullet,expires) VALUES(1,?,?,?)
         ON CONFLICT(singleton) DO UPDATE SET round=excluded.round,
           bullet=excluded.bullet,expires=excluded.expires`,
        round,
        game.bullet,
        now + SESSION_MS,
      );
    else store.run("DELETE FROM roulette_state WHERE singleton=1");
    if (requestId) {
      store.run(
        "INSERT INTO roulette_pulls(request_id,state,round,fresh,at) VALUES(?,?,?,?,?)",
        requestId,
        state,
        round,
        fresh ? 1 : 0,
        now,
      );
      store.run("DELETE FROM roulette_pulls WHERE at<?", now - RECEIPT_MS);
    }
    return { state, round, fresh };
  });
}

// ---- Legado: tambor individual em memória (usado só sem banco) -------------
// Puxa o gatilho. Devolve { state, round } com state: "click" | "bang" | "empty".
function pull(chat, actor, { now = Date.now(), env = process.env, rand } = {}) {
  const random = rand || ((n) => crypto.randomInt(n));
  const id = key(chat, actor);
  let game = games.get(id);
  const fresh = !game || game.expires <= now;
  if (fresh) game = { bullet: newBullet(random, env), round: 0, expires: 0 };
  game.round++;
  game.expires = now + SESSION_MS;
  if (game.round === game.bullet) {
    games.delete(id);
    return { state: "bang", round: game.round, fresh };
  }
  if (game.round >= ROUNDS) {
    games.delete(id);
    return { state: "empty", round: game.round, fresh };
  }
  games.set(id, game);
  trim(games);
  return { state: "click", round: game.round, fresh };
}

function mute(chat, actor, now = Date.now()) {
  if (!mutes.has(chat)) mutes.set(chat, new Map());
  const until = now + MUTE_MS;
  mutes.get(chat).set(actor, until);
  trim(mutes, 1000);
  return until;
}

function hasMutes(chat, now = Date.now()) {
  const group = mutes.get(chat);
  if (!group) return false;
  for (const [actor, until] of group) if (until <= now) group.delete(actor);
  if (!group.size) mutes.delete(chat);
  return group.size > 0;
}

function isMuted(chat, actor, now = Date.now()) {
  return (mutes.get(chat)?.get(actor) || 0) > now;
}

function remaining(chat, actor, now = Date.now()) {
  return Math.max(0, (mutes.get(chat)?.get(actor) || 0) - now);
}

function reset() {
  games.clear();
  mutes.clear();
}

module.exports = {
  ROUNDS,
  MUTE_MS,
  pull,
  pullGlobal,
  migrate: ensureTables,
  mute,
  hasMutes,
  isMuted,
  remaining,
  reset,
};
