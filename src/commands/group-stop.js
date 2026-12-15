"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const stop = require("../systems/group-stop");
const { publicGroupMembers } = require("../core/privacy");
const englishErrors = new Map([
  [
    "não foi possível criar um código de partida",
    "could not create a room code",
  ],
  ["já há uma rodada aberta", "a round is already open"],
  ["não há rodada de Stop ativa", "there is no active Stop round"],
  ["não há inscrições abertas", "registration is not open"],
  ["você já está inscrito", "you are already registered"],
  ["a rodada está cheia", "the round is full"],
  ["não há rodada aguardando", "no round is waiting to start"],
  [
    "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
    "only the current host can start",
  ],
  [
    "são necessárias pelo menos duas pessoas",
    "at least two players are required",
  ],
  ["código inválido", "invalid code"],
  ["informe animal, fruta e cor", "provide an animal, a fruit and a color"],
  ["rodada inexistente ou expirada", "the round was not found or has expired"],
  ["você não participa desta rodada", "you are not registered in this round"],
  ["você já enviou suas respostas", "you have already submitted your answers"],
  ["palavra fora da lista de animal", "animal is not in the accepted list"],
  ["palavra fora da lista de fruta", "fruit is not in the accepted list"],
  ["palavra fora da lista de cor", "color is not in the accepted list"],
  ["não há rodada em andamento", "there is no round in progress"],
  ["apenas participantes podem encerrar", "only players can finish"],
  ["aguarde ao menos duas respostas", "wait for at least two answers"],
  [
    "apenas o responsável atual, inicialmente quem abriu, pode encerrar antes de todas as respostas",
    "only the current host can finish before all answers arrive",
  ],
  [
    "apenas o responsável atual, inicialmente quem abriu, pode cancelar",
    "only the current host can cancel",
  ],
  ["não há Stop ativo", "there is no active Stop round"],
  [
    "apenas participantes podem assumir o Stop",
    "only registered players can take over the Stop round",
  ],
  ["você já é responsável", "you are already the host"],
]);
function privateLanguage(c) {
  const code = String(c.text || "")
    .split("|")[0]
    .trim();
  return stop.participantLanguage(c.store, c.actor, code) || c.language;
}
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  const wrap =
    (fn, language = (c) => c.language) =>
    async (c) => {
      try {
        return await fn(c);
      } catch (e) {
        rethrowReply(e);
        rethrowUnexpected(e);
        const wait = /^aguarde (\d+) segundo\(s\) de inatividade$/.exec(
          e.message,
        );
        const message =
          language(c) === "en"
            ? wait
              ? `wait ${wait[1]} second(s) of inactivity`
              : englishErrors.get(e.message) || "this action is unavailable"
            : e.message;
        return "🎲 " + message + ".";
      }
    };
  async function showResult(c, result) {
    const english = c.language === "en";
    const identities = await publicGroupMembers(
      c,
      result.results.map((x) => x.id),
      english ? "Participant unavailable" : "Participante indisponível",
    );
    const rows = result.results.map(
      (x, i) =>
        `${i + 1}. ${identities[i].label} — ${x.points} ${english ? "points" : "pontos"} · ${x.words.join(" / ")}`,
    );
    await reply(
      c.message,
      `🏆 STOP · ${result.letter.toUpperCase()}\n${rows.join("\n")}\n${english ? "Words are shown in animal / fruit / color order." : "As palavras aparecem na ordem animal / fruta / cor."}`,
      undefined,
      {
        mentions: identities.map((x) => x.mention).filter(Boolean),
      },
    );
  }
  add({
    name: "stopgrupo",
    description:
      "Abre rodada de Stop com palavras cadastradas para 2 a 10 pessoas",
    run: wrap(async (c) => {
      stop.open(c.store, c.chatId, c.actor);
      if (c.language === "en")
        return `🎲 Stop is open. Join with ${c.prefix}entrarstop; the host uses ${c.prefix}iniciarstop. The word list is public and answers are revealed at the end. After two minutes without changes, another registered player can use ${c.prefix}assumirstop.`;
      return `🎲 Stop aberto. Entre com ${c.prefix}entrarstop; quem abriu usa ${c.prefix}iniciarstop. A lista de palavras é pública e as respostas serão reveladas ao final. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirstop.`;
    }),
  });
  add({
    name: "entrarstop",
    description: "Entra voluntariamente na rodada de Stop",
    run: wrap(async (c) => {
      const count = stop.join(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? `🎲 Joined: ${count}/10 players.`
        : `🎲 Entrada confirmada: ${count}/10 participantes.`;
    }),
  });
  add({
    name: "iniciarstop",
    description: "Responsável atual sorteia a letra e inicia a rodada",
    run: wrap(async (c) => {
      const result = stop.start(c.store, c.chatId, c.actor),
        privatePrefix = c.store.setting("global", "prefix", "!");
      if (c.language === "en")
        return `🎲 STOP · letter ${result.letter.toUpperCase()}\nCategories: animal, fruit and color. Accepted words are in Portuguese; see ${c.prefix}stoplista ${result.letter}.\nEach player sends privately: ${privatePrefix}responderstop ${result.code} | animal | fruit | color\nAnswers are revealed at the end; unique words earn 2 points and repeated words earn 1.\nUse ${c.prefix}finalizarstop after submissions. The host can finish after two answers; another registered player can use ${c.prefix}assumirstop after two minutes without changes.`;
      return `🎲 STOP · letra ${result.letter.toUpperCase()}\nCategorias: animal, fruta e cor. Veja as palavras aceitas em ${c.prefix}stoplista ${result.letter}.\nCada integrante envie no privado do bot: ${privatePrefix}responderstop ${result.code} | animal | fruta | cor\nAs respostas serão reveladas ao final; palavra exclusiva vale 2 pontos e repetida vale 1.\nApós os envios, use ${c.prefix}finalizarstop. O responsável atual pode finalizar após duas respostas; após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirstop.`;
    }),
  });
  reg.add({
    name: "stoplista",
    category: "Jogos",
    usage: "a|b|c|l|m|p",
    required: true,
    description: "Mostra as palavras cadastradas para cada letra do Stop",
    run: async (c) => {
      const letter = (c.args[0] || "").toLowerCase(),
        list = Object.hasOwn(stop.DICTIONARY, letter)
          ? stop.DICTIONARY[letter]
          : null;
      if (!list || c.args.length !== 1)
        return c.language === "en"
          ? `Choose ${c.prefix}stoplista a, b, c, l, m or p.`
          : `Escolha ${c.prefix}stoplista a, b, c, l, m ou p.`;
      return `📚 STOP · ${letter.toUpperCase()}\nAnimal: ${list.animal.join(", ")}\n${c.language === "en" ? "Fruit" : "Fruta"}: ${list.fruta.join(", ")}\n${c.language === "en" ? "Color" : "Cor"}: ${list.cor.join(", ")}`;
    },
  });
  reg.add({
    name: "responderstop",
    category: "Jogos",
    private: true,
    usage: "código | animal | fruta | cor",
    required: true,
    description: "Envia suas palavras no privado para a rodada inscrita",
    run: wrap(async (c) => {
      const parts = c.text.split("|").map((x) => x.trim());
      const english = privateLanguage(c) === "en";
      if (parts.length !== 4)
        return english
          ? `Use ${c.prefix}responderstop code | animal | fruit | color.`
          : `Use ${c.prefix}responderstop código | animal | fruta | cor.`;
      const result = stop.submit(c.store, c.actor, parts[0], parts.slice(1));
      return english
        ? `🎲 Answers recorded. ${result.remaining} player(s) remaining; the words will be revealed in the group result.`
        : `🎲 Respostas registradas. Faltam ${result.remaining} pessoa(s); as palavras serão reveladas no resultado do grupo.`;
    }, privateLanguage),
  });
  add({
    name: "stopatual",
    description: "Mostra a rodada de Stop ou o resultado recente",
    run: wrap(async (c) => {
      const state = stop.status(c.store, c.chatId);
      if (state.phase === "finished") return showResult(c, state);
      if (state.phase === "joining")
        return c.language === "en"
          ? `🎲 Stop open · ${state.players}/10 players. Use ${c.prefix}entrarstop; the host starts with ${c.prefix}iniciarstop. After two minutes without changes, another registered player can use ${c.prefix}assumirstop.`
          : `🎲 Stop aberto · ${state.players}/10 participantes. Use ${c.prefix}entrarstop; o responsável inicia com ${c.prefix}iniciarstop. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirstop.`;
      const privatePrefix = c.store.setting("global", "prefix", "!");
      if (c.language === "en")
        return `🎲 STOP · letter ${state.letter.toUpperCase()} · answers: ${state.received}/${state.players}\nPlayers send ${privatePrefix}responderstop ${state.code} | animal | fruit | color privately, using Portuguese words. Use ${c.prefix}stoplista ${state.letter} and ${c.prefix}finalizarstop when possible. After two minutes without changes, another registered player can use ${c.prefix}assumirstop.`;
      return `🎲 STOP · letra ${state.letter.toUpperCase()} · respostas: ${state.received}/${state.players}\nInscritos enviam ${privatePrefix}responderstop ${state.code} | animal | fruta | cor no privado. Use ${c.prefix}stoplista ${state.letter} e ${c.prefix}finalizarstop quando possível. Após dois minutos sem alterações, outra pessoa inscrita pode usar ${c.prefix}assumirstop.`;
    }),
  });
  add({
    name: "assumirstop",
    description: "Participante assume o Stop após dois minutos sem alterações",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}assumirstop.`;
      const phase = stop.takeHost(c.store, c.chatId, c.actor);
      if (c.language === "en")
        return phase === "joining"
          ? `🎲 You are now the host. Use ${c.prefix}iniciarstop when the players are ready.`
          : `🎲 You are now the host. After at least two answers, use ${c.prefix}finalizarstop.`;
      return phase === "joining"
        ? `🎲 Você assumiu o Stop. Use ${c.prefix}iniciarstop quando a equipe estiver pronta.`
        : `🎲 Você assumiu o Stop. Após ao menos duas respostas, pode usar ${c.prefix}finalizarstop.`;
    }),
  });
  add({
    name: "finalizarstop",
    description: "Conclui rodada com ao menos duas respostas e registra pontos",
    run: wrap(async (c) => {
      return showResult(c, stop.finish(c.store, c.chatId, c.actor));
    }),
  });
  add({
    name: "cancelarstop",
    description:
      "Responsável atual cancela a rodada ou remove o resultado recente",
    run: wrap(async (c) => {
      const finished = stop.close(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? finished
          ? "🌙 Stop result removed. Points remain."
          : "🌙 Round canceled without points."
        : finished
          ? "🌙 Resultado do Stop removido. Os pontos conquistados permanecem."
          : "🌙 Rodada cancelada sem pontuação.";
    }),
  });
};
