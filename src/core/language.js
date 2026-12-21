"use strict";
const english = Object.freeze({
  Geral: "General",
  "Inteligência artificial": "Artificial intelligence",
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
const icons = Object.freeze({
  Geral: "🧭",
  "Inteligência artificial": "🤖",
  Figurinhas: "🎨",
  YouTube: "🎬",
  Pesquisa: "🔎",
  Administração: "🛡️",
  Grupo: "👥",
  Amor: "💞",
  Jogos: "🎮",
  Diversão: "🎉",
  Economia: "💰",
  RPG: "🗡️",
  Zoeira: "😂",
  Medidores: "📊",
  Utilidades: "🧰",
  Downloads: "📥",
  Internet: "🌐",
  VIP: "💎",
  Ferramentas: "🔧",
  Textos: "📝",
  Dono: "👑",
  Outros: "📦",
});
function categoryIcon(category) {
  return Object.hasOwn(icons, category) ? icons[category] : "✨";
}
module.exports = { categoryLabel, categoryIcon };
