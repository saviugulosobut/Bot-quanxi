"use strict";
// Roleta-russa: 6 rodadas por partida, com chance de haver uma bala no tambor.
// Quem leva o tiro fica em silêncio por 5 minutos; a moderação apaga as
// mensagens dessa pessoa até o prazo acabar. O estado fica só em memória.
const crypto = require("node:crypto");

const ROUNDS = 6;
const MUTE_MS = 5 * 60 * 1000;
const SESSION_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 5000;

function bulletChance(env = process.env) {
  const value = Number(env.ROLETA_CHANCE);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : 0.5;
}

const games = new Map(); // "chat|pessoa" -> { bullet, round, expires }
const mutes = new Map(); // chat -> Map(pessoa -> expira)

const key = (chat, actor) => `${chat}|${actor}`;
function trim(map, limit = MAX_ENTRIES) {
  while (map.size > limit) map.delete(map.keys().next().value);
}

// Puxa o gatilho. Devolve { state, round } com state: "click" | "bang" | "empty".
function pull(chat, actor, { now = Date.now(), env = process.env, rand } = {}) {
  const random = rand || ((n) => crypto.randomInt(n));
  const id = key(chat, actor);
  let game = games.get(id);
  const fresh = !game || game.expires <= now;
  if (fresh) {
    const loaded = random(1000) < bulletChance(env) * 1000;
    game = { bullet: loaded ? 1 + random(ROUNDS) : 0, round: 0, expires: 0 };
  }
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
  mute,
  hasMutes,
  isMuted,
  remaining,
  reset,
};
