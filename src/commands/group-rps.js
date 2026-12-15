"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const game = require("../systems/group-rps");
const {
  publicResolvedIdentity,
  publicGroupMembers,
} = require("../core/privacy");
const { reply, rethrowReply } = require("../core/reply");

module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (error) {
      rethrowReply(error);
      rethrowUnexpected(error);
      return `🎲 ${error.message}.`;
    }
  };
  add({
    name: "desafiarpedra",
    usage: "@pessoa",
    description: "Convida alguém para jokenpô com escolhas privadas",
    run: wrap(async (c) => {
      const raw = c.message.mentionedIds?.[0],
        guest = await c.target();
      if (
        c.message.mentionedIds?.length !== 1 ||
        !guest ||
        !raw ||
        !c.chat.participants.some((p) => p.id._serialized === raw)
      )
        return "Marque uma pessoa verificável deste grupo.";
      game.open(c.store, c.chatId, c.actor, guest);
      const person = publicResolvedIdentity(c, raw, guest);
      await reply(
        c.message,
        `🎲 ${person.label}, você recebeu um convite de jokenpô. Use ${c.prefix}aceitarpedra para jogar ou ${c.prefix}fecharpedra para recusar.`,
        undefined,
        { mentions: person.mention ? [person.mention] : [] },
      );
    }),
  });
  add({
    name: "aceitarpedra",
    description: "Aceita seu convite de jokenpô neste grupo",
    run: wrap(async (c) => {
      if (c.args?.length) return `Use ${c.prefix}aceitarpedra.`;
      const code = game.accept(c.store, c.chatId, c.actor);
      const privatePrefix = c.store.setting("global", "prefix", "!");
      return `🎲 Convite aceito! Cada participante envie ao bot no privado: ${privatePrefix}jogarpedra ${code} pedra|papel|tesoura. As escolhas só aparecem após as duas jogadas. Depois, use ${c.prefix}pedraatual no grupo.`;
    }),
  });
  reg.add({
    name: "jogarpedra",
    category: "Jogos",
    private: true,
    required: true,
    usage: "código pedra|papel|tesoura",
    description: "Envia sua jogada privada para uma partida de jokenpô",
    run: wrap(async (c) => {
      if (c.args.length !== 2)
        return `Use ${c.prefix}jogarpedra código pedra|papel|tesoura.`;
      const result = game.submit(
        c.store,
        c.actor,
        c.args[0],
        c.args[1].toLowerCase(),
      );
      if (!result.complete)
        return "🎲 Jogada registrada. Aguarde a outra pessoa; sua escolha continua privada.";
      const groupPrefix = c.store.setting(
        result.group,
        "group:prefix",
        c.store.setting("global", "prefix", "!"),
      );
      return `🎲 As duas jogadas foram registradas. No grupo, use ${groupPrefix}pedraatual para revelar o resultado.`;
    }),
  });
  add({
    name: "pedraatual",
    description: "Mostra o estado ou resultado da partida de jokenpô do grupo",
    run: wrap(async (c) => {
      const status = game.status(c.store, c.chatId);
      if (status.phase === "invited") {
        const [guest] = await publicGroupMembers(
          c,
          [status.guest],
          "Pessoa convidada",
        );
        return `🎲 Convite aguardando ${guest.label}. Use ${c.prefix}aceitarpedra ou ${c.prefix}fecharpedra.`;
      }
      if (status.phase === "playing") {
        const privatePrefix = c.store.setting("global", "prefix", "!");
        return `🎲 Jogadas registradas: ${status.submitted}/2. No privado do bot: ${privatePrefix}jogarpedra ${status.code} pedra|papel|tesoura. As escolhas continuam privadas.`;
      }
      const identities = await publicGroupMembers(c, [
        status.host,
        status.guest,
      ]);
      const winner =
        status.winner === status.host ? identities[0] : identities[1];
      const text = `🏆 JOKENPÔ DO GRUPO\n${identities[0].label}: ${status.choices[0]}\n${identities[1].label}: ${status.choices[1]}\n${status.winner ? `${winner.label} venceu e recebeu 1 ponto.` : "Empate; ninguém recebeu ponto."}\nPara iniciar outra partida, um participante pode usar ${c.prefix}fecharpedra.`;
      return text;
    }),
  });
  add({
    name: "fecharpedra",
    description: "Participante recusa ou encerra a partida de jokenpô",
    run: wrap(async (c) => {
      if (c.args?.length) return `Use ${c.prefix}fecharpedra.`;
      const phase = game.close(c.store, c.chatId, c.actor);
      return phase === "finished"
        ? "🌙 Partida encerrada; o resultado já registrado permanece no ranking."
        : "🌙 Convite ou partida encerrado sem pontuação.";
    }),
  });
};
