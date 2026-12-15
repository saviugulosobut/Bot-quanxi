"use strict";
const game = require("../systems/group-circuit");
const { rethrowUnexpected } = require("../core/rule-error");
const { publicGroupMembers } = require("../core/privacy");
const { reply } = require("../core/reply");
const englishErrors = new Map([
  [
    "não foi possível criar um código de partida",
    "could not create a room code",
  ],
  [
    "já há um circuito aberto neste grupo",
    "there is already a circuit open in this group",
  ],
  ["não há inscrições abertas", "registration is not open"],
  ["você já está inscrito", "you are already registered"],
  ["a sala está cheia", "the room is full"],
  ["não há circuito aguardando", "there is no circuit waiting to start"],
  [
    "apenas o responsável atual pode iniciar",
    "only the current host can start",
  ],
  ["são necessárias pelo menos duas pessoas", "at least two people are needed"],
  [
    "não há circuito ativo neste grupo",
    "there is no active circuit in this group",
  ],
  ["não há circuito ativo", "there is no active circuit"],
  ["escolha uma posição de 1 a 5", "choose a position from 1 to 5"],
  ["não há circuito em andamento", "there is no circuit in progress"],
  ["aguarde seu turno", "wait for your turn"],
  [
    "apenas o responsável atual pode passar o turno",
    "only the current host can skip the turn",
  ],
  [
    "aguarde dois minutos desde o início deste turno",
    "wait two minutes from the start of this turn",
  ],
  [
    "apenas o responsável atual pode encerrar",
    "only the current host can close the room",
  ],
  [
    "apenas participantes podem assumir o circuito",
    "only participants can take over the circuit",
  ],
  ["você já é responsável", "you are already the host"],
]);

module.exports = (registry) => {
  const add = (definition) =>
    registry.add({ category: "Jogos", permission: "grupo", ...definition });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (error) {
      rethrowUnexpected(error);
      const wait = /^aguarde (\d+) segundo\(s\) de inatividade$/.exec(
        error.message,
      );
      const message =
        c.language === "en"
          ? wait
            ? `wait ${wait[1]} second(s) of inactivity`
            : englishErrors.get(error.message) || "this action is unavailable"
          : error.message;
      return `⚡ ${message}.`;
    }
  };
  async function show(c, state, intro = "") {
    const english = c.language === "en";
    if (state.phase === "joining")
      return english
        ? `⚡ CIRCUIT · registration: ${state.count}/8. Join with ${c.prefix}entrarcircuito; the host starts with ${c.prefix}iniciarcircuito. After two minutes without changes, another registered player can use ${c.prefix}assumircircuito.`
        : `⚡ CIRCUITO · inscrições: ${state.count}/8. Entre com ${c.prefix}entrarcircuito; o responsável inicia com ${c.prefix}iniciarcircuito. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumircircuito.`;
    if (state.phase === "finished")
      return english
        ? state.won
          ? `🏆 The circuit went dark in ${state.moves} move(s). ${state.contributors} participant(s) who pressed switches received one point each. The result is available for up to 20 minutes.`
          : `🌙 The circuit stayed lit after ${state.moves} moves. The team received no points; a new round can be opened.`
        : state.won
          ? `🏆 O circuito apagou em ${state.moves} jogada(s). ${state.contributors} participante(s) que acionaram interruptores receberam um ponto cada. O resultado pode ser consultado por até 20 minutos.`
          : `🌙 O circuito permaneceu aceso após ${state.moves} jogadas. A equipe não recebeu pontos; uma nova rodada pode ser aberta.`;
    const [player] = await publicGroupMembers(
      c,
      [state.player],
      english ? "Current player" : "Pessoa da vez",
    );
    const board = state.lights
      .map((lit, index) => `${index + 1}:${lit ? "🟡" : "⚫"}`)
      .join("  ");
    await reply(
      c.message,
      english
        ? `${intro}⚡ LANTERN CIRCUIT\n${board}\nPress a position to toggle it and its two neighbors; the ends are neighbors too. Turn off all lights in at most ${state.maxMoves} moves.\nMoves: ${state.moves}/${state.maxMoves} · Turn: ${player.label}. Use ${c.prefix}acionarcircuito 1. After two minutes, the host can use ${c.prefix}passarcircuito; a registered player can use ${c.prefix}assumircircuito if the room has not changed.`
        : `${intro}⚡ CIRCUITO DAS LANTERNAS\n${board}\nAcione uma posição para inverter ela e as duas vizinhas; as pontas são vizinhas entre si. Apague todas as luzes em até ${state.maxMoves} jogadas.\nJogadas: ${state.moves}/${state.maxMoves} · Vez: ${player.label}. Use ${c.prefix}acionarcircuito 1. Após dois minutos, o responsável pode usar ${c.prefix}passarcircuito; uma pessoa inscrita pode usar ${c.prefix}assumircircuito se a sala não tiver alterações.`,
      undefined,
      { mentions: player.mention ? [player.mention] : [] },
    );
  }
  add({
    name: "circuito",
    description: "Abre um desafio cooperativo de cinco lanternas",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}circuito.`;
      game.open(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? `⚡ Circuit open. Join with ${c.prefix}entrarcircuito; the host starts with ${c.prefix}iniciarcircuito. The room expires after 20 minutes without changes.`
        : `⚡ Circuito aberto. Entre com ${c.prefix}entrarcircuito; o responsável inicia com ${c.prefix}iniciarcircuito. A sala expira após 20 minutos sem alterações.`;
    }),
  });
  add({
    name: "entrarcircuito",
    description: "Entra no desafio cooperativo de lanternas",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}entrarcircuito.`;
      const count = game.join(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? `⚡ Joined: ${count}/8 participants.`
        : `⚡ Entrada confirmada: ${count}/8 participantes.`;
    }),
  });
  add({
    name: "iniciarcircuito",
    description: "Responsável inicia o circuito cooperativo",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}iniciarcircuito.`;
      return show(c, game.start(c.store, c.chatId, c.actor));
    }),
  });
  add({
    name: "circuitoatual",
    description: "Mostra a sala, o circuito ou resultado recente",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}circuitoatual.`;
      return show(c, game.status(c.store, c.chatId));
    }),
  });
  add({
    name: "acionarcircuito",
    usage: "1|2|3|4|5",
    required: true,
    description: "Aciona uma posição no seu turno",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}acionarcircuito 1.`;
      return show(c, game.press(c.store, c.chatId, c.actor, c.args[0]));
    }),
  });
  add({
    name: "passarcircuito",
    description: "Responsável passa um turno parado por dois minutos",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}passarcircuito.`;
      return show(
        c,
        game.skip(c.store, c.chatId, c.actor),
        c.language === "en" ? "🌙 Turn skipped.\n" : "🌙 Turno passado.\n",
      );
    }),
  });
  add({
    name: "assumircircuito",
    description:
      "Participante assume o circuito após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumircircuito.`;
      const phase = game.takeHost(c.store, c.chatId, c.actor);
      if (c.language === "en")
        return phase === "joining"
          ? `⚡ You are now the host. Use ${c.prefix}iniciarcircuito when everyone is ready.`
          : `⚡ You are now the host. Check ${c.prefix}circuitoatual or use ${c.prefix}passarcircuito if the turn is idle.`;
      return phase === "joining"
        ? `⚡ Você assumiu a sala. Use ${c.prefix}iniciarcircuito quando todos estiverem prontos.`
        : `⚡ Você assumiu a sala. Consulte ${c.prefix}circuitoatual ou use ${c.prefix}passarcircuito se o turno estiver parado.`;
    }),
  });
  add({
    name: "fecharcircuito",
    description: "Responsável encerra o circuito ou remove o resultado recente",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}fecharcircuito.`;
      const finished = game.close(c.store, c.chatId, c.actor);
      if (c.language === "en")
        return finished
          ? "🌙 Result removed. Earned points remain."
          : "🌙 Circuit closed without points.";
      return finished
        ? "🌙 Resultado removido. Os pontos conquistados permanecem."
        : "🌙 Circuito encerrado sem pontuação.";
    }),
  });
};
