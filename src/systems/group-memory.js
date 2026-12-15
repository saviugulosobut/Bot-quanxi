"use strict";
const { freshRoomCode } = require("./room-code");
const crypto = require("node:crypto");
const { RuleError } = require("../core/rule-error");
const { prepareOpen } = require("./party-cleanup");
const {
  TIMEOUT,
  WAIT: TURN_WAIT,
  takeHost: transferHost,
} = require("./room-host");

const KIND = "memoriagrupo";
const SYMBOLS = ["🗡️", "🌙", "🔥", "🌸", "🔔", "🦊"];

function read(store, group, now) {
  const row = store.get(
    "SELECT state FROM party_sessions WHERE group_id=? AND kind=? AND expires>?",
    group,
    KIND,
    now,
  );
  return row && JSON.parse(row.state);
}
function save(store, group, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind=?",
    JSON.stringify(game),
    now + TIMEOUT,
    group,
    KIND,
  );
}
function view(game) {
  if (game.phase === "joining")
    return { joining: true, count: game.players.length };
  const result = {
    done: game.phase === "finished",
    board: game.cards.map((symbol, i) =>
      game.matched[i] ? symbol : String(i + 1),
    ),
    lastMove: game.lastMove,
  };
  if (result.done)
    result.rankings = game.players
      .map((id, i) => ({ id, points: game.scores[i] }))
      .sort((a, b) => b.points - a.points);
  else result.player = game.players[game.turn];
  return result;
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    prepareOpen(store, group, KIND, now);
    const previous = read(store, group, now);
    if (previous && previous.phase !== "finished")
      throw new RuleError("já há uma memória em grupo aberta");
    if (previous)
      store.run(
        "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
        group,
        KIND,
      );
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      KIND,
      freshRoomCode(store),
      JSON.stringify({ host, players: [host], phase: "joining" }),
      now + TIMEOUT,
    );
  });
}
function join(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "joining")
      throw new RuleError("não há inscrições abertas");
    if (game.players.includes(user))
      throw new RuleError("você já está inscrito");
    if (game.players.length >= 8) throw new RuleError("a sala está cheia");
    game.players.push(user);
    save(store, group, game, now);
    return game.players.length;
  });
}
function start(
  store,
  group,
  host,
  now = Date.now(),
  random = crypto.randomInt,
) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "joining")
      throw new RuleError("não há memória aguardando");
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
      );
    if (game.players.length < 2)
      throw new RuleError("são necessárias pelo menos duas pessoas");
    game.cards = [...SYMBOLS, ...SYMBOLS];
    for (let i = game.cards.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [game.cards[i], game.cards[j]] = [game.cards[j], game.cards[i]];
    }
    game.matched = Array(12).fill(false);
    game.scores = game.players.map(() => 0);
    game.turn = 0;
    game.turnStarted = now;
    game.phase = "playing";
    game.lastMove = null;
    save(store, group, game, now);
    return view(game);
  });
}
function status(store, group, now = Date.now()) {
  const game = read(store, group, now);
  if (!game) throw new RuleError("não há memória ativa neste grupo");
  return view(game);
}
function takeHost(store, group, user, now = Date.now()) {
  return transferHost(store, group, user, KIND, now);
}
function move(store, group, user, first, second, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há memória em andamento");
    if (game.players[game.turn] !== user)
      throw new RuleError("aguarde seu turno");
    if (
      ![first, second].every((x) => /^(?:[1-9]|1[0-2])$/.test(String(x || "")))
    )
      throw new RuleError("escolha duas posições diferentes de 1 a 12");
    const a = Number(first) - 1,
      b = Number(second) - 1;
    if (a === b || game.matched[a] || game.matched[b])
      throw new RuleError("escolha duas cartas fechadas diferentes");
    const match = game.cards[a] === game.cards[b];
    game.lastMove = {
      positions: [a + 1, b + 1],
      symbols: [game.cards[a], game.cards[b]],
      match,
    };
    if (match) {
      game.matched[a] = game.matched[b] = true;
      game.scores[game.turn]++;
    } else game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    if (game.matched.every(Boolean)) {
      for (let i = 0; i < game.players.length; i++)
        if (game.scores[i])
          store.run(
            "INSERT INTO game_scores VALUES(?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+excluded.points",
            group,
            game.players[i],
            game.scores[i],
          );
      game.phase = "finished";
    }
    save(store, group, game, now);
    return view(game);
  });
}
function skip(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há memória em andamento");
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode passar o turno",
      );
    if (now - game.turnStarted < TURN_WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    game.lastMove = null;
    save(store, group, game, now);
    return view(game);
  });
}
function close(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode encerrar",
      );
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
      group,
      KIND,
    );
    return game.phase === "finished";
  });
}
module.exports = {
  open,
  join,
  start,
  status,
  takeHost,
  move,
  skip,
  close,
  TIMEOUT,
  TURN_WAIT,
};
