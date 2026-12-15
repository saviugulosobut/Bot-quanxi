"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const quiz = require("../systems/group-quiz");
const { publicGroupMembers } = require("../core/privacy");
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowReply(e);
      rethrowUnexpected(e);
      return "🎲 " + e.message + ".";
    }
  };
  async function showTurn(c, turn, introduction = "") {
    const [player] = await publicGroupMembers(
      c,
      [turn.player],
      "Jogador da vez",
    );
    await reply(
      c.message,
      `${introduction}🎲 QUIZ · pergunta ${turn.number}/${turn.total}\nTurno: ${player.label}\n${turn.question}\n${turn.options.map((option, i) => `${i + 1}. ${option}`).join("\n")}\nUse ${c.prefix}responderquiz 1, 2 ou 3. Após dois minutos parado, o responsável pode usar ${c.prefix}passarquiz. Um participante também pode usar ${c.prefix}assumirquiz após dois minutos sem alterações na sala.`,
      undefined,
      { mentions: player.mention ? [player.mention] : [] },
    );
  }
  async function showResult(c, result) {
    const intro = result.recovered
      ? "🌙 Resultado recuperado.\n"
      : `${result.skipped ? "🌙 Pergunta pulada" : result.correct ? "✅ Acertou" : "🌙 Desta vez não"}: ${result.solution}.\n`;
    if (!result.done) return showTurn(c, result.next, intro);
    const identities = await publicGroupMembers(
      c,
      result.rankings.map((x) => x.id),
    );
    const rows = result.rankings.map(
      (x, i) => `${i + 1}. ${identities[i].label} — ${x.points}/2`,
    );
    await reply(
      c.message,
      `${intro}🏆 QUIZ ENCERRADO\n${rows.join("\n")}\nCada acerto vale um ponto no ranking deste grupo.`,
      undefined,
      { mentions: identities.map((x) => x.mention).filter(Boolean) },
    );
  }
  add({
    name: "quizgrupo",
    description: "Abre um quiz por turnos para 2 a 8 participantes",
    run: wrap(async (c) => {
      quiz.open(c.store, c.chatId, c.actor);
      return `🎲 Quiz aberto! Entre com ${c.prefix}entrarquiz. Quem abriu inicia com ${c.prefix}iniciarquiz; cada pessoa responderá a duas perguntas.`;
    }),
  });
  add({
    name: "entrarquiz",
    description: "Entra voluntariamente no quiz do grupo",
    run: wrap(
      async (c) =>
        `🎲 Você entrou no quiz. Participantes: ${quiz.join(c.store, c.chatId, c.actor)}/8.`,
    ),
  });
  add({
    name: "iniciarquiz",
    description: "Responsável inicia o quiz e sorteia perguntas",
    run: wrap(async (c) => showTurn(c, quiz.start(c.store, c.chatId, c.actor))),
  });
  add({
    name: "quizatual",
    description: "Mostra a pergunta atual, inscrições ou resultado recente",
    run: wrap(async (c) => {
      const status = quiz.status(c.store, c.chatId);
      if (status.joining)
        return `🎲 Inscrições abertas: ${status.players}/8. Use ${c.prefix}entrarquiz. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirquiz.`;
      if (status.done) return showResult(c, { ...status, recovered: true });
      await showTurn(c, status);
    }),
  });
  add({
    name: "responderquiz",
    usage: "1|2|3",
    required: true,
    description: "Responde no seu turno no quiz do grupo",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}responderquiz 1, 2 ou 3.`;
      const result = quiz.answer(c.store, c.chatId, c.actor, c.args[0]);
      return showResult(c, result);
    }),
  });
  add({
    name: "assumirquiz",
    description: "Participante assume o quiz após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirquiz.`;
      const phase = quiz.takeHost(c.store, c.chatId, c.actor);
      return phase === "joining"
        ? `🎲 Você assumiu o quiz. Inicie com ${c.prefix}iniciarquiz quando todos estiverem prontos.`
        : `🎲 Você assumiu o quiz. Consulte ${c.prefix}quizatual ou passe um turno parado com ${c.prefix}passarquiz.`;
    }),
  });
  add({
    name: "passarquiz",
    description: "Responsável passa uma pergunta parada por dois minutos",
    run: wrap(async (c) =>
      showResult(c, quiz.skip(c.store, c.chatId, c.actor)),
    ),
  });
  add({
    name: "fecharquiz",
    description: "Responsável encerra o quiz ou remove o resultado recente",
    run: wrap(async (c) => {
      return quiz.close(c.store, c.chatId, c.actor)
        ? "🌙 Resultado do quiz removido. Os pontos conquistados permanecem."
        : "🌙 Quiz encerrado sem pontuação. A próxima rodada terá perguntas novas.";
    }),
  });
};
