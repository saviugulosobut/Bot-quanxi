"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const story = require("../systems/story");
module.exports = (reg) => {
  reg.add({
    name: "finalhistoria",
    category: "Diversão",
    usage: "[apagar]",
    description: "Consulta ou remove seu final recente de história neste chat",
    run: async (c) => {
      if (c.args.length === 1 && c.args[0] === "apagar") {
        story.clearEnding(c.store, c.chatId, c.actor);
        return "📖 Final recente removido deste chat.";
      }
      if (c.args.length)
        return `📖 Use ${c.prefix}finalhistoria ou ${c.prefix}finalhistoria apagar.`;
      try {
        const result = story.recentEnding(c.store, c.chatId, c.actor);
        if (!result) return "📖 Não há final recente seu neste chat.";
        return `📖 FINAL · ${result.book}\n${result.node.text}\n\nDisponível por até 30 minutos ou até começar outra história. Para remover: ${c.prefix}finalhistoria apagar.`;
      } catch (error) {
        rethrowUnexpected(error);
        return `📖 ${error.message}.`;
      }
    },
  });
  reg.add({
    name: "historias",
    category: "Diversão",
    description: "Lista as aventuras individuais disponíveis",
    run: async (c) =>
      `📚 ARQUIVO DA NÉVOA\n• O sino que esqueceu seu nome — ${c.prefix}historia\n• A carta que chegou amanhã — ${c.prefix}historia farol\n• O mapa das janelas apagadas — ${c.prefix}historia mapa\n• A rádio que esperava a chuva — ${c.prefix}historia radio\nAs três primeiras aventuras têm oito finais cada; a rádio tem dezesseis. Para trocar uma história ativa, use ${c.prefix}historia sair.`,
  });
  reg.add({
    name: "historia",
    category: "Diversão",
    usage: "[farol|mapa|radio|1|2|sair]",
    description:
      "Aventura fictícia individual com escolhas e finais diferentes",
    run: async (c) => {
      if (c.args.length > 1)
        return `📖 Use ${c.prefix}historia, ${c.prefix}historia farol, ${c.prefix}historia mapa, ${c.prefix}historia radio, ${c.prefix}historia 1 ou ${c.prefix}historia sair.`;
      try {
        const result = story.advance(
          c.store,
          c.chatId,
          c.actor,
          (c.args[0] || "").toLowerCase(),
        );
        if (result.closed)
          return result.existed
            ? "📖 Livro fechado. Sua próxima história começará na primeira página."
            : "📖 Não há uma história ativa neste chat.";
        const scene = result.node;
        if (result.ended)
          return `📖 FINAL · ${result.book}\n${scene.text}\n\nFim. Para escolher outra rota, consulte ${c.prefix}historias.`;
        return `📖 ${scene.title.toUpperCase()}\n${scene.text}\n\n1. ${scene.choices[0][0]}\n2. ${scene.choices[1][0]}\n\nEscolha ${c.prefix}historia 1 ou ${c.prefix}historia 2. A página expira após 30 minutos sem nova escolha; ${c.prefix}historia sair fecha o livro.`;
      } catch (e) {
        rethrowUnexpected(e);
        return `📖 ${e.message}.`;
      }
    },
  });
};
