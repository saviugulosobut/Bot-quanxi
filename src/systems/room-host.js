"use strict";
const { RuleError } = require("../core/rule-error");

const TIMEOUT = 20 * 60000;
const WAIT = 2 * 60000;
const ROOMS = Object.freeze({
  bingo: { label: "bingo", article: "o", active: "ativo" },
  impostor: {
    label: "impostor",
    article: "o",
    active: "ativo",
    legacyVote: true,
  },
  quizgrupo: { label: "quiz", article: "o", active: "ativo", legacyTurn: true },
  memoriagrupo: { label: "memória", article: "a", active: "ativa" },
  forcagrupo: { label: "forca", article: "a", active: "ativa" },
  circuito: { label: "circuito", article: "o", active: "ativo" },
  stopgrupo: { label: "Stop", article: "o", active: "ativo" },
  torneio: {
    label: "torneio",
    article: "o",
    active: "ativo",
    legacyMatchTurn: true,
  },
  detetivegrupo: {
    label: "investigação",
    article: "a",
    active: "ativa",
    legacyTurn: "finite",
  },
  tribunal: {
    label: "tribunal",
    article: "o",
    active: "ativo",
    phases: ["joining", "arguments", "voting"],
    turnPhase: "arguments",
    legacyTurn: "finite",
  },
});

function takeHost(store, group, user, kind, now = Date.now()) {
  if (!Object.hasOwn(ROOMS, kind)) throw new RuleError("sala inválida");
  const room = ROOMS[kind];
  return store.tx(() => {
    const row = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id=? AND kind=? AND expires>?",
      group,
      kind,
      now,
    );
    if (!row) throw new RuleError(`não há ${room.label} ${room.active}`);
    const game = JSON.parse(row.state);
    if (!(room.phases || ["joining", "playing"]).includes(game.phase))
      throw new RuleError(`não há ${room.label} ${room.active}`);
    if (!Array.isArray(game.players)) throw new Error("invalid room players");
    if (!game.players.includes(user))
      throw new RuleError(
        `apenas participantes podem assumir ${room.article} ${room.label}`,
      );
    if (game.host === user) throw new RuleError("você já é responsável");
    // Every room mutation refreshes expires; reads leave the deadline alone.
    const remaining = row.expires - TIMEOUT + WAIT - now;
    if (remaining > 0)
      throw new RuleError(
        `aguarde ${Math.ceil(remaining / 1000)} segundo(s) de inatividade`,
      );
    // Old quizzes infer turn start from the deadline. Preserve it before the
    // deadline is extended so a long-idle turn can still be passed immediately.
    if (
      room.legacyTurn &&
      game.phase === (room.turnPhase || "playing") &&
      (room.legacyTurn === "finite"
        ? !Number.isFinite(game.turnStarted)
        : game.turnStarted == null)
    )
      game.turnStarted = row.expires - TIMEOUT;
    // Old tournaments infer the current match turn from the same deadline.
    if (room.legacyMatchTurn && game.phase === "playing") {
      if (!game.match || typeof game.match !== "object")
        throw new Error("invalid tournament match");
      if (!Number.isFinite(game.match.turnStarted))
        game.match.turnStarted = row.expires - TIMEOUT;
    }
    // Older impostor rooms infer their last vote time from the deadline.
    if (
      room.legacyVote &&
      game.phase === "playing" &&
      !Number.isFinite(game.lastVoteAt)
    )
      game.lastVoteAt = row.expires - TIMEOUT;
    game.host = user;
    store.run(
      "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind=?",
      JSON.stringify(game),
      now + TIMEOUT,
      group,
      kind,
    );
    return game.phase;
  });
}
module.exports = { TIMEOUT, WAIT, takeHost };
