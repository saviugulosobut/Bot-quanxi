"use strict";
const crypto = require("node:crypto");
const { asset } = require("../systems/media");
const pick = (list) => list[crypto.randomInt(list.length)];
async function withArt(c, art, caption) {
  if (c.client) {
    try {
      await c.client.sendMessage(c.chatId, asset(art), {
        caption,
        mediaUploadTimeoutMs: 2000,
      });
      return;
    } catch {
      /* Sem imagem, o texto ainda sai. */
    }
  }
  return caption;
}
module.exports = function (reg) {
  reg.add({
    name: "quanxi",
    category: "Diversão",
    description: "Uma foto dela com uma fala",
    run: (c) =>
      withArt(
        c,
        pick(["menu", "vip", "jogos", "rpg", "amor", "goodbye"]),
        "⚔️ " +
          pick([
            "Ignorância é uma bênção.",
            "Me acorda só se alguém estiver morrendo. E mesmo assim, pensa bem.",
            "Tenho quatro namoradas e nenhuma paciência.",
            "Tu fala demais pra quem tá ao alcance da minha espada.",
            "Já vi impérios caírem. Teu drama não me assusta.",
            "Chega mais perto. Não, menos.",
          ]),
      ),
  });
  reg.add({
    name: "gn",
    aliases: ["boanoite"],
    category: "Diversão",
    description: "Boa noite, do jeito dela",
    run: (c) => withArt(c, "pelucia", "🌙 gn"),
  });
  reg.add({
    name: "avisoentrada",
    category: "Geral",
    permission: "grupo",
    description: "Apresenta o bot e mostra o caminho do menu",
    run: (c) =>
      withArt(
        c,
        "welcome",
        `╭━━〔 ⚔️ *QUANXI* 〕━━╮\n┃ _Cheguei. Não façam barulho._\n┃\n┃ Sou a Quanxi: jogos, RPG, economia,\n┃ figurinhas, música e moderação.\n┃\n┃ 📜 ${c.prefix}menu › tudo que eu faço\n┃ ❓ ${c.prefix}ajuda comando › como usar\n╰━━〔 🏹 _se comportem_ 〕━━╯`,
      ),
  });
  reg.add({
    name: "???",
    hidden: true,
    category: "Dono",
    permission: "dono",
    description: "Menu secreto",
    run: (c) =>
      withArt(
        c,
        "amor",
        `╭━━〔 🖤 *SÓ NÓS DOIS* 〕━━╮\n┃ _Tu achou. Claro que achou._\n┣━━ *Controle*\n${[
          ["status", "como eu tô"],
          ["maintenance on|off", "me põe pra dormir"],
          ["antispam on|off", "freio dos comandos"],
          ["setcooldown 1500", "tempo entre comandos"],
          ["banuser @pessoa", "essa pessoa não me usa mais"],
          ["unbanuser @pessoa", "perdoa"],
          ["addvip @pessoa", "dá VIP"],
          ["backup", "guarda tudo"],
          ["restart", "me acorda de novo"],
          ["shutdown", "me desliga"],
        ]
          .map(([cmd, text]) => `┃ ${c.prefix}${cmd} › ${text}`)
          .join("\n")}\n╰━━〔 🏹 _leal até o fim_ 〕━━╯`,
      ),
  });
};
