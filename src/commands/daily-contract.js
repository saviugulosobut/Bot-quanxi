"use strict";
const contract = require("../systems/daily-contract");
const englishScenes = require("../content/daily-contract-en");
const { rethrowUnexpected } = require("../core/rule-error");
if (englishScenes.length !== contract.SCENARIOS.length)
  throw Error("Traduções do contrato diário incompletas.");
const errors = {
  "escolha 1, 2 ou 3": "choose 1, 2 or 3",
  "a data não corresponde ao contrato atual em UTC":
    "the date does not match today's UTC contract",
  "você já respondeu ao contrato de hoje; consulte contrato":
    "you already answered today's contract; check contrato",
};

module.exports = (reg) => {
  reg.add({
    name: "contrato",
    category: "Economia",
    description: "Mostra o desafio diário de raciocínio de Quanxi",
    run: async (c) => {
      const english = c.language === "en";
      if (c.args?.length) return `Use ${c.prefix}contrato.`;
      const view = contract.today(c.store, c.actor);
      if (view.selected !== null)
        return english
          ? `⚔️ QUANXI CONTRACT · ${view.date} UTC\nYour answer ${view.selected} is recorded: ${view.won ? "correct; 25 fictional blades were credited" : "incorrect; no blades were credited"}. One attempt per person per UTC day across chats.`
          : `⚔️ CONTRATO DE QUANXI · ${view.date} UTC\nSua resposta registrada foi ${view.selected}: ${view.won ? "correta; 25 lâminas fictícias foram creditadas" : "incorreta; nenhuma lâmina foi creditada"}. Uma tentativa por pessoa em cada dia UTC, somando todas as conversas.`;
      const scene = english ? englishScenes[view.index] : view.scenario;
      const options = scene.options
        .map((text, i) => `${i + 1}. ${text}`)
        .join("\n");
      return english
        ? `⚔️ QUANXI CONTRACT · ${view.date} UTC\n${scene.title}\n${scene.text}\n${options}\nOne attempt per person per UTC day across chats; a correct answer earns 25 fictional blades. Reply with ${c.prefix}respondercontrato ${view.date} 1 (replace 1 with your choice).`
        : `⚔️ CONTRATO DE QUANXI · ${view.date} UTC\n${scene.title}\n${scene.text}\n${options}\nUma tentativa por pessoa em cada dia UTC, somando todas as conversas; o acerto rende 25 lâminas fictícias. Responda com ${c.prefix}respondercontrato ${view.date} 1 (troque 1 pela sua escolha).`;
    },
  });
  reg.add({
    name: "respondercontrato",
    category: "Economia",
    usage: "AAAA-MM-DD 1|2|3",
    required: true,
    description: "Registra uma resposta para o contrato do dia UTC",
    run: async (c) => {
      if (c.args.length !== 2)
        return `Use ${c.prefix}respondercontrato ${c.language === "en" ? "YYYY" : "AAAA"}-MM-DD 1|2|3.`;
      try {
        const result = contract.answer(c.store, c.actor, c.args[0], c.args[1]);
        if (c.language === "en")
          return `⚔️ ${result.won ? "Correct: 25 fictional blades credited." : "Incorrect: no blades credited."}\n${englishScenes[result.index].explanation}\nResult recorded for ${result.date} UTC. Check ${c.prefix}contrato if this reply is lost.`;
        return `⚔️ ${result.won ? "Resposta correta: 25 lâminas fictícias creditadas." : "Resposta incorreta: nenhuma lâmina creditada."}\n${result.explanation}\nResultado registrado em ${result.date} UTC. Consulte ${c.prefix}contrato se esta resposta se perder.`;
      } catch (error) {
        rethrowUnexpected(error);
        return `⚔️ ${c.language === "en" ? errors[error.message] || "this action is unavailable" : error.message}.`;
      }
    },
  });
};
