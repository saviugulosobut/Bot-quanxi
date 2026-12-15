"use strict";
const { freshRoomCode } = require("./room-code");
const { RuleError } = require("../core/rule-error");
const TIMEOUT = 20 * 60000;
const moves = new Set(["pedra", "papel", "tesoura"]);
const beats = { pedra: "tesoura", papel: "pedra", tesoura: "papel" };

function read(store, group, now) {
  const row = store.get(
    "SELECT * FROM party_sessions WHERE group_id=? AND kind='jokenpogrupo' AND expires>?",
    group,
    now,
  );
  return row && { ...row, game: JSON.parse(row.state) };
}
function save(store, row, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind='jokenpogrupo'",
    JSON.stringify(game),
    now + TIMEOUT,
    row.group_id,
  );
}
function open(store, group, host, guest, now = Date.now()) {
  if (
    !group?.endsWith("@g.us") ||
    !/^\d+@c\.us$/.test(host || "") ||
    !/^\d+@c\.us$/.test(guest || "") ||
    host === guest
  )
    throw new RuleError("escolha outra pessoa deste grupo");
  return store.tx(() => {
    if (store.protected(host) || store.protected(guest))
      throw new RuleError("QUANXI não participa da partida");
    require("./party-cleanup").prepareOpen(store, group, "jokenpogrupo", now);
    if (read(store, group, now))
      throw new RuleError("já há uma partida de jokenpô neste grupo");
    const code = freshRoomCode(store);
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      "jokenpogrupo",
      code,
      JSON.stringify({ host, guest, phase: "invited", choices: {} }),
      now + TIMEOUT,
    );
  });
}
function accept(store, group, actor, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row || row.game.phase !== "invited")
      throw new RuleError("não há convite aguardando aceite");
    if (store.protected(row.game.host) || store.protected(row.game.guest))
      throw new RuleError("QUANXI não participa da partida");
    if (row.game.guest !== actor)
      throw new RuleError("apenas a pessoa convidada pode aceitar");
    row.game.phase = "playing";
    save(store, row, row.game, now);
    return row.code;
  });
}
function submit(store, actor, code, choice, now = Date.now()) {
  if (!/^[a-f0-9]{12}$/.test(code || ""))
    throw new RuleError("código inválido");
  if (!moves.has(choice))
    throw new RuleError("escolha pedra, papel ou tesoura");
  return store.tx(() => {
    const row = store.get(
      "SELECT * FROM party_sessions WHERE kind='jokenpogrupo' AND code=? AND expires>?",
      code,
      now,
    );
    if (!row) throw new RuleError("partida não encontrada ou expirada");
    const game = JSON.parse(row.state);
    if (store.protected(game.host) || store.protected(game.guest))
      throw new RuleError("QUANXI não participa da partida");
    if (![game.host, game.guest].includes(actor))
      throw new RuleError("você não participa desta partida");
    if (game.phase !== "playing")
      throw new RuleError("a partida não está recebendo jogadas");
    if (Object.hasOwn(game.choices, actor))
      throw new RuleError("sua jogada já foi registrada");
    game.choices[actor] = choice;
    const complete =
      Object.hasOwn(game.choices, game.host) &&
      Object.hasOwn(game.choices, game.guest);
    if (complete) {
      const first = game.choices[game.host],
        second = game.choices[game.guest];
      game.winner =
        first === second
          ? null
          : beats[first] === second
            ? game.host
            : game.guest;
      game.phase = "finished";
      if (game.winner)
        store.run(
          "INSERT INTO game_scores VALUES(?,?,1) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+1",
          row.group_id,
          game.winner,
        );
    }
    save(store, row, game, now);
    return { complete, group: row.group_id };
  });
}
function status(store, group, now = Date.now()) {
  const row = read(store, group, now);
  if (!row) throw new RuleError("não há partida de jokenpô ativa neste grupo");
  const g = row.game;
  const result = { host: g.host, guest: g.guest, phase: g.phase };
  if (g.phase === "playing") {
    result.code = row.code;
    result.submitted = Object.keys(g.choices).length;
  }
  if (g.phase === "finished") {
    result.choices = [g.choices[g.host], g.choices[g.guest]];
    result.winner = g.winner;
  }
  return result;
}
function close(store, group, actor, now = Date.now()) {
  return store.tx(() => {
    const row = read(store, group, now);
    if (!row)
      throw new RuleError("não há partida de jokenpô ativa neste grupo");
    if (![row.game.host, row.game.guest].includes(actor))
      throw new RuleError("apenas os participantes podem encerrar a partida");
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind='jokenpogrupo'",
      group,
    );
    return row.game.phase;
  });
}
module.exports = { open, accept, submit, status, close, TIMEOUT };
