"use strict";
const { freshRoomCode } = require("./room-code");
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const {
  TIMEOUT,
  WAIT: TURN_WAIT,
  takeHost: transferHost,
} = require("./room-host");
const MAX_PLAYERS = 8;
const QUESTIONS = [
  ["Quanto é 7 × 8?", ["54", "56", "58"], 1],
  ["Qual é a capital do Brasil?", ["Brasília", "Salvador", "Recife"], 0],
  [
    "Qual planeta é conhecido como planeta vermelho?",
    ["Marte", "Vênus", "Netuno"],
    0,
  ],
  [
    "Qual estrela está no centro do Sistema Solar?",
    ["Lua", "Sol", "Sírius"],
    1,
  ],
  ["Qual fórmula representa a água?", ["CO₂", "H₂O", "O₂"], 1],
  ["Quantos lados tem um hexágono?", ["Cinco", "Seis", "Oito"], 1],
  ["Quantas unidades há em uma dúzia?", ["Dez", "Doze", "Vinte"], 1],
  [
    "Qual é a língua oficial do Brasil?",
    ["Espanhol", "Francês", "Português"],
    2,
  ],
  ["Qual é o maior oceano da Terra?", ["Pacífico", "Índico", "Atlântico"], 0],
  ["Quanto é 9 × 9?", ["72", "81", "90"], 1],
  ["Qual é o satélite natural da Terra?", ["Lua", "Marte", "Sol"], 0],
  ["Qual símbolo químico representa o ouro?", ["Ag", "Au", "Fe"], 1],
  ["Quantos meses tem um ano?", ["Dez", "Doze", "Quatorze"], 1],
  ["Quanto é 15 + 27?", ["42", "32", "52"], 0],
  ["Quantos gramas há em um quilograma?", ["100", "1.000", "10.000"], 1],
  [
    "Como o cavalo se move no xadrez?",
    ["Em L", "Só em diagonal", "Uma casa na vertical"],
    0,
  ],
  ["Quantos graus tem um ângulo reto?", ["45", "90", "180"], 1],
  ["Qual destes animais é um mamífero?", ["Golfinho", "Sardinha", "Polvo"], 0],
  [
    "Qual linguagem é usada para estilizar páginas da web?",
    ["CSS", "SQL", "CSV"],
    0,
  ],
  ["Quantas horas há em dois dias?", ["24", "36", "48"], 2],
  ["Quanto é 12 × 12?", ["144", "124", "154"], 0],
  ["Quantos minutos há em uma hora e meia?", ["60", "90", "120"], 1],
  ["Quantos centímetros há em um metro?", ["10", "1.000", "100"], 2],
  ["Quanto é 25% de 200?", ["50", "25", "75"], 0],
  ["Quantos quilômetros correspondem a 5.000 metros?", ["50", "5", "500"], 1],
  ["Quanto é 2 elevado à quinta potência?", ["10", "25", "32"], 2],
  ["Quanto é 18 dividido por 3?", ["6", "5", "9"], 0],
  ["Quantos dias há em uma semana?", ["5", "7", "8"], 1],
  ["Quantas faces tem um cubo?", ["4", "8", "6"], 2],
  ["Qual número é primo?", ["13", "12", "15"], 0],
  ["Qual destes números é par?", ["17", "18", "19"], 1],
  ["Quanto é metade de três quartos?", ["2/3", "3/2", "3/8"], 2],
  ["Qual figura tem oito lados?", ["Octógono", "Pentágono", "Hexágono"], 0],
  ["Qual planeta está mais próximo do Sol?", ["Terra", "Mercúrio", "Marte"], 1],
  [
    "Qual destes animais é um mamífero capaz de voar?",
    ["Águia", "Borboleta", "Morcego"],
    2,
  ],
  [
    "Uma lagarta pode se transformar em qual animal?",
    ["Borboleta", "Aranha", "Formiga"],
    0,
  ],
  [
    "Qual órgão bombeia sangue pelo corpo?",
    ["Estômago", "Coração", "Pulmão"],
    1,
  ],
  [
    "Qual gás as plantas absorvem para a fotossíntese?",
    ["Hélio", "Neônio", "Dióxido de carbono"],
    2,
  ],
  ["Qual é a capital do Japão?", ["Tóquio", "Seul", "Hanói"], 0],
  [
    "Qual destes países fica na América do Sul?",
    ["Canadá", "Uruguai", "Índia"],
    1,
  ],
  [
    "Como se chama uma porção de terra cercada por água?",
    ["Vale", "Planície", "Ilha"],
    2,
  ],
  [
    "Qual instrumento mede a temperatura?",
    ["Termômetro", "Régua", "Balança"],
    0,
  ],
  [
    "Qual unidade é usada para medir frequência?",
    ["Metro", "Hertz", "Litro"],
    1,
  ],
  [
    "Quais são as cores primárias da luz?",
    [
      "Amarelo, preto e branco",
      "Rosa, laranja e cinza",
      "Vermelho, verde e azul",
    ],
    2,
  ],
  ["Qual instrumento possui teclas?", ["Piano", "Tambor", "Triângulo"], 0],
  ["Qual é o plural de papel?", ["Papeus", "Papéis", "Papéus"], 1],
  ["Qual palavra é sinônimo de veloz?", ["Lento", "Parado", "Rápido"], 2],
  [
    "Qual palavra é antônimo de silencioso?",
    ["Barulhento", "Calmo", "Quieto"],
    0,
  ],
  [
    "Qual é o primeiro mês do calendário gregoriano?",
    ["Junho", "Janeiro", "Dezembro"],
    1,
  ],
  [
    "Qual sistema numérico usa apenas os algarismos 0 e 1?",
    ["Decimal", "Romano", "Binário"],
    2,
  ],
];
function read(store, group, now) {
  const row = store.get(
    "SELECT * FROM party_sessions WHERE group_id=? AND kind='quizgrupo' AND expires>?",
    group,
    now,
  );
  return row && { ...row, game: JSON.parse(row.state) };
}
function save(store, group, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind='quizgrupo'",
    JSON.stringify(game),
    now + TIMEOUT,
    group,
  );
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    require("./party-cleanup").prepareOpen(store, group, "quizgrupo", now);
    const previous = read(store, group, now);
    if (previous && previous.game.phase !== "finished")
      throw new RuleError("já há um quiz de grupo aberto");
    if (previous)
      store.run(
        "DELETE FROM party_sessions WHERE group_id=? AND kind='quizgrupo'",
        group,
      );
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      "quizgrupo",
      freshRoomCode(store),
      JSON.stringify({ host, players: [host], phase: "joining" }),
      now + TIMEOUT,
    );
  });
}
function join(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "joining")
      throw new RuleError("não há quiz recebendo participantes");
    if (row.game.players.includes(user))
      throw new RuleError("você já está inscrito");
    if (row.game.players.length >= MAX_PLAYERS)
      throw new RuleError("o quiz está cheio");
    row.game.players.push(user);
    save(store, group, row.game, now);
    return row.game.players.length;
  });
}
function current(game) {
  const question = QUESTIONS[game.questions[game.cursor]];
  return {
    player: game.players[game.cursor % game.players.length],
    number: game.cursor + 1,
    total: game.questions.length,
    question: question[0],
    options: [...question[1]],
  };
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
      throw new RuleError("não há quiz aguardando");
    const game = row.game;
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
      );
    if (game.players.length < 2)
      throw new RuleError("o quiz precisa de ao menos duas pessoas");
    const order = QUESTIONS.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    game.questions = order.slice(0, game.players.length * 2);
    game.cursor = 0;
    game.scores = Object.fromEntries(game.players.map((id) => [id, 0]));
    game.phase = "playing";
    game.turnStarted = now;
    save(store, group, game, now);
    return current(game);
  });
}
function status(store, group, now = Date.now()) {
  const row = read(store, group, now);
  if (!row) throw new RuleError("não há quiz ativo");
  if (row.game.phase === "finished")
    return { done: true, rankings: row.game.rankings };
  return row.game.phase === "joining"
    ? { joining: true, players: row.game.players.length }
    : current(row.game);
}
function takeHost(store, group, user, now = Date.now()) {
  return transferHost(store, group, user, "quizgrupo", now);
}
function advance(store, group, game, now) {
  game.cursor++;
  if (game.cursor < game.questions.length) {
    game.turnStarted = now;
    save(store, group, game, now);
    return { next: current(game) };
  }
  const rankings = game.players
    .map((id) => ({ id, points: game.scores[id] }))
    .sort((a, b) => b.points - a.points);
  for (const { id, points } of rankings)
    if (points)
      store.run(
        "INSERT INTO game_scores VALUES(?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+excluded.points",
        group,
        id,
        points,
      );
  save(store, group, { host: game.host, phase: "finished", rankings }, now);
  return { done: true, rankings };
}
function answer(store, group, user, value, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "playing")
      throw new RuleError("não há quiz em andamento");
    const game = row.game;
    if (game.players[game.cursor % game.players.length] !== user)
      throw new RuleError("aguarde seu turno");
    if (!/^[1-3]$/.test(String(value || "")))
      throw new RuleError("escolha 1, 2 ou 3");
    const question = QUESTIONS[game.questions[game.cursor]];
    const correct = Number(value) - 1 === question[2];
    if (correct) game.scores[user]++;
    return {
      correct,
      solution: question[1][question[2]],
      ...advance(store, group, game, now),
    };
  });
}
function skip(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "playing")
      throw new RuleError("não há quiz em andamento");
    const game = row.game;
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode passar um turno parado",
      );
    if (now - (game.turnStarted ?? row.expires - TIMEOUT) < TURN_WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    const question = QUESTIONS[game.questions[game.cursor]];
    return {
      skipped: true,
      solution: question[1][question[2]],
      ...advance(store, group, game, now),
    };
  });
}
function close(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode encerrar",
      );
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind='quizgrupo'",
      group,
    );
    return row.game.phase === "finished";
  });
}
module.exports = {
  open,
  join,
  start,
  status,
  takeHost,
  answer,
  skip,
  close,
  QUESTIONS,
  TIMEOUT,
  TURN_WAIT,
};
