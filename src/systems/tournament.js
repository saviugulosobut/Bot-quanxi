"use strict";
const { freshRoomCode } = require("./room-code");
const { RuleError } = require("../core/rule-error");
const { randomInt } = require("node:crypto");
const { TIMEOUT, WAIT: TURN_WAIT, takeHost } = require("./room-host");
const MIN = 4,
  MAX = 16;
const WIN = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
function state(store, group, now) {
  const row = store.get(
    "SELECT * FROM party_sessions WHERE group_id=? AND kind='torneio' AND expires>?",
    group,
    now,
  );
  return row ? { ...row, data: JSON.parse(row.state) } : null;
}
function save(store, row, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind=?",
    JSON.stringify(game),
    now + TIMEOUT,
    row.group_id,
    "torneio",
  );
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    require("./party-cleanup").prepareOpen(store, group, "torneio", now);
    const previous = state(store, group, now);
    if (previous && previous.data.phase !== "finished")
      throw new RuleError("já há um torneio aberto");
    if (previous)
      store.run(
        "DELETE FROM party_sessions WHERE group_id=? AND kind='torneio'",
        group,
      );
    const code = freshRoomCode(store);
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      "torneio",
      code,
      JSON.stringify({ host, players: [host], phase: "joining" }),
      now + TIMEOUT,
    );
  });
}
function status(store, group, now = Date.now()) {
  const row = state(store, group, now);
  if (!row) throw new RuleError("não há torneio ativo");
  const game = row.data;
  if (game.phase === "joining")
    return { joining: true, players: game.players.length };
  if (game.phase === "finished") return { champion: game.champion };
  return { match: game.match, round: game.round };
}
function join(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = state(store, group, now);
    if (!row || row.data.phase !== "joining")
      throw new RuleError("não há inscrição aberta");
    const g = row.data;
    if (g.players.includes(user)) throw new RuleError("você já está inscrito");
    if (g.players.length >= MAX) throw new RuleError("torneio cheio");
    g.players.push(user);
    save(store, row, g, now);
    return g.players.length;
  });
}
function nextMatch(g, now) {
  if (!g.queue.length) {
    if (g.winners.length === 1) return { champion: g.winners[0] };
    g.queue = g.winners;
    g.winners = [];
    g.round++;
  }
  if (g.queue.length === 1) {
    g.winners.push(g.queue.shift());
    return nextMatch(g, now);
  }
  g.match = {
    players: [g.queue.shift(), g.queue.shift()],
    board: Array(9).fill(null),
    next: 0,
    turnStarted: now,
  };
  return { match: g.match, round: g.round };
}
function start(store, group, host, now = Date.now(), random = randomInt) {
  return store.tx(() => {
    const row = state(store, group, now);
    if (!row || row.data.phase !== "joining")
      throw new RuleError("não há torneio aguardando");
    const g = row.data;
    if (g.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
      );
    if (g.players.length < MIN)
      throw new RuleError("são necessários pelo menos quatro jogadores");
    g.queue = [...g.players];
    for (let i = g.queue.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [g.queue[i], g.queue[j]] = [g.queue[j], g.queue[i]];
    }
    g.phase = "playing";
    g.winners = [];
    g.round = 1;
    const result = nextMatch(g, now);
    save(store, row, g, now);
    return result;
  });
}
function victory(store, group, row, game, winner, now) {
  game.winners.push(winner);
  game.match = null;
  const result = nextMatch(game, now);
  if (result.champion) {
    store.run(
      "INSERT INTO game_scores VALUES(?,?,5) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+excluded.points",
      group,
      result.champion,
    );
    save(
      store,
      row,
      { host: game.host, phase: "finished", champion: result.champion },
      now,
    );
  } else save(store, row, game, now);
  return result;
}
function play(store, group, user, position, now = Date.now()) {
  return store.tx(() => {
    const row = state(store, group, now);
    if (!row || row.data.phase !== "playing")
      throw new RuleError("não há partida de torneio");
    const g = row.data,
      m = g.match;
    if (m.players[m.next] !== user)
      throw new RuleError("aguarde seu turno nesta partida");
    if (
      !/^[1-9]$/.test(String(position || "")) ||
      m.board[Number(position) - 1]
    )
      throw new RuleError("escolha uma casa livre de 1 a 9");
    const mark = m.next ? "O" : "X";
    m.board[Number(position) - 1] = mark;
    if (WIN.some((line) => line.every((i) => m.board[i] === mark)))
      return {
        board: m.board,
        ...victory(store, group, row, g, user, now),
        winner: user,
      };
    if (m.board.every(Boolean)) {
      m.board = Array(9).fill(null);
      m.next = 1 - m.next;
      m.turnStarted = now;
      save(store, row, g, now);
      return { board: m.board, match: m, round: g.round, draw: true };
    }
    m.next = 1 - m.next;
    m.turnStarted = now;
    save(store, row, g, now);
    return { board: m.board, match: m, round: g.round };
  });
}
function forfeit(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = state(store, group, now);
    if (
      !row ||
      row.data.phase !== "playing" ||
      !row.data.match.players.includes(user)
    )
      throw new RuleError("você não participa da partida atual");
    const winner = row.data.match.players.find((id) => id !== user);
    return { winner, ...victory(store, group, row, row.data, winner, now) };
  });
}
function skip(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const row = state(store, group, now);
    if (!row || row.data.phase !== "playing")
      throw new RuleError("não há partida de torneio");
    const game = row.data,
      match = game.match;
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode passar o turno parado",
      );
    const started = Number.isFinite(match.turnStarted)
      ? match.turnStarted
      : row.expires - TIMEOUT;
    if (now - started < TURN_WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    const winner = match.players[1 - match.next];
    return { winner, ...victory(store, group, row, game, winner, now) };
  });
}
function close(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = state(store, group, now);
    if (!row || row.data.host !== user)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode encerrar",
      );
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind='torneio'",
      group,
    );
    return row.data.phase === "finished";
  });
}
module.exports = {
  open,
  join,
  start,
  status,
  play,
  forfeit,
  skip,
  close,
  takeHost: (store, group, user, now) =>
    takeHost(store, group, user, "torneio", now),
};
