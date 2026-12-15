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

const KIND = "forcagrupo";
const WORDS = Object.freeze([
  ["lâmina", "equipamento"],
  ["névoa", "clima"],
  ["sino", "objeto"],
  ["coragem", "qualidade"],
  ["bússola", "objeto"],
  ["vigília", "atividade"],
  ["horizonte", "lugar"],
  ["sombra", "fenômeno"],
  ["guardião", "personagem"],
  ["fortaleza", "lugar"],
  ["mistério", "acontecimento"],
  ["relâmpago", "fenômeno"],
  ["aventura", "acontecimento"],
  ["floresta", "lugar"],
  ["memória", "qualidade"],
  ["silêncio", "fenômeno"],
  ["aliança", "objeto"],
  ["jardim", "lugar"],
  ["máscara", "equipamento"],
  ["patrulha", "atividade"],
  ["lanterna", "objeto"],
  ["armazém", "lugar"],
  ["caminho", "lugar"],
  ["estrada", "lugar"],
  ["refúgio", "lugar"],
  ["criatura", "personagem"],
  ["caçadora", "personagem"],
  ["ventania", "fenômeno"],
  ["espelho", "objeto"],
  ["raposa", "animal"],
  ["farol", "lugar"],
  ["cidade", "lugar"],
  ["corredor", "lugar"],
  ["constelação", "céu"],
  ["tormenta", "fenômeno"],
  ["caderno", "objeto"],
  ["labirinto", "lugar"],
  ["maré", "fenômeno"],
  ["caravana", "grupo"],
  ["enigma", "acontecimento"],
]);
const fold = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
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
  const done = game.phase === "finished";
  return {
    done,
    won: done ? game.won : undefined,
    hint: game.hint,
    word: Array.from(game.word)
      .map((letter) =>
        done || game.guesses.includes(fold(letter)) ? letter : "_",
      )
      .join(" "),
    guesses: [...game.guesses],
    mistakes: game.mistakes,
    lastGuess: game.lastGuess,
    ...(done
      ? {
          winners: game.won
            ? game.players.filter((_, i) => game.contributed[i])
            : [],
        }
      : { player: game.players[game.turn] }),
  };
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    prepareOpen(store, group, KIND, now);
    const previous = read(store, group, now);
    if (previous && previous.phase !== "finished")
      throw new RuleError("já há uma forca em grupo aberta");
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
      throw new RuleError("não há forca aguardando");
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
      );
    if (game.players.length < 2)
      throw new RuleError("são necessárias pelo menos duas pessoas");
    [game.word, game.hint] = WORDS[random(WORDS.length)];
    game.guesses = [];
    game.contributed = game.players.map(() => false);
    game.mistakes = 0;
    game.turn = 0;
    game.turnStarted = now;
    game.lastGuess = null;
    game.phase = "playing";
    save(store, group, game, now);
    return view(game);
  });
}
function status(store, group, now = Date.now()) {
  const game = read(store, group, now);
  if (!game) throw new RuleError("não há forca ativa neste grupo");
  return view(game);
}
function takeHost(store, group, user, now = Date.now()) {
  return transferHost(store, group, user, KIND, now);
}
function guess(store, group, user, input, now = Date.now()) {
  if (typeof input !== "string" || !/^[a-z]$/.test(fold(input)))
    throw new RuleError("escolha uma única letra");
  const letter = fold(input);
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há forca em andamento");
    if (game.players[game.turn] !== user)
      throw new RuleError("aguarde seu turno");
    if (game.guesses.includes(letter))
      throw new RuleError("essa letra já foi usada");
    game.guesses.push(letter);
    const correct = fold(game.word).includes(letter);
    if (correct) game.contributed[game.turn] = true;
    else game.mistakes++;
    game.lastGuess = { letter, correct };
    const won = Array.from(game.word).every((x) =>
      game.guesses.includes(fold(x)),
    );
    if (won || game.mistakes >= 6) {
      game.phase = "finished";
      game.won = won;
      if (won)
        for (let i = 0; i < game.players.length; i++)
          if (game.contributed[i])
            store.run(
              "INSERT INTO game_scores VALUES(?,?,1) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+1",
              group,
              game.players[i],
            );
    } else {
      game.turn = (game.turn + 1) % game.players.length;
      game.turnStarted = now;
    }
    save(store, group, game, now);
    return view(game);
  });
}
function skip(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há forca em andamento");
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode passar o turno",
      );
    if (now - game.turnStarted < TURN_WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    game.lastGuess = null;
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
  guess,
  skip,
  close,
  WORDS,
  TIMEOUT,
  TURN_WAIT,
};
