"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { claimGift } = require("../systems/birthdays");

const englishErrors = new Map([
  ["o presente exige um grupo", "this gift requires a group"],
  ["data inválida", "the current date is invalid"],
  [
    "a data cadastrada neste grupo não é hoje em UTC",
    "your date registered in this group is not today in UTC",
  ],
  [
    "você já resgatou o presente neste ano UTC",
    "you already claimed this gift this UTC year",
  ],
]);
module.exports = (reg) => {
  reg.add({
    name: "presenteaniversario",
    category: "Economia",
    permission: "grupo",
    description: "Resgata presente anual na data cadastrada neste grupo",
    run: async (c) => {
      if (c.args.length) return `Use ${c.prefix}presenteaniversario.`;
      try {
        const gift = claimGift(c.store, c.chatId, c.actor);
        return c.language === "en"
          ? `🎂 A small gift from Quanxi: ${gift.reward} fictional blades. Wallet: ${gift.before} → ${gift.after}. One claim per UTC year across all groups.`
          : `🎂 Quanxi deixou um presente: ${gift.reward} lâminas fictícias. Carteira: ${gift.before} → ${gift.after}. Um resgate por ano UTC entre todos os grupos.`;
      } catch (error) {
        rethrowUnexpected(error);
        return `🎂 ${c.language === "en" ? englishErrors.get(error.message) || "this gift is unavailable" : error.message}.`;
      }
    },
  });
};
