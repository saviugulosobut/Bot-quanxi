"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const game = require("../systems/tournament");
const englishErrors = new Map([
  ["já há um torneio aberto", "a tournament is already open"],
  ["não há torneio ativo", "there is no active tournament"],
  ["não há inscrição aberta", "registration is not open"],
  ["você já está inscrito", "you are already registered"],
  ["torneio cheio", "the tournament is full"],
  ["não há torneio aguardando", "no tournament is waiting to start"],
  [
    "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
    "only the current host can start",
  ],
  [
    "são necessários pelo menos quatro jogadores",
    "at least four players are required",
  ],
  ["não há partida de torneio", "there is no tournament match in progress"],
  ["aguarde seu turno nesta partida", "wait for your turn in this match"],
  ["escolha uma casa livre de 1 a 9", "choose an empty square from 1 to 9"],
  [
    "você não participa da partida atual",
    "you are not playing the current match",
  ],
  [
    "apenas o responsável atual, inicialmente quem abriu, pode passar o turno parado",
    "only the current host can skip an idle turn",
  ],
  [
    "aguarde dois minutos desde o início deste turno",
    "wait two minutes from the start of this turn",
  ],
  [
    "apenas o responsável atual, inicialmente quem abriu, pode encerrar",
    "only the current host can close the tournament",
  ],
  [
    "apenas participantes podem assumir o torneio",
    "only registered players can take over the tournament",
  ],
  ["você já é responsável", "you are already the host"],
]);
async function summary(c, out) {
  const { publicGroupMembers } = require("../core/privacy");
  const english = c.language === "en";
  if (out.champion) {
    const [champion] = await publicGroupMembers(
      c,
      [out.champion],
      english ? "Champion" : "Campeão",
    );
    return {
      text: english
        ? `🏆 Tournament complete. ${champion.label} earned 5 points. The arena remembers the victory.`
        : `🏆 Torneio encerrado. ${champion.label} conquistou 5 pontos. A arena guarda a vitória.`,
      mentions: champion.mention ? [champion.mention] : [],
    };
  }
  const match = out.match,
    board = match.board;
  const players = (await publicGroupMembers(c, match.players)).map(
    (player, i) =>
      player.mention
        ? player
        : {
            ...player,
            label: `${english ? "Player" : "Jogador"} ${i ? "O" : "X"}`,
          },
  );
  const grid = [0, 3, 6]
    .map((i) =>
      board
        .slice(i, i + 3)
        .map((v, j) => v || i + j + 1)
        .join(" │ "),
    )
    .join("\n");
  return {
    text: english
      ? `⚔️ Round ${out.round} · ${players[0].label} (X) × ${players[1].label} (O)\n${out.draw ? "Draw: board reset.\n" : ""}${grid}\nTurn: ${players[match.next].label}. Use !jogartorneio 1 to 9. After two minutes without a move, the host can use !passartorneio: the match is awarded to the opponent. After two minutes without changes, another registered player can use !assumirtorneio.`
      : `⚔️ Rodada ${out.round} · ${players[0].label} (X) × ${players[1].label} (O)\n${out.draw ? "Empate: tabuleiro reiniciado.\n" : ""}${grid}\nTurno: ${players[match.next].label}. Use !jogartorneio 1 a 9. Após dois minutos sem jogada, o responsável pode usar !passartorneio: a partida será concedida ao adversário. Após dois minutos sem alterações, outra pessoa inscrita pode usar !assumirtorneio.`,
    mentions: players.map((player) => player.mention).filter(Boolean),
  };
}
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowReply(e);
      rethrowUnexpected(e);
      const wait = /^aguarde (\d+) segundo\(s\) de inatividade$/.exec(
        e.message,
      );
      const message =
        c.language === "en"
          ? wait
            ? `wait ${wait[1]} second(s) of inactivity`
            : englishErrors.get(e.message) || "this action is unavailable"
          : e.message;
      return "⚠️ " + message + ".";
    }
  };
  const send = async (c, out, intro = "") => {
    const x = await summary(c, out);
    await reply(
      c.message,
      intro +
        x.text
          .replace("!jogartorneio", c.prefix + "jogartorneio")
          .replace("!passartorneio", c.prefix + "passartorneio")
          .replace("!assumirtorneio", c.prefix + "assumirtorneio"),
      undefined,
      { mentions: x.mentions },
    );
  };
  add({
    name: "torneio",
    description: "Abre inscrições para torneio eliminatório de jogo da velha",
    run: wrap(async (c) => {
      game.open(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? `⚔️ Registration open: ${c.prefix}entrartorneio. Four to 16 players are needed; the host uses ${c.prefix}iniciartorneio. After two minutes without changes, another registered player can use ${c.prefix}assumirtorneio.`
        : `⚔️ Inscrições abertas: ${c.prefix}entrartorneio. São necessárias 4 a 16 pessoas; quem abriu usa ${c.prefix}iniciartorneio. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirtorneio.`;
    }),
  });
  add({
    name: "entrartorneio",
    description: "Entra no torneio antes do início",
    run: wrap(async (c) => {
      const count = game.join(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? `⚔️ Registered. Total: ${count}.`
        : `⚔️ Inscrição confirmada. Total: ${count}.`;
    }),
  });
  add({
    name: "iniciartorneio",
    description: "Responsável atual inicia e sorteia a tabela",
    run: wrap(async (c) => send(c, game.start(c.store, c.chatId, c.actor))),
  });
  add({
    name: "torneioatual",
    description: "Mostra inscrições, tabuleiro ou campeão recente do torneio",
    run: wrap(async (c) => {
      const current = game.status(c.store, c.chatId);
      if (current.joining)
        return c.language === "en"
          ? `⚔️ Registration open: ${current.players}/16. Use ${c.prefix}entrartorneio. After two minutes without changes, another registered player can use ${c.prefix}assumirtorneio.`
          : `⚔️ Inscrições abertas: ${current.players}/16. Use ${c.prefix}entrartorneio. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirtorneio.`;
      return send(c, current);
    }),
  });
  add({
    name: "jogartorneio",
    usage: "posição 1–9",
    required: true,
    description: "Joga no tabuleiro da partida atual",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}jogartorneio 1–9.`;
      return send(c, game.play(c.store, c.chatId, c.actor, c.args[0]));
    }),
  });
  add({
    name: "desistirtorneio",
    description: "Concede a partida atual ao outro jogador",
    run: wrap(async (c) => send(c, game.forfeit(c.store, c.chatId, c.actor))),
  });
  add({
    name: "assumirtorneio",
    description:
      "Participante assume o torneio após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirtorneio.`;
      const phase = game.takeHost(c.store, c.chatId, c.actor);
      if (c.language === "en")
        return phase === "joining"
          ? `⚔️ You are now the host. Use ${c.prefix}iniciartorneio when at least four players are ready.`
          : `⚔️ You are now the host. After two minutes of an idle turn, ${c.prefix}passartorneio awards the match to the opponent and may decide the champion.`;
      return phase === "joining"
        ? `⚔️ Você assumiu o torneio. Use ${c.prefix}iniciartorneio quando houver ao menos quatro pessoas.`
        : `⚔️ Você assumiu o torneio. Após dois minutos de turno parado, ${c.prefix}passartorneio concede a partida ao adversário e pode decidir o campeão.`;
    }),
  });
  add({
    name: "passartorneio",
    description:
      "Responsável atual concede ao adversário a partida com turno parado por dois minutos",
    run: wrap(async (c) =>
      send(
        c,
        game.skip(c.store, c.chatId, c.actor),
        c.language === "en"
          ? "🌙 Idle turn: the match was awarded to the opponent.\n"
          : "🌙 Turno parado: a partida foi concedida ao adversário.\n",
      ),
    ),
  });
  add({
    name: "fechartorneio",
    description: "Encerra seu torneio ou remove o resultado recente",
    run: wrap(async (c) => {
      const finished = game.close(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? finished
          ? "🌙 Tournament result removed. Points remain."
          : "🌙 Tournament closed without a champion."
        : finished
          ? "🌙 Resultado do torneio removido. Os pontos conquistados permanecem."
          : "🌙 Torneio encerrado sem campeão.";
    }),
  });
};
