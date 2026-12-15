"use strict";
const { freshRoomCode } = require("./room-code");
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const { TIMEOUT, takeHost } = require("./room-host");
const LIMIT = 10;
const DICTIONARY = Object.freeze({
  a: {
    animal: ["abelha", "anta", "arara", "andorinha", "águia"],
    fruta: ["abacate", "abacaxi", "acerola", "ameixa", "amora"],
    cor: ["amarelo", "azul", "anil", "âmbar"],
  },
  m: {
    animal: ["macaco", "morcego", "morsa", "mariposa", "minhoca"],
    fruta: ["maçã", "mamão", "manga", "melancia", "morango"],
    cor: ["marrom", "magenta", "mostarda"],
  },
  p: {
    animal: ["pato", "pinguim", "polvo", "pantera", "papagaio"],
    fruta: ["pera", "pêssego", "pitanga", "pinha"],
    cor: ["preto", "prata", "púrpura"],
  },
  b: {
    animal: ["baleia", "barata", "borboleta", "búfalo", "burro"],
    fruta: ["banana", "bacuri", "biribá", "bergamota", "butiá"],
    cor: ["branco", "bege", "bordô"],
  },
  c: {
    animal: ["cachorro", "cavalo", "coelho", "coruja", "capivara"],
    fruta: ["caju", "caqui", "carambola", "cereja", "coco"],
    cor: ["cinza", "ciano", "coral", "carmim"],
  },
  l: {
    animal: ["leão", "leopardo", "lobo", "lontra", "lhama"],
    fruta: ["laranja", "limão", "lima", "lichia", "longan"],
    cor: ["laranja", "lilás", "lima"],
  },
});
const categories = ["animal", "fruta", "cor"];
const fold = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
function read(store, group, now) {
  const row = store.get(
    "SELECT * FROM party_sessions WHERE group_id=? AND kind='stopgrupo' AND expires>?",
    group,
    now,
  );
  return row && { ...row, game: JSON.parse(row.state) };
}
function save(store, row, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind='stopgrupo'",
    JSON.stringify(game),
    now + TIMEOUT,
    row.group_id,
  );
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    require("./party-cleanup").prepareOpen(store, group, "stopgrupo", now);
    const previous = read(store, group, now);
    if (previous && previous.game.phase !== "finished")
      throw new RuleError("já há uma rodada aberta");
    if (previous)
      store.run(
        "DELETE FROM party_sessions WHERE group_id=? AND kind='stopgrupo'",
        group,
      );
    const code = freshRoomCode(store);
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      "stopgrupo",
      code,
      JSON.stringify({ host, players: [host], phase: "joining" }),
      now + TIMEOUT,
    );
  });
}
function status(store, group, now = Date.now()) {
  const row = read(store, group, now);
  if (!row) throw new RuleError("não há rodada de Stop ativa");
  const game = row.game;
  if (game.phase === "joining")
    return { phase: "joining", players: game.players.length };
  if (game.phase === "finished")
    return { phase: "finished", letter: game.letter, results: game.results };
  return {
    phase: "playing",
    code: row.code,
    letter: game.letter,
    players: game.players.length,
    received: Object.keys(game.answers).length,
  };
}
function join(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "joining")
      throw new RuleError("não há inscrições abertas");
    if (row.game.players.includes(user))
      throw new RuleError("você já está inscrito");
    if (row.game.players.length >= LIMIT)
      throw new RuleError("a rodada está cheia");
    row.game.players.push(user);
    save(store, row, row.game, now);
    return row.game.players.length;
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
    const row = read(store, group, now);
    if (!row || row.game.phase !== "joining")
      throw new RuleError("não há rodada aguardando");
    const game = row.game;
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
      );
    if (game.players.length < 2)
      throw new RuleError("são necessárias pelo menos duas pessoas");
    const letters = Object.keys(DICTIONARY);
    game.letter = letters[random(letters.length)];
    game.answers = {};
    game.phase = "playing";
    save(store, row, game, now);
    return {
      code: row.code,
      letter: game.letter,
      players: game.players.length,
    };
  });
}
function submit(store, user, code, words, now = Date.now()) {
  if (!/^[a-f0-9]{12}$/.test(code || ""))
    throw new RuleError("código inválido");
  if (!Array.isArray(words) || words.length !== 3)
    throw new RuleError("informe animal, fruta e cor");
  return store.tx(() => {
    const row = store.get(
      "SELECT * FROM party_sessions WHERE kind='stopgrupo' AND code=? AND expires>?",
      code,
      now,
    );
    if (!row) throw new RuleError("rodada inexistente ou expirada");
    const game = JSON.parse(row.state);
    if (game.phase !== "playing" || !game.players.includes(user))
      throw new RuleError("você não participa desta rodada");
    if (Object.hasOwn(game.answers, user))
      throw new RuleError("você já enviou suas respostas");
    const normalized = words.map(fold);
    for (let i = 0; i < categories.length; i++) {
      const accepted = DICTIONARY[game.letter][categories[i]].map(fold);
      if (!accepted.includes(normalized[i]))
        throw new RuleError(`palavra fora da lista de ${categories[i]}`);
    }
    game.answers[user] = normalized;
    save(store, row, game, now);
    return {
      remaining: game.players.length - Object.keys(game.answers).length,
    };
  });
}
// A private answer inherits a group's language only after the sender and code
// identify an active enrolled player. Never disclose the group itself.
function participantLanguage(store, user, code, now = Date.now()) {
  if (!/^[a-f0-9]{12}$/.test(code || "")) return null;
  const row = store.get(
    "SELECT group_id,state FROM party_sessions WHERE kind='stopgrupo' AND code=? AND expires>?",
    code,
    now,
  );
  if (!row) return null;
  const game = JSON.parse(row.state);
  if (game.phase !== "playing" || !game.players.includes(user)) return null;
  return store.setting(row.group_id, "group:language", "pt") === "en"
    ? "en"
    : "pt";
}
function finish(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "playing")
      throw new RuleError("não há rodada em andamento");
    const game = row.game,
      entries = Object.entries(game.answers);
    if (!game.players.includes(user))
      throw new RuleError("apenas participantes podem encerrar");
    if (entries.length < 2)
      throw new RuleError("aguarde ao menos duas respostas");
    if (entries.length < game.players.length && game.host !== user)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode encerrar antes de todas as respostas",
      );
    const results = entries
      .map(([id, words]) => ({
        id,
        words,
        points: words.reduce(
          (total, word, i) =>
            total +
            1 +
            (entries.filter(([, other]) => other[i] === word).length === 1
              ? 1
              : 0),
          0,
        ),
      }))
      .sort((a, b) => b.points - a.points);
    for (const { id, points } of results)
      store.run(
        "INSERT INTO game_scores VALUES(?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+excluded.points",
        group,
        id,
        points,
      );
    save(
      store,
      row,
      { host: game.host, phase: "finished", letter: game.letter, results },
      now,
    );
    return { letter: game.letter, results };
  });
}
function close(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.host !== user)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode cancelar",
      );
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind='stopgrupo'",
      group,
    );
    return row.game.phase === "finished";
  });
}
module.exports = {
  DICTIONARY,
  TIMEOUT,
  open,
  join,
  start,
  status,
  submit,
  participantLanguage,
  takeHost: (store, group, user, now) =>
    takeHost(store, group, user, "stopgrupo", now),
  finish,
  close,
};
