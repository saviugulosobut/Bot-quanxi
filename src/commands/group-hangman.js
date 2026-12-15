"use strict";
const game = require("../systems/group-hangman");
const { rethrowUnexpected } = require("../core/rule-error");
const { publicGroupMembers } = require("../core/privacy");
const { reply } = require("../core/reply");

module.exports = (registry) => {
  const add = (definition) =>
    registry.add({ category: "Jogos", permission: "grupo", ...definition });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (error) {
      rethrowUnexpected(error);
      return `🎲 ${error.message}.`;
    }
  };
  async function show(c, state, intro = "") {
    if (state.joining)
      return `🎲 FORCA · inscrições: ${state.count}/8. Entre com ${c.prefix}entrarforca; o responsável inicia com ${c.prefix}iniciarforca. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirforca.`;
    const last = state.lastGuess
      ? `\nÚltima letra: ${state.lastGuess.letter.toUpperCase()} — ${state.lastGuess.correct ? "encontrada" : "não está na palavra"}.`
      : "";
    const base = `${intro}🎲 FORCA COOPERATIVA\nDica: ${state.hint}\n${state.word}\nLetras usadas: ${state.guesses.join(", ") || "nenhuma"} · Erros: ${state.mistakes}/6${last}`;
    if (state.done) {
      const people = await publicGroupMembers(c, state.winners);
      const conclusion = state.won
        ? `🏆 Palavra descoberta. Quem acertou ao menos uma letra ganhou um ponto: ${people.map((p) => p.label).join(", ")}.`
        : "🌙 Seis erros. A rodada terminou sem pontos.";
      await reply(
        c.message,
        `${base}\n${conclusion}\nResultado disponível por 20 minutos ou até outra rodada começar.`,
        undefined,
        { mentions: [] },
      );
      return;
    }
    const [player] = await publicGroupMembers(
      c,
      [state.player],
      "Pessoa da vez",
    );
    await reply(
      c.message,
      `${base}\nVez: ${player.label}. Use ${c.prefix}letraforca a. Após dois minutos, o responsável pode usar ${c.prefix}passarforca. Uma pessoa inscrita pode usar ${c.prefix}assumirforca após dois minutos sem alterações.`,
      undefined,
      { mentions: player.mention ? [player.mention] : [] },
    );
  }
  add({
    name: "forcagrupo",
    description: "Abre forca cooperativa para 2 a 8 pessoas",
    run: wrap(async (c) => {
      game.open(c.store, c.chatId, c.actor);
      return `🎲 A palavra está guardada. Entre com ${c.prefix}entrarforca; quem abriu inicia com ${c.prefix}iniciarforca. A sessão expira após 20 minutos sem atividade.`;
    }),
  });
  add({
    name: "entrarforca",
    description: "Entra voluntariamente na forca em grupo",
    run: wrap(
      async (c) =>
        `🎲 Entrada confirmada: ${game.join(c.store, c.chatId, c.actor)}/8 participantes.`,
    ),
  });
  add({
    name: "iniciarforca",
    description: "Responsável sorteia a palavra e inicia a forca",
    run: wrap(async (c) => show(c, game.start(c.store, c.chatId, c.actor))),
  });
  add({
    name: "forcaatual",
    description: "Mostra a forca ou o resultado recente",
    run: wrap(async (c) => show(c, game.status(c.store, c.chatId))),
  });
  add({
    name: "letraforca",
    usage: "letra",
    required: true,
    description: "Tenta uma letra no seu turno",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}letraforca a.`;
      return show(c, game.guess(c.store, c.chatId, c.actor, c.args[0]));
    }),
  });
  add({
    name: "assumirforca",
    description: "Participante assume a forca após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirforca.`;
      const phase = game.takeHost(c.store, c.chatId, c.actor);
      return phase === "joining"
        ? `🎲 Você assumiu a sala. Use ${c.prefix}iniciarforca quando todos estiverem prontos.`
        : `🎲 Você assumiu a forca. Consulte ${c.prefix}forcaatual ou passe um turno parado com ${c.prefix}passarforca.`;
    }),
  });
  add({
    name: "passarforca",
    description: "Responsável passa um turno parado por dois minutos",
    run: wrap(async (c) =>
      show(c, game.skip(c.store, c.chatId, c.actor), "🌙 Turno passado.\n"),
    ),
  });
  add({
    name: "fecharforca",
    description: "Responsável encerra a forca cooperativa",
    run: wrap(async (c) =>
      game.close(c.store, c.chatId, c.actor)
        ? "🌙 Rodada encerrada. Os pontos da partida concluída permanecem."
        : "🌙 Rodada encerrada sem pontuação.",
    ),
  });
};
