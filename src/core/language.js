"use strict";
const english = Object.freeze({
  Geral: "General",
  Figurinhas: "Stickers",
  YouTube: "YouTube",
  Pesquisa: "Search",
  Administração: "Administration",
  Grupo: "Group",
  Amor: "Relationships",
  Jogos: "Games",
  Diversão: "Fun",
  Economia: "Economy",
  RPG: "RPG",
  Zoeira: "Humor",
  Medidores: "Meters",
  Utilidades: "Utilities",
  Downloads: "Downloads",
  Internet: "Internet",
  VIP: "VIP",
  Ferramentas: "Tools",
  Textos: "Text",
  Dono: "Owner",
  Outros: "Other",
});
function categoryLabel(category, language) {
  return language === "en" ? english[category] || category : category;
}
module.exports = { categoryLabel };
