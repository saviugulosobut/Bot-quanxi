"use strict";
const { RuleError } = require("../core/rule-error");
const { randomInt } = require("node:crypto");
const sessions = require("./game-sessions");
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
const won = (board, t) => WIN.some((row) => row.every((i) => board[i] === t));
function tictactoe(b, args, random) {
  const display = () =>
    [0, 3, 6]
      .map((offset) =>
        b
          .slice(offset, offset + 3)
          .map((x, i) => x || String(offset + i + 1))
          .join(" │ "),
      )
      .join("\n");
  if (!args.length) return { msg: display() };
  const n = Number(args[0]) - 1;
  if (args.length !== 1 || !Number.isInteger(n) || n < 0 || n > 8 || b[n])
    throw new RuleError("escolha uma casa livre de 1 a 9");
  b[n] = "X";
  if (won(b, "X"))
    return { msg: display() + "\n🏆 Você venceu!", finish: true, score: true };
  const empty = b.flatMap((x, i) => (x ? [] : [i]));
  if (!empty.length) return { msg: display() + "\nEmpate.", finish: true };
  const best = (t) =>
    empty.find((i) => {
      b[i] = t;
      const result = won(b, t);
      b[i] = null;
      return result;
    });
  b[best("O") ?? best("X") ?? empty[random(empty.length)]] = "O";
  if (won(b, "O")) return { msg: display() + "\nO bot venceu.", finish: true };
  if (b.every(Boolean)) return { msg: display() + "\nEmpate.", finish: true };
  return { msg: display() };
}
function memory(state, args) {
  const display = (reveal = []) =>
    state.cards
      .map((x, i) =>
        state.open.includes(i) || reveal.includes(i) ? x : String(i + 1),
      )
      .join(" │ ");
  if (!args.length) return { msg: display() };
  const [a, b] = args.map((x) => Number(x) - 1);
  if (
    args.length !== 2 ||
    a === b ||
    [a, b].some(
      (i) => !Number.isInteger(i) || i < 0 || i >= 8 || state.open.includes(i),
    )
  )
    throw new RuleError("selecione duas cartas fechadas diferentes, de 1 a 8");
  const match = state.cards[a] === state.cards[b];
  if (match) state.open.push(a, b);
  return {
    msg:
      display([a, b]) +
      "\n" +
      (match ? "Par encontrado!" : "Cartas diferentes. Tente de novo."),
    finish: state.open.length === 8,
    score: state.open.length === 8,
  };
}
function playGrid(
  store,
  chat,
  user,
  kind,
  args,
  random = randomInt,
  now = Date.now(),
) {
  return store.tx(() => {
    const serialized = sessions.read(store, chat, user, kind, now);
    if (!serialized) {
      sessions.cleanup(store, now);
      sessions.clearResult(store, chat, user, kind);
    }
    let state;
    if (serialized) state = JSON.parse(serialized);
    else if (kind === "velha") state = Array(9).fill(null);
    else {
      const cards = ["🗡️", "🌙", "🌑", "🔥", "🗡️", "🌙", "🌑", "🔥"];
      for (let i = cards.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      state = { cards, open: [] };
    }
    const result =
      kind === "velha" ? tictactoe(state, args, random) : memory(state, args);
    if (result.finish) {
      sessions.remove(store, chat, user, kind);
      if (result.score)
        store.run(
          "INSERT INTO game_scores VALUES(?,?,1) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+1",
          chat,
          user,
        );
      sessions.saveResult(store, chat, user, kind, result.msg, now);
    } else sessions.save(store, chat, user, kind, state, now);
    return result.msg;
  });
}
module.exports = { playGrid };
