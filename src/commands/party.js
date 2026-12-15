"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { singleMentionError } = require("../core/single-mention");
const party = require("../systems/party");
module.exports = (reg) => {
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowUnexpected(e);
      return "⚠️ " + e.message + ".";
    }
  };
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  for (const kind of ["impostor", "bingo"])
    add({
      name: kind,
      description:
        "Abre uma sala para participantes deste grupo por até 20 minutos",
      run: wrap(async (c) => {
        const token = party.open(c.store, c.chatId, c.actor, kind);
        return `🎲 Sala de ${kind} aberta. Entre com ${c.prefix}entrarjogo ${kind}; quem abriu inicia com ${c.prefix}iniciarjogo ${kind}.${kind === "impostor" ? ` Código para consulta privada do papel: ${token}. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirimpostor.` : ""}`;
      }),
    });
  add({
    name: "salajogo",
    usage: "bingo|impostor",
    required: true,
    description: "Recupera a sala ou o resultado recente de bingo ou impostor",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}salajogo bingo|impostor.`;
      const kind = c.args[0],
        state = party.status(c.store, c.chatId, kind);
      if (state.phase === "finished") {
        if (kind === "impostor")
          return `🎭 Rodada encerrada. ${state.caught ? "A equipe descobriu o impostor." : "O impostor escapou ou houve empate."}\nPalavra da equipe: ${state.word}.${state.partial ? `\nEncerramento antecipado: ${state.voters}/${state.total} votos. ${state.rewarded} vencedor(es) que votaram receberam um ponto.` : ""}`;
        const [winner] = await require("../core/privacy").publicGroupMembers(
          c,
          [state.winner],
          "Participante",
        );
        return `🏆 Bingo encerrado. ${winner.label} recebeu 3 pontos no ranking deste grupo.`;
      }
      const code = kind === "impostor" ? ` · código: ${state.code}` : "";
      if (state.phase === "joining")
        return `🎲 Sala de ${kind} aberta · ${state.players} participante(s)${code}. Use ${c.prefix}entrarjogo ${kind}; o responsável inicia com ${c.prefix}iniciarjogo ${kind}. Se a sala ficar dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}${kind === "bingo" ? "assumirbingo" : "assumirimpostor"}.`;
      if (kind === "bingo")
        return `🎲 Bingo em andamento · ${state.players} participante(s). Números sorteados: ${state.drawn.join(", ") || "nenhum"}. Veja sua cartela com ${c.prefix}cartela. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirbingo.`;
      const privatePrefix = c.store.setting("global", "prefix", "!");
      const minimum = Math.max(3, Math.ceil((state.players * 2) / 3));
      return `🎭 Impostor em andamento · ${state.players} participante(s) · ${state.votes} voto(s)${code}. Inscritos consultam ${privatePrefix}papeljogo ${state.code} no privado e votam no grupo com ${c.prefix}votar @pessoa. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirimpostor. Com ${minimum} votos e dois minutos desde o último, o responsável pode usar ${c.prefix}finalizarimpostor; só vencedores que votaram recebem pontos.`;
    }),
  });
  add({
    name: "entrarjogo",
    usage: "bingo|impostor",
    required: true,
    description: "Entra numa sala aberta",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}entrarjogo bingo|impostor.`;
      return `🎲 Entrada confirmada. Pessoas na sala: ${party.join(c.store, c.chatId, c.actor, c.args[0])}.`;
    }),
  });
  add({
    name: "iniciarjogo",
    usage: "bingo|impostor",
    required: true,
    description: "Responsável atual inicia a sala",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}iniciarjogo bingo|impostor.`;
      const kind = c.args[0],
        r = party.start(c.store, c.chatId, c.actor, kind);
      const privatePrefix = c.store.setting("global", "prefix", "!");
      return kind === "impostor"
        ? `🎭 Partida iniciada. Cada integrante consulte ${privatePrefix}papeljogo ${r.code} no privado do bot, converse sem revelar a palavra e vote com ${c.prefix}votar @pessoa. Não vote em si mesmo. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirimpostor. Com ao menos três votos e dois terços dos inscritos, após dois minutos desde o último voto, o responsável pode usar ${c.prefix}finalizarimpostor; só vencedores que votaram recebem pontos.`
        : `🎲 Bingo começou com ${r.count} pessoas. Veja ${c.prefix}cartela. O responsável sorteia com ${c.prefix}sortearnumero; cartela cheia pode usar ${c.prefix}bingar. Se a sala ficar dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirbingo.`;
    }),
  });
  reg.add({
    name: "papeljogo",
    category: "Jogos",
    private: true,
    usage: "código da sala",
    required: true,
    description:
      "Mostra em conversa privada seu papel numa partida de impostor",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}papeljogo código.`;
      const r = party.role(c.store, c.actor, c.args[0]);
      return `🎭 Seu papel: ${r.role}. Sua palavra: ${r.word}. Guarde para você.`;
    }),
  });
  add({
    name: "votar",
    usage: "@participante",
    description: "Vota publicamente em outro participante do impostor",
    run: wrap(async (c) => {
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      const id = await c.target();
      if (!id) return "Marque uma pessoa verificável que participa.";
      const result = party.vote(c.store, c.chatId, c.actor, id);
      return result.done
        ? `🎭 Votação encerrada. ${result.caught ? "A equipe descobriu o impostor." : "O impostor escapou ou houve empate."}\nPalavra da equipe: ${result.word}. Vencedores receberam 1 ponto.`
        : `🗳️ Voto registrado. A mensagem com sua escolha é visível no grupo. Faltam ${result.remaining}.`;
    }),
  });
  add({
    name: "finalizarimpostor",
    description: "Responsável conclui votação parada com quórum suficiente",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}finalizarimpostor.`;
      const result = party.finishImpostor(c.store, c.chatId, c.actor);
      return `🎭 Votação encerrada com ${result.voters}/${result.total} votos. ${result.caught ? "A equipe descobriu o impostor." : "O impostor escapou ou houve empate."}\nPalavra da equipe: ${result.word}. ${result.rewarded} vencedor(es) que votaram receberam um ponto.`;
    }),
  });
  add({
    name: "cartela",
    description: "Mostra sua cartela de bingo e números sorteados",
    run: wrap(async (c) => {
      const r = party.card(c.store, c.chatId, c.actor);
      return `🎲 Sua cartela: ${r.numbers.map((n) => (r.drawn.includes(n) ? "✓" + n : String(n))).join(" · ")}\nSorteados: ${r.drawn.join(", ") || "nenhum"}.`;
    }),
  });
  add({
    name: "assumirbingo",
    description: "Participante assume o bingo após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirbingo.`;
      const phase = party.takeBingoHost(c.store, c.chatId, c.actor);
      return phase === "joining"
        ? `🎲 Você assumiu a sala. Use ${c.prefix}iniciarjogo bingo quando todos estiverem prontos.`
        : `🎲 Você assumiu o bingo. Continue com ${c.prefix}sortearnumero ou encerre com ${c.prefix}fecharjogo bingo.`;
    }),
  });
  add({
    name: "assumirimpostor",
    description:
      "Participante assume o impostor após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirimpostor.`;
      const phase = party.takeImpostorHost(c.store, c.chatId, c.actor);
      return phase === "joining"
        ? `🎭 Você assumiu a sala. Use ${c.prefix}iniciarjogo impostor quando houver ao menos três pessoas.`
        : `🎭 Você assumiu a sala. Os votos permanecem; ${c.prefix}fecharjogo impostor cancela a rodada sem pontos.`;
    }),
  });
  add({
    name: "sortearnumero",
    description: "Responsável pelo bingo sorteia um número ainda não usado",
    run: wrap(
      async (c) =>
        `🎲 Número sorteado: ${party.draw(c.store, c.chatId, c.actor)}. Confira sua cartela.`,
    ),
  });
  add({
    name: "bingar",
    description: "Confere sua cartela e encerra a partida se estiver completa",
    run: wrap(async (c) => {
      party.bingo(c.store, c.chatId, c.actor);
      return "🏆 Bingo confirmado! Você recebeu 3 pontos no ranking deste grupo.";
    }),
  });
  add({
    name: "fecharjogo",
    usage: "bingo|impostor",
    required: true,
    description: "Responsável pela sala encerra sem distribuir pontos",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}fecharjogo bingo|impostor.`;
      const finished = party.close(c.store, c.chatId, c.actor, c.args[0]);
      return finished
        ? "🌙 Resultado da sala removido. Os pontos conquistados permanecem."
        : "🌙 Sala encerrada sem pontuação.";
    }),
  });
};
