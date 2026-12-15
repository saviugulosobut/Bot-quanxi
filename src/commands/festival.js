"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { festivalProgress, claimFestival } = require("../systems/events");
const englishErrors = Object.freeze({
  "o festival exige um grupo": "the festival requires a group",
  "o festival não está ativado neste grupo":
    "the festival is not enabled in this group",
  "você já resgatou o festival neste mês":
    "you already claimed the festival reward this month",
  "a meta de 30 pontos do grupo ainda não foi alcançada":
    "the group has not reached 30 points yet",
  "são necessárias pelo menos duas pessoas com pontos no grupo":
    "at least two people need points in this group",
  "você precisa conquistar ao menos três pontos neste grupo":
    "you need at least three points in this group",
});

module.exports = (reg) => {
  reg.add({
    name: "eventofestival",
    category: "Grupo",
    permission: "admin",
    usage: "on|off",
    description: "Ativa o festival mensal de jogos e economia neste grupo",
    run: async (c) => {
      if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
        return `Use ${c.prefix}eventofestival on|off.`;
      c.store.setSetting(c.chatId, "event:festival", c.args[0]);
      if (c.language === "en")
        return c.args[0] === "on"
          ? `⚓ Fog Festival enabled in this group. Check ${c.prefix}festival.`
          : "🌙 Fog Festival disabled in this group.";
      return c.args[0] === "on"
        ? `⚓ Festival da Névoa ativado neste grupo. Acompanhe com ${c.prefix}festival.`
        : "🌙 Festival da Névoa desativado neste grupo.";
    },
  });
  reg.add({
    name: "festival",
    category: "Economia",
    permission: "grupo",
    description: "Mostra a meta mensal do Festival da Névoa",
    run: async (c) => {
      const p = festivalProgress(c.store, c.chatId, c.actor);
      if (c.language === "en") {
        const status = p.enabled
          ? "active"
          : "disabled; an administrator can enable it";
        return `🎪 FOG FESTIVAL · ${p.month} UTC · ${status}\nGroup: ${p.groupPoints}/${p.groupTarget} game points · ${p.participants} participant(s) with points (minimum 2).\nYou: ${p.ownPoints}/${p.ownTarget} points in this group.\n${p.claimed ? "You already claimed the 50 fictional blades this month." : `Once the goals are met, use ${c.prefix}coletarfestival to claim ${p.reward} fictional blades.`}\nEach person may claim once per UTC month across all groups.`;
      }
      const status = p.enabled
        ? "ativo"
        : "desativado; um administrador pode ativar";
      return `🎪 FESTIVAL DA NÉVOA · ${p.month} UTC · ${status}\nGrupo: ${p.groupPoints}/${p.groupTarget} pontos de jogos · ${p.participants} pessoa(s) com pontos (mínimo 2).\nVocê: ${p.ownPoints}/${p.ownTarget} pontos neste grupo.\n${p.claimed ? "Você já resgatou as 50 lâminas fictícias neste mês." : `Ao cumprir as metas, use ${c.prefix}coletarfestival para receber ${p.reward} lâminas fictícias.`}\nO resgate é limitado a uma vez por pessoa no mês, somando todos os grupos.`;
    },
  });
  reg.add({
    name: "coletarfestival",
    category: "Economia",
    permission: "grupo",
    description:
      "Resgata a recompensa mensal do festival quando as metas forem atingidas",
    run: async (c) => {
      if (c.args?.length)
        return c.language === "en"
          ? `Use ${c.prefix || "!"}coletarfestival without additional text.`
          : `Use ${c.prefix || "!"}coletarfestival sem texto adicional.`;
      try {
        const p = claimFestival(c.store, c.chatId, c.actor);
        if (c.language === "en")
          return `🎪 The Fog Festival goal is complete. ${p.reward} fictional blades reached your wallet; your reward for this month is recorded.`;
        return `🎪 O placar da Névoa fechou a meta. ${p.reward} lâminas fictícias chegaram à sua carteira; a recompensa deste mês ficou registrada.`;
      } catch (error) {
        rethrowUnexpected(error);
        if (c.language === "en")
          return `🎪 ${englishErrors[error.message] || "this action is unavailable"}.`;
        return `🎪 ${error.message}.`;
      }
    },
  });
};
