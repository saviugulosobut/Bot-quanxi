"use strict";
const roulette = require("../systems/roulette");

module.exports = (reg) => {
  const free = (name) => (reg.names.has(name) ? "tb" + name : name);
  reg.add({
    name: free("roleta"),
    aliases: reg.names.has("roletarussa") ? [] : ["roletarussa"],
    category: "Jogos",
    permission: "grupo",
    botAdmin: true,
    description:
      "Roleta-russa de 6 rodadas: se a bala sair, você fica 5 minutos sem falar",
    run: async (c) => {
      const en = c.language === "en";
      // Com banco, o tambor é global e persistente: a rodada não depende de
      // quem puxa. Sem banco (só em testes antigos) usa o tambor individual.
      // O router já descarta mensagens repetidas (message_receipts); o
      // requestId é uma segunda barreira contra reentrega.
      const messageId = c.message?.id?._serialized;
      const result = c.store
        ? roulette.pullGlobal(c.store, {
            requestId: messageId ? `roleta:${messageId}` : undefined,
          })
        : roulette.pull(c.chatId, c.actor);
      const header = `🔫 ${en ? "Round" : "Rodada"} ${result.round}/${roulette.ROUNDS}`;
      const spin = result.fresh
        ? en
          ? "The cylinder spins...\n"
          : "O tambor gira...\n"
        : "";
      if (result.state === "click")
        return `${header}\n${spin}*click* ${
          en
            ? `You survived. Pull again with ${c.prefix}roleta.`
            : `Você sobreviveu. Puxe de novo com ${c.prefix}roleta.`
        }`;
      if (result.state === "empty")
        return `${header}\n${spin}🏆 ${
          en
            ? "Six rounds survived. The cylinder was empty."
            : "Sobreviveu às 6 rodadas. O tambor estava vazio."
        }`;
      if (c.actor === c.ownerId)
        return `${header}\n${spin}💥 BANG! ${
          en
            ? "The bullet fired, but the owner is immune."
            : "A bala saiu, mas o dono é imune."
        }`;
      if (!result.repeated) roulette.mute(c.chatId, c.actor);
      return `${header}\n${spin}💥 BANG! ${
        en
          ? "Silenced for 5 minutes. Messages sent in that time will be deleted."
          : "Você está em silêncio por 5 minutos. Mensagens enviadas nesse tempo serão apagadas."
      }`;
    },
  });
};
