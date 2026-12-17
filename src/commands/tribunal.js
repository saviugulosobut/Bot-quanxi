"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const tribunal = require("../systems/tribunal");
const { publicGroupMembers } = require("../core/privacy");
const aiTribunal = require("./ai-tribunal");
const conversa = require("./conversa");
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (error) {
      rethrowReply(error);
      rethrowUnexpected(error);
      return `⚖️ ${error.message}.`;
    }
  };
  async function show(c, state, intro = "") {
    if (state.joining)
      return `⚖️ Inscrições abertas: ${state.players}/12. Use ${c.prefix}entrartribunal. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirtribunal.`;
    if (state.done) return result(state);
    const base = `${intro}⚖️ TRIBUNAL FICTÍCIO · ${state.title}\n${state.scene}\n1. ${state.options[0]}\n2. ${state.options[1]}`;
    if (state.phase === "voting")
      return `${base}\nVotação pública: ${state.votes}/${state.players}. Participantes usam ${c.prefix}votartribunal 1 ou 2; o responsável pode finalizar após dois votos com ${c.prefix}finalizartribunal. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirtribunal.`;
    const [player] = await publicGroupMembers(
      c,
      [state.player],
      "Pessoa da vez",
    );
    await reply(
      c.message,
      `${base}\nFalas concluídas: ${state.statements}; turnos passados: ${state.skipped}.\nTurno: ${player.label}. Use ${c.prefix}falatribunal texto (até 200 caracteres). A fala enviada fica visível no grupo e não é copiada para o banco do bot. Após dois minutos, o responsável pode usar ${c.prefix}passartribunal; outra pessoa inscrita pode usar ${c.prefix}assumirtribunal se não houver alterações na sala.`,
      undefined,
      { mentions: player.mention ? [player.mention] : [] },
    );
  }
  function result(out) {
    return `⚖️ TRIBUNAL FICTÍCIO · ${out.title}\n1. ${out.options[0]}: ${out.counts[0]} voto(s)\n2. ${out.options[1]}: ${out.counts[1]} voto(s)\n${out.winner ? `Decisão: opção ${out.winner}.` : "Empate."} ${out.ending}\nVotaram ${out.voters}/${out.total} participantes. A rodada não distribui pontos.`;
  }
  add({
    name: "tribunal",
    usage: "[crime @pessoa]",
    example: "roubou o último pedaço de pizza @pessoa",
    description:
      "Com crime e @pessoa, a juíza de IA julga; sem argumentos, abre o tribunal fictício de 3 a 12 pessoas",
    run: wrap(async (c) => {
      if (c.args?.length) return aiTribunal.openCase(c);
      tribunal.open(c.store, c.chatId, c.actor);
      return `⚖️ Tribunal fictício aberto. Entre com ${c.prefix}entrartribunal; quem abriu inicia com ${c.prefix}iniciartribunal. A sessão expira após 20 minutos sem atividade.`;
    }),
  });
  add({
    name: "entrartribunal",
    description: "Entra voluntariamente no tribunal fictício",
    run: wrap(
      async (c) =>
        `⚖️ Inscrição confirmada: ${tribunal.join(c.store, c.chatId, c.actor)}/12.`,
    ),
  });
  add({
    name: "iniciartribunal",
    description: "Responsável inicia o caso e as falas",
    run: wrap(async (c) => show(c, tribunal.start(c.store, c.chatId, c.actor))),
  });
  add({
    name: "tribunalatual",
    description: "Mostra o caso, a fase ou a decisão recente do tribunal",
    run: wrap(async (c) => show(c, tribunal.status(c.store, c.chatId))),
  });
  add({
    name: "falatribunal",
    usage: "texto",
    required: true,
    description: "Envia uma fala pública no seu turno",
    run: wrap(async (c) =>
      show(
        c,
        tribunal.speak(c.store, c.chatId, c.actor, c.text),
        "⚖️ Fala concluída.\n",
      ),
    ),
  });
  add({
    name: "assumirtribunal",
    description:
      "Participante assume o tribunal após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirtribunal.`;
      const phase = tribunal.takeHost(c.store, c.chatId, c.actor);
      if (phase === "joining")
        return `⚖️ Você assumiu o tribunal. Use ${c.prefix}iniciartribunal quando a equipe estiver pronta.`;
      if (phase === "voting")
        return `⚖️ Você assumiu o tribunal. Consulte ${c.prefix}tribunalatual; é possível finalizar após pelo menos dois votos com ${c.prefix}finalizartribunal.`;
      return `⚖️ Você assumiu o tribunal. Consulte ${c.prefix}tribunalatual ou passe um turno parado com ${c.prefix}passartribunal.`;
    }),
  });
  add({
    name: "passartribunal",
    description: "Responsável passa uma fala parada por dois minutos",
    run: wrap(async (c) =>
      show(
        c,
        tribunal.skip(c.store, c.chatId, c.actor),
        "🌙 Turno parado passado.\n",
      ),
    ),
  });
  add({
    name: "votartribunal",
    usage: "1|2",
    required: true,
    description: "Registra voto público em uma das opções",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}votartribunal 1 ou 2.`;
      const out = tribunal.vote(c.store, c.chatId, c.actor, c.args[0]);
      return out.done
        ? result(out)
        : `🗳️ Voto público registrado. Faltam ${out.players - out.votes} participante(s).`;
    }),
  });
  add({
    name: "finalizartribunal",
    description: "Responsável finaliza após ao menos dois votos",
    run: wrap(async (c) => result(tribunal.finish(c.store, c.chatId, c.actor))),
  });
  add({
    name: "fechartribunal",
    description: "Responsável encerra o tribunal ou remove a decisão recente",
    run: wrap(async (c) => {
      return tribunal.close(c.store, c.chatId, c.actor)
        ? "🌙 Decisão recente removida do banco atual."
        : "🌙 Tribunal encerrado sem decisão.";
    }),
  });
  aiTribunal(reg);
  conversa(reg);
};
