"use strict";
const { freshRoomCode } = require("./room-code");
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const { TIMEOUT, WAIT, takeHost } = require("./room-host");
const MAX = 12;
const words = [
  ["biblioteca", "livraria"],
  ["espada", "adaga"],
  ["chuva", "neblina"],
  ["montanha", "colina"],
  ["trem", "metrô"],
  ["café", "chá"],
  ["teatro", "cinema"],
  ["lobo", "raposa"],
];
function read(store, group, kind, now = Date.now()) {
  const row = store.get(
    "SELECT * FROM party_sessions WHERE group_id=? AND kind=? AND expires>?",
    group,
    kind,
    now,
  );
  return row ? { ...row, game: JSON.parse(row.state) } : null;
}
function put(store, row, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind=?",
    JSON.stringify(game),
    now + TIMEOUT,
    row.group_id,
    row.kind,
  );
}
function award(store, group, players, points) {
  for (const id of players)
    store.run(
      "INSERT INTO game_scores VALUES(?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+excluded.points",
      group,
      id,
      points,
    );
}
function shuffle(pool, random = crypto.randomInt) {
  for (let i = pool.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}
function open(store, group, host, kind, now = Date.now()) {
  if (!["impostor", "bingo"].includes(kind))
    throw new RuleError("jogo inválido");
  return store.tx(() => {
    require("./party-cleanup").prepareOpen(store, group, kind, now);
    const previous = read(store, group, kind, now);
    if (previous && previous.game.phase !== "finished")
      throw new RuleError("já existe uma sala deste jogo");
    if (previous)
      store.run(
        "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
        group,
        kind,
      );
    const token = freshRoomCode(store),
      state = { host, players: [host], phase: "joining" };
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      kind,
      token,
      JSON.stringify(state),
      now + TIMEOUT,
    );
    return token;
  });
}
function status(store, group, kind, now = Date.now()) {
  if (!["impostor", "bingo"].includes(kind))
    throw new RuleError("escolha bingo ou impostor");
  const row = read(store, group, kind, now);
  if (!row) throw new RuleError("não há sala ativa deste jogo");
  const g = row.game;
  if (g.phase === "finished") return { phase: "finished", ...g.result };
  return {
    phase: g.phase,
    players: g.players.length,
    ...(kind === "impostor" ? { code: row.code } : {}),
    ...(g.phase === "playing"
      ? kind === "impostor"
        ? { votes: Object.keys(g.votes).length }
        : { drawn: [...g.drawn] }
      : {}),
  };
}
function join(store, group, user, kind, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, kind, now);
    if (!row || row.game.phase !== "joining")
      throw new RuleError("não há sala aberta para entrada");
    const g = row.game;
    if (g.players.includes(user)) throw new RuleError("você já está na sala");
    if (g.players.length >= MAX) throw new RuleError("sala cheia");
    g.players.push(user);
    put(store, row, g, now);
    return g.players.length;
  });
}
function start(
  store,
  group,
  host,
  kind,
  now = Date.now(),
  random = crypto.randomInt,
) {
  return store.tx(() => {
    const row = read(store, group, kind, now);
    if (!row || row.game.phase !== "joining")
      throw new RuleError("não há sala aguardando");
    const g = row.game;
    if (g.host !== host)
      throw new RuleError(
        kind === "bingo"
          ? "apenas o responsável atual pode iniciar"
          : "apenas o responsável atual, inicialmente quem abriu a sala, pode iniciar",
      );
    if (g.players.length < (kind === "impostor" ? 3 : 2))
      throw new RuleError("a sala precisa de mais participantes");
    g.phase = "playing";
    if (kind === "impostor") {
      g.impostor = g.players[random(g.players.length)];
      const pair = words[random(words.length)];
      g.word = pair[0];
      g.hint = pair[1];
      g.votes = {};
      g.lastVoteAt = now;
    } else {
      g.cards = {};
      for (const player of g.players)
        g.cards[player] = shuffle(
          Array.from({ length: 30 }, (_, i) => i + 1),
          random,
        ).slice(0, 9);
      g.drawn = [];
    }
    put(store, row, g, now);
    return { code: row.code, count: g.players.length };
  });
}
function role(store, user, token, now = Date.now()) {
  if (!/^[a-f0-9]{12}$/.test(token || ""))
    throw new RuleError("código de sala inválido");
  const row = store.get(
    "SELECT * FROM party_sessions WHERE kind='impostor' AND code=? AND expires>?",
    token,
    now,
  );
  if (!row) throw new RuleError("sala expirada ou inexistente");
  const g = JSON.parse(row.state);
  if (g.phase !== "playing" || !g.players.includes(user))
    throw new RuleError("você não participa desta partida");
  return g.impostor === user
    ? { role: "impostor", word: g.hint }
    : { role: "equipe", word: g.word };
}
function settleVote(store, row, g, now, partial = false) {
  const tally = new Map(g.players.map((p) => [p, 0]));
  for (const id of Object.values(g.votes)) tally.set(id, tally.get(id) + 1);
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]),
    caught = ranked[0][1] > ranked[1][1] && ranked[0][0] === g.impostor;
  const winners = caught
    ? g.players.filter((x) => x !== g.impostor)
    : [g.impostor];
  const rewarded = partial
    ? winners.filter((id) => Object.hasOwn(g.votes, id))
    : winners;
  award(store, row.group_id, rewarded, 1);
  const result = partial
    ? {
        caught,
        word: g.word,
        partial: true,
        voters: Object.keys(g.votes).length,
        total: g.players.length,
        rewarded: rewarded.length,
      }
    : { caught, word: g.word };
  put(store, row, { host: g.host, phase: "finished", result }, now);
  return { done: true, ...result };
}
function vote(store, group, user, target, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, "impostor", now);
    if (!row || row.game.phase !== "playing")
      throw new RuleError("não há votação ativa");
    const g = row.game;
    if (
      !g.players.includes(user) ||
      !g.players.includes(target) ||
      user === target
    )
      throw new RuleError("voto inválido");
    if (g.votes[user]) throw new RuleError("você já votou nesta rodada");
    g.votes[user] = target;
    g.lastVoteAt = now;
    if (Object.keys(g.votes).length < g.players.length) {
      put(store, row, g, now);
      return {
        done: false,
        remaining: g.players.length - Object.keys(g.votes).length,
      };
    }
    return settleVote(store, row, g, now);
  });
}
function finishImpostor(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, "impostor", now);
    if (!row || row.game.phase !== "playing")
      throw new RuleError("não há votação ativa");
    const game = row.game;
    if (game.host !== user)
      throw new RuleError(
        "apenas o responsável atual pode finalizar a votação",
      );
    const votes = Object.keys(game.votes).length;
    const minimum = Math.max(3, Math.ceil((game.players.length * 2) / 3));
    if (votes < minimum)
      throw new RuleError(`são necessários pelo menos ${minimum} votos`);
    const lastVoteAt = Number.isFinite(game.lastVoteAt)
      ? game.lastVoteAt
      : row.expires - TIMEOUT;
    if (now - lastVoteAt < WAIT)
      throw new RuleError("aguarde dois minutos desde o último voto");
    return settleVote(store, row, game, now, true);
  });
}
function card(store, group, user, now = Date.now()) {
  const row = read(store, group, "bingo", now);
  if (!row || row.game.phase !== "playing" || !row.game.cards[user])
    throw new RuleError("você não está no bingo");
  return { numbers: row.game.cards[user], drawn: row.game.drawn };
}
function takeBingoHost(store, group, user, now = Date.now()) {
  return takeHost(store, group, user, "bingo", now);
}
function takeImpostorHost(store, group, user, now = Date.now()) {
  return takeHost(store, group, user, "impostor", now);
}
function draw(store, group, host, now = Date.now(), random = crypto.randomInt) {
  return store.tx(() => {
    const row = read(store, group, "bingo", now);
    if (!row || row.game.phase !== "playing")
      throw new RuleError("não há bingo ativo");
    const g = row.game;
    if (g.host !== host)
      throw new RuleError("apenas o responsável atual pode sortear");
    const available = Array.from({ length: 30 }, (_, i) => i + 1).filter(
      (n) => !g.drawn.includes(n),
    );
    if (!available.length)
      throw new RuleError("todos os números já foram sorteados");
    const number = available[random(available.length)];
    g.drawn.push(number);
    put(store, row, g, now);
    return number;
  });
}
function bingo(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, "bingo", now);
    if (!row || row.game.phase !== "playing" || !row.game.cards[user])
      throw new RuleError("você não está no bingo");
    const g = row.game;
    if (!g.cards[user].every((n) => g.drawn.includes(n)))
      throw new RuleError("sua cartela ainda não está completa");
    award(store, group, [user], 3);
    put(
      store,
      row,
      { host: g.host, phase: "finished", result: { winner: user } },
      now,
    );
    return true;
  });
}
function close(store, group, user, kind, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, kind, now);
    if (!row || row.game.host !== user)
      throw new RuleError(
        kind === "bingo"
          ? "apenas o responsável atual, inicialmente quem abriu a sala, pode encerrar o bingo"
          : "apenas o responsável atual, inicialmente quem abriu a sala, pode encerrá-la",
      );
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
      group,
      kind,
    );
    return row.game.phase === "finished";
  });
}
module.exports = {
  open,
  join,
  start,
  status,
  role,
  vote,
  finishImpostor,
  card,
  takeBingoHost,
  takeImpostorHost,
  draw,
  bingo,
  close,
};
