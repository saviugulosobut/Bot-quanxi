"use strict";
const { freshRoomCode } = require("./room-code");
const crypto = require("node:crypto");
const { RuleError } = require("../core/rule-error");
const { prepareOpen } = require("./party-cleanup");
const KIND = "batalhanaval",
  TIMEOUT = 20 * 60000;

function read(store, group, now) {
  const row = store.get(
    "SELECT * FROM party_sessions WHERE group_id=? AND kind=? AND expires>?",
    group,
    KIND,
    now,
  );
  return row && { ...row, game: JSON.parse(row.state) };
}
function save(store, row, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind=?",
    JSON.stringify(game),
    now + TIMEOUT,
    row.group_id,
    KIND,
  );
}
function view(row) {
  const g = row.game;
  if (g.phase === "joining") return { joining: true, count: g.players.length };
  return {
    done: g.phase === "finished",
    players: g.players,
    shots: g.shots,
    player: g.phase === "playing" ? g.players[g.turn] : undefined,
    winner: g.phase === "finished" ? g.winner : undefined,
    code: g.phase === "playing" ? row.code : undefined,
    last: g.last,
  };
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    prepareOpen(store, group, KIND, now);
    const old = read(store, group, now);
    if (old && old.game.phase !== "finished")
      throw new RuleError("já há uma batalha naval aberta neste grupo");
    if (old)
      store.run(
        "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
        group,
        KIND,
      );
    const code = freshRoomCode(store);
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      KIND,
      code,
      JSON.stringify({ host, players: [host], phase: "joining" }),
      now + TIMEOUT,
    );
  });
}
function join(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "joining")
      throw new RuleError("não há inscrição aberta");
    if (row.game.players.includes(user))
      throw new RuleError("você já está inscrito");
    if (row.game.players.length >= 2) throw new RuleError("a sala está cheia");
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
      throw new RuleError("não há batalha naval aguardando");
    const g = row.game;
    if (g.host !== host) throw new RuleError("apenas quem abriu pode iniciar");
    if (g.players.length !== 2)
      throw new RuleError("são necessárias duas pessoas");
    g.ships = g.players.map(() => {
      const cells = Array.from({ length: 25 }, (_, i) => i);
      for (let i = cells.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [cells[i], cells[j]] = [cells[j], cells[i]];
      }
      return cells.slice(0, 3);
    });
    g.shots = g.players.map(() => Array(25).fill(null));
    g.phase = "playing";
    g.turn = 0;
    g.last = null;
    save(store, row, g, now);
    return view(row);
  });
}
function status(store, group, now = Date.now()) {
  const row = read(store, group, now);
  if (!row) throw new RuleError("não há batalha naval ativa neste grupo");
  return view(row);
}
function privateBoard(store, actor, code, now = Date.now()) {
  if (!/^[a-f0-9]{12}$/.test(code || ""))
    throw new RuleError("código inválido");
  const row = store.get(
    "SELECT * FROM party_sessions WHERE kind=? AND code=? AND expires>?",
    KIND,
    code,
    now,
  );
  if (!row) throw new RuleError("partida não encontrada ou expirada");
  const game = JSON.parse(row.state),
    index = game.players.indexOf(actor);
  if (index < 0) throw new RuleError("você não participa desta partida");
  if (game.phase !== "playing")
    throw new RuleError("a partida não está em andamento");
  return {
    group: row.group_id,
    ships: game.ships[index],
    incoming: game.shots[1 - index],
  };
}
function attack(store, group, actor, coordinate, now = Date.now()) {
  const match = /^([a-e])([1-5])$/i.exec(String(coordinate || ""));
  if (!match) throw new RuleError("escolha uma coordenada de A1 a E5");
  const cell =
    (match[1].toUpperCase().charCodeAt(0) - 65) * 5 + Number(match[2]) - 1;
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "playing")
      throw new RuleError("não há batalha naval em andamento");
    const g = row.game,
      attacker = g.turn,
      defender = 1 - attacker;
    if (g.players[attacker] !== actor) throw new RuleError("aguarde seu turno");
    if (g.shots[attacker][cell] !== null)
      throw new RuleError("esta coordenada já foi atacada por você");
    const hit = g.ships[defender].includes(cell);
    g.shots[attacker][cell] = hit ? "hit" : "miss";
    g.last = { player: actor, coordinate: match[0].toUpperCase(), hit };
    if (g.shots[attacker].filter((x) => x === "hit").length === 3) {
      store.run(
        "INSERT INTO game_scores VALUES(?,?,3) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+3",
        group,
        actor,
      );
      store.run(
        "INSERT OR IGNORE INTO game_milestones VALUES(?,?,?)",
        actor,
        "batalhanaval",
        now,
      );
      row.game = {
        host: g.host,
        phase: "finished",
        players: g.players,
        shots: g.shots,
        last: g.last,
        winner: actor,
      };
    } else g.turn = defender;
    save(store, row, row.game, now);
    return view(row);
  });
}
function close(store, group, actor, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row) throw new RuleError("não há batalha naval ativa neste grupo");
    if (!row.game.players.includes(actor))
      throw new RuleError("apenas participantes podem encerrar a partida");
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
      group,
      KIND,
    );
    return row.game.phase === "finished";
  });
}
module.exports = {
  TIMEOUT,
  open,
  join,
  start,
  status,
  privateBoard,
  attack,
  close,
};
