"use strict";
const memory = require("../systems/group-memory");
const { rethrowUnexpected } = require("../core/rule-error");
const { reply } = require("../core/reply");
const { publicGroupMembers } = require("../core/privacy");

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
      return `🎲 MEMÓRIA · inscrições: ${state.count}/8. Entre com ${c.prefix}entrarmemoria; o responsável inicia com ${c.prefix}iniciarmemoria. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirmemoria.`;
    const board = [0, 4, 8]
      .map((offset) => state.board.slice(offset, offset + 4).join(" │ "))
      .join("\n");
    const last = state.lastMove
      ? `\nÚltimas cartas: ${state.lastMove.positions[0]} ${state.lastMove.symbols[0]} · ${state.lastMove.positions[1]} ${state.lastMove.symbols[1]} — ${state.lastMove.match ? "par encontrado" : "diferentes"}.`
      : "";
    if (state.done) {
      const people = await publicGroupMembers(
        c,
        state.rankings.map((x) => x.id),
      );
      const ranking = state.rankings
        .map((x, i) => `${i + 1}. ${people[i].label}: ${x.points} par(es)`)
        .join("\n");
      await reply(
        c.message,
        `${intro}🏆 MEMÓRIA ENCERRADA\n${board}${last}\n${ranking}\nCada par valeu um ponto no ranking deste grupo. O resultado fica disponível por 20 minutos ou até outra rodada ser aberta.`,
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
      `${intro}🎲 MEMÓRIA EM GRUPO\n${board}${last}\nVez: ${player.label}. Use ${c.prefix}virarcartas 1 2. Um par mantém o turno; após dois minutos, o responsável pode usar ${c.prefix}passarmemoria. Uma pessoa inscrita pode usar ${c.prefix}assumirmemoria após dois minutos sem alterações.`,
      undefined,
      { mentions: player.mention ? [player.mention] : [] },
    );
  }
  add({
    name: "memoriagrupo",
    description: "Abre memória por turnos para 2 a 8 pessoas",
    run: wrap(async (c) => {
      memory.open(c.store, c.chatId, c.actor);
      return `🎲 A mesa está pronta. Entre com ${c.prefix}entrarmemoria; quem abriu usa ${c.prefix}iniciarmemoria. A partida expira após 20 minutos de inatividade.`;
    }),
  });
  add({
    name: "entrarmemoria",
    description: "Entra voluntariamente na memória em grupo",
    run: wrap(
      async (c) =>
        `🎲 Entrada confirmada: ${memory.join(c.store, c.chatId, c.actor)}/8 participantes.`,
    ),
  });
  add({
    name: "iniciarmemoria",
    description: "Responsável embaralha e inicia a memória",
    run: wrap(async (c) => show(c, memory.start(c.store, c.chatId, c.actor))),
  });
  add({
    name: "memoriaatual",
    description: "Mostra a mesa ou o resultado recente da memória",
    run: wrap(async (c) => show(c, memory.status(c.store, c.chatId))),
  });
  add({
    name: "virarcartas",
    usage: "posição posição",
    required: true,
    description: "Revela duas cartas fechadas no seu turno",
    run: wrap(async (c) => {
      if (c.args.length !== 2) return `Use ${c.prefix}virarcartas 1 2.`;
      return show(
        c,
        memory.move(c.store, c.chatId, c.actor, c.args[0], c.args[1]),
      );
    }),
  });
  add({
    name: "assumirmemoria",
    description:
      "Participante assume a memória após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirmemoria.`;
      const phase = memory.takeHost(c.store, c.chatId, c.actor);
      return phase === "joining"
        ? `🎲 Você assumiu a mesa. Use ${c.prefix}iniciarmemoria quando todos estiverem prontos.`
        : `🎲 Você assumiu a mesa. Consulte ${c.prefix}memoriaatual ou passe um turno parado com ${c.prefix}passarmemoria.`;
    }),
  });
  add({
    name: "passarmemoria",
    description: "Responsável passa um turno parado por dois minutos",
    run: wrap(async (c) =>
      show(c, memory.skip(c.store, c.chatId, c.actor), "🌙 Turno passado.\n"),
    ),
  });
  add({
    name: "fecharmemoria",
    description: "Responsável encerra a mesa de memória",
    run: wrap(async (c) =>
      memory.close(c.store, c.chatId, c.actor)
        ? "🌙 Mesa encerrada. Os pontos da rodada concluída permanecem."
        : "🌙 Mesa encerrada sem pontuação.",
    ),
  });
};
