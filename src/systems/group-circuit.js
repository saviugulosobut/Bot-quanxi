"use strict";
const { freshRoomCode } = require("./room-code");
const crypto = require("node:crypto");
const { RuleError } = require("../core/rule-error");
const { prepareOpen } = require("./party-cleanup");
const { TIMEOUT, WAIT, takeHost: transferHost } = require("./room-host");

const KIND = "circuito",
  SIZE = 5,
  MAX_MOVES = 20,
  MAX_PLAYERS = 8;

function read(store, group, now) {
  const row = store.get(
    "SELECT state FROM party_sessions WHERE group_id=? AND kind=? AND expires>?",
    group,
    KIND,
    now,
  );
  return row ? JSON.parse(row.state) : null;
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
function flip(lights, index) {
  for (const position of [(index + SIZE - 1) % SIZE, index, (index + 1) % SIZE])
    lights[position] = !lights[position];
}
function view(game) {
  if (game.phase === "joining")
    return { phase: "joining", count: game.players.length };
  if (game.phase === "finished") return { phase: "finished", ...game.result };
  return {
    phase: "playing",
    lights: [...game.lights],
    moves: game.moves,
    maxMoves: MAX_MOVES,
    player: game.players[game.turn],
  };
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    prepareOpen(store, group, KIND, now);
    const existing = read(store, group, now);
    if (existing && existing.phase !== "finished")
      throw new RuleError("já há um circuito aberto neste grupo");
    if (existing)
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
    if (game.players.length >= MAX_PLAYERS)
      throw new RuleError("a sala está cheia");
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
      throw new RuleError("não há circuito aguardando");
    if (game.host !== host)
      throw new RuleError("apenas o responsável atual pode iniciar");
    if (game.players.length < 2)
      throw new RuleError("são necessárias pelo menos duas pessoas");
    const order = Array.from({ length: SIZE }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    game.lights = Array(SIZE).fill(false);
    for (const position of order.slice(0, 3)) flip(game.lights, position);
    game.phase = "playing";
    game.turn = 0;
    game.turnStarted = now;
    game.moves = 0;
    game.acted = [];
    save(store, group, game, now);
    return view(game);
  });
}
function status(store, group, now = Date.now()) {
  const game = read(store, group, now);
  if (!game) throw new RuleError("não há circuito ativo neste grupo");
  return view(game);
}
function press(store, group, user, input, now = Date.now()) {
  if (!/^[1-5]$/.test(String(input || "")))
    throw new RuleError("escolha uma posição de 1 a 5");
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há circuito em andamento");
    if (game.players[game.turn] !== user)
      throw new RuleError("aguarde seu turno");
    flip(game.lights, Number(input) - 1);
    game.moves++;
    if (!game.acted.includes(user)) game.acted.push(user);
    const won = game.lights.every((lit) => !lit);
    if (won || game.moves >= MAX_MOVES) {
      if (won)
        for (const player of game.acted)
          store.run(
            "INSERT INTO game_scores VALUES(?,?,1) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+1",
            group,
            player,
          );
      const result = {
        won,
        moves: game.moves,
        contributors: won ? game.acted.length : 0,
      };
      save(store, group, { host: game.host, phase: "finished", result }, now);
      return { phase: "finished", ...result };
    }
    game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    save(store, group, game, now);
    return view(game);
  });
}
function skip(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há circuito em andamento");
    if (game.host !== host)
      throw new RuleError("apenas o responsável atual pode passar o turno");
    if (now - game.turnStarted < WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    save(store, group, game, now);
    return view(game);
  });
}
function takeHost(store, group, user, now = Date.now()) {
  return transferHost(store, group, user, KIND, now);
}
function close(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.host !== host)
      throw new RuleError("apenas o responsável atual pode encerrar");
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
      group,
      KIND,
    );
    return game.phase === "finished";
  });
}
module.exports = {
  SIZE,
  MAX_MOVES,
  MAX_PLAYERS,
  TIMEOUT,
  WAIT,
  open,
  join,
  start,
  status,
  press,
  skip,
  takeHost,
  close,
};
