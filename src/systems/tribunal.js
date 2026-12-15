"use strict";
const { freshRoomCode } = require("./room-code");
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const { prepareOpen } = require("./party-cleanup");
const {
  TIMEOUT,
  WAIT: TURN_WAIT,
  takeHost: transferHost,
} = require("./room-host");
const KIND = "tribunal",
  LIMIT = 12;
const CASES = Object.freeze([
  {
    title: "O bolo de papel",
    scene:
      "Na peça da estação, a raposa de papel pegou o bolo cenográfico antes do ensaio. O bolo continua intacto. O tribunal decide o próximo ato.",
    options: ["Devolver ao palco", "Dividir no fim do ensaio"],
    endings: [
      "A raposa devolve o bolo ao palco e recebe uma fatia cenográfica depois.",
      "O elenco guarda o bolo e combina uma divisão depois do ensaio.",
    ],
    tie: "O elenco guarda o bolo até a próxima reunião.",
  },
  {
    title: "A lanterna emprestada",
    scene:
      "Um robô fictício levou a lanterna do jardim para iluminar um ensaio, sem avisar a equipe. A lanterna foi encontrada funcionando.",
    options: ["Devolver agora", "Terminar o ensaio e devolver"],
    endings: [
      "A lanterna volta ao jardim e o ensaio usa a luz da janela.",
      "O ensaio termina com a lanterna e a equipe a devolve em seguida.",
    ],
    tie: "As duas equipes combinam um horário para compartilhar a lanterna.",
  },
  {
    title: "O sino adiantado",
    scene:
      "Um relógio de brinquedo tocou o sino antes do intervalo e surpreendeu o elenco de papel. Ninguém se machucou.",
    options: ["Ajustar o relógio", "Manter como aviso de ensaio"],
    endings: [
      "O relógio é ajustado e o intervalo volta ao horário combinado.",
      "O sinal antecipado vira aviso e o intervalo continua no horário normal.",
    ],
    tie: "O elenco testa as duas ideias em ensaios diferentes.",
  },
  {
    title: "O mapa dobrado",
    scene:
      "A cartógrafa fictícia dobrou o mapa cenográfico para protegê-lo da chuva. O diretor queria mantê-lo aberto na parede.",
    options: ["Guardar em pasta", "Expor sob cobertura"],
    endings: [
      "O mapa vai para uma pasta e uma cópia fica na parede.",
      "O mapa fica exposto sob uma cobertura transparente.",
    ],
    tie: "Uma cópia fica exposta enquanto a equipe decide o destino do original.",
  },
  {
    title: "O banco da praça",
    scene:
      "Dois personagens de papel querem usar o único banco cenográfico: uma jardineira e um músico. O próximo ato precisa dos dois.",
    options: ["Turnos alternados", "Construir outro banco"],
    endings: [
      "Jardineira e músico usam o banco em turnos durante o ato.",
      "O elenco constrói outro banco com papelão reutilizado.",
    ],
    tie: "Os personagens dividem o banco enquanto preparam uma solução.",
  },
]);
function read(store, group, now) {
  const row = store.get(
    "SELECT * FROM party_sessions WHERE group_id=? AND kind=? AND expires>?",
    group,
    KIND,
    now,
  );
  return row && { ...row, game: JSON.parse(row.state) };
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
    return { joining: true, players: game.players.length };
  if (game.phase === "finished") return game.result;
  const item = CASES[game.caseIndex];
  if (!item) throw new RuleError("caso indisponível");
  return {
    joining: false,
    phase: game.phase,
    title: item.title,
    scene: item.scene,
    options: item.options,
    players: game.players.length,
    statements: game.statements,
    skipped: game.skipped,
    player: game.phase === "arguments" ? game.players[game.turn] : null,
    votes: Object.keys(game.votes).length,
  };
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    prepareOpen(store, group, KIND, now);
    const previous = read(store, group, now);
    if (previous && previous.game.phase !== "finished")
      throw new RuleError("já há um tribunal aberto");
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
    const row = read(store, group, now);
    if (!row || row.game.phase !== "joining")
      throw new RuleError("não há tribunal recebendo participantes");
    const g = row.game;
    if (g.players.includes(user)) throw new RuleError("você já está inscrito");
    if (g.players.length >= LIMIT) throw new RuleError("o tribunal está cheio");
    g.players.push(user);
    save(store, group, g, now);
    return g.players.length;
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
      throw new RuleError("não há tribunal aguardando");
    const g = row.game;
    if (g.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
      );
    if (g.players.length < 3)
      throw new RuleError("o tribunal precisa de pelo menos três pessoas");
    Object.assign(g, {
      phase: "arguments",
      caseIndex: random(CASES.length),
      turn: 0,
      turnStarted: now,
      statements: 0,
      skipped: 0,
      votes: {},
    });
    const state = view(g);
    save(store, group, g, now);
    return state;
  });
}
function status(store, group, now = Date.now()) {
  const row = read(store, group, now);
  if (!row) throw new RuleError("não há tribunal ativo");
  return view(row.game);
}
function takeHost(store, group, user, now = Date.now()) {
  return transferHost(store, group, user, KIND, now);
}
function advance(g, now) {
  g.turn++;
  if (g.turn >= g.players.length) g.phase = "voting";
  else g.turnStarted = now;
}
function speak(store, group, user, text, now = Date.now()) {
  if (typeof text !== "string" || !text.trim() || text.length > 200)
    throw new RuleError("envie uma fala de até 200 caracteres");
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "arguments")
      throw new RuleError("não há rodada de falas");
    const g = row.game;
    if (g.players[g.turn] !== user) throw new RuleError("aguarde seu turno");
    g.statements++;
    advance(g, now);
    const state = view(g);
    save(store, group, g, now);
    return state;
  });
}
function skip(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "arguments")
      throw new RuleError("não há rodada de falas");
    const g = row.game;
    if (g.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode passar um turno parado",
      );
    const started = Number.isFinite(g.turnStarted)
      ? g.turnStarted
      : row.expires - TIMEOUT;
    if (now - started < TURN_WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    g.skipped++;
    advance(g, now);
    const state = view(g);
    save(store, group, g, now);
    return state;
  });
}
function conclude(store, group, game, now) {
  const item = CASES[game.caseIndex];
  const votes = Object.values(game.votes);
  const counts = [
    votes.filter((x) => x === 1).length,
    votes.filter((x) => x === 2).length,
  ];
  const winner = counts[0] === counts[1] ? 0 : counts[0] > counts[1] ? 1 : 2;
  const result = {
    done: true,
    title: item.title,
    options: item.options,
    counts,
    winner,
    ending: winner ? item.endings[winner - 1] : item.tie,
    voters: votes.length,
    total: game.players.length,
  };
  save(store, group, { host: game.host, phase: "finished", result }, now);
  return result;
}
function vote(store, group, user, choice, now = Date.now()) {
  if (!/^[12]$/.test(String(choice || "")))
    throw new RuleError("escolha 1 ou 2");
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "voting")
      throw new RuleError("a votação ainda não está aberta");
    const g = row.game;
    if (!g.players.includes(user))
      throw new RuleError("apenas participantes podem votar");
    if (Object.hasOwn(g.votes, user)) throw new RuleError("você já votou");
    g.votes[user] = Number(choice);
    if (Object.keys(g.votes).length === g.players.length)
      return conclude(store, group, g, now);
    const state = view(g);
    save(store, group, g, now);
    return state;
  });
}
function finish(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "voting")
      throw new RuleError("não há votação aberta");
    if (row.game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode finalizar antes de todos votarem",
      );
    if (Object.keys(row.game.votes).length < 2)
      throw new RuleError("aguarde ao menos dois votos");
    return conclude(store, group, row.game, now);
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
      "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
      group,
      KIND,
    );
    return row.game.phase === "finished";
  });
}
module.exports = {
  CASES,
  TIMEOUT,
  TURN_WAIT,
  open,
  join,
  start,
  status,
  takeHost,
  speak,
  skip,
  vote,
  finish,
  close,
};
