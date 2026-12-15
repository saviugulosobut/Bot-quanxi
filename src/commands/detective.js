"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const detective = require("../systems/detective");
const { publicGroupMembers } = require("../core/privacy");
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowReply(e);
      rethrowUnexpected(e);
      return `🔎 ${e.message}.`;
    }
  };
  function resultText(r) {
    if (r.lost)
      return `🌙 O caso terminou após três hipóteses incorretas. Personagem: ${r.answer}.\n${r.ending}\nNenhum ponto foi distribuído.`;
    return `🏆 Caso resolvido! Personagem: ${r.answer}.\n${r.ending}\n${r.rewarded}/${r.players} integrantes receberam 1 ponto no ranking deste grupo. Só pontua quem agiu, no máximo uma vez por dia UTC neste grupo.`;
  }
  async function show(c, state, intro = "") {
    if (state.joining)
      return `🔎 Investigação aberta: ${state.players}/8 participantes. Use ${c.prefix}entrardetetive. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirdetetive.`;
    if (state.done) return resultText(state);
    const [player] = await publicGroupMembers(
      c,
      [state.player],
      "Pessoa da vez",
    );
    const clues = state.clues.length
      ? state.clues.map((item, i) => `${i + 1}. ${item}`).join("\n")
      : "Nenhuma pista revelada.";
    const text = `${intro}🔎 ${state.title.toUpperCase()} · ficção\n${state.scene}\nPersonagens fictícios: ${state.suspects.join(", ")}.\nPistas:\n${clues}\nTentativas incorretas: ${state.failures}/3 · Turno: ${player.label}\nNa vez: ${c.prefix}pistadetetive ou ${c.prefix}acusardetetive nome. É preciso revelar ao menos uma pista. Após dois minutos, o responsável pode usar ${c.prefix}passardetetive; uma pessoa inscrita pode usar ${c.prefix}assumirdetetive se não houver alterações na sala.`;
    await reply(c.message, text, undefined, {
      mentions: player.mention ? [player.mention] : [],
    });
  }
  add({
    name: "detetivegrupo",
    description: "Abre investigação cooperativa fictícia para 2 a 8 pessoas",
    run: wrap(async (c) => {
      detective.open(c.store, c.chatId, c.actor);
      return `🔎 Caso aberto! Entre com ${c.prefix}entrardetetive. Quem abriu inicia com ${c.prefix}iniciardetetive; a sessão expira após 20 minutos sem atividade.`;
    }),
  });
  add({
    name: "entrardetetive",
    description: "Entra voluntariamente na investigação",
    run: wrap(
      async (c) =>
        `🔎 Você entrou na equipe. Participantes: ${detective.join(c.store, c.chatId, c.actor)}/8.`,
    ),
  });
  add({
    name: "iniciardetetive",
    description: "Responsável sorteia e inicia o caso",
    run: wrap(async (c) =>
      show(c, detective.start(c.store, c.chatId, c.actor)),
    ),
  });
  add({
    name: "casoatual",
    description: "Mostra pistas, turno ou resultado recente da investigação",
    run: wrap(async (c) => show(c, detective.status(c.store, c.chatId))),
  });
  add({
    name: "pistadetetive",
    description: "Revela uma pista e passa o turno",
    run: wrap(async (c) => {
      const r = detective.clue(c.store, c.chatId, c.actor);
      return show(c, r.next, "🔎 Uma nova pista entrou no quadro.\n");
    }),
  });
  add({
    name: "acusardetetive",
    usage: "nome do personagem",
    required: true,
    description: "Escolhe um personagem fictício no seu turno",
    run: wrap(async (c) => {
      const r = detective.accuse(c.store, c.chatId, c.actor, c.text);
      if (r.wrong)
        return show(c, r.next, "🌙 Esta hipótese não resolveu o caso.\n");
      return resultText(r);
    }),
  });
  add({
    name: "assumirdetetive",
    description:
      "Participante assume a investigação após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirdetetive.`;
      const phase = detective.takeHost(c.store, c.chatId, c.actor);
      return phase === "joining"
        ? `🔎 Você assumiu a investigação. Use ${c.prefix}iniciardetetive quando a equipe estiver pronta.`
        : `🔎 Você assumiu a investigação. Consulte ${c.prefix}casoatual ou passe um turno parado com ${c.prefix}passardetetive.`;
    }),
  });
  add({
    name: "passardetetive",
    description: "Responsável passa um turno parado por dois minutos",
    run: wrap(async (c) =>
      show(
        c,
        detective.skip(c.store, c.chatId, c.actor),
        "🌙 O turno parado foi passado.\n",
      ),
    ),
  });
  add({
    name: "fechardetetive",
    description: "Responsável encerra o caso ou remove o resultado recente",
    run: wrap(async (c) => {
      return detective.close(c.store, c.chatId, c.actor)
        ? "🌙 Resultado da investigação removido. Os pontos conquistados permanecem."
        : "🌙 Investigação encerrada sem pontuação.";
    }),
  });
};
