"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const { give } = require("../systems/reputation");
const { publicIdentity, publicGroupMembers } = require("../core/privacy");
const englishErrors = new Map([
  ["escolha outra pessoa deste grupo", "choose another person in this group"],
  ["QUANXI não recebe reputação", "QUANXI does not receive recognition"],
  [
    "você já reconheceu alguém hoje neste grupo",
    "you already recognized someone in this group today",
  ],
]);
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Grupo", permission: "grupo", ...d });
  add({
    name: "reputacao",
    usage: "[@pessoa]",
    description:
      "Mostra seu reconhecimento ou reconhece outra pessoa uma vez por dia UTC neste grupo",
    run: async (c) => {
      const english = c.language === "en";
      if (!c.message.mentionedIds?.length) {
        const n = c.store.get(
          "SELECT COUNT(*) AS n FROM reputation_votes WHERE group_id=? AND recipient=?",
          c.chatId,
          c.actor,
        ).n;
        return english
          ? `🌟 Your recognition in this group: ${n}. One action at a time leaves its mark.`
          : `🌟 Seu reconhecimento neste grupo: ${n}. Uma ação de cada vez deixa sua marca.`;
      }
      const raw = c.message.mentionedIds[0],
        target = await c.target();
      if (
        c.message.mentionedIds.length !== 1 ||
        !target ||
        !c.chat.participants.some((x) => x.id._serialized === raw)
      )
        return english
          ? "Mention one verifiable person in this group."
          : "Marque uma pessoa verificável deste grupo.";
      try {
        const n = give(c.store, c.chatId, c.actor, target);
        const person = await publicIdentity(
          c,
          raw,
          english ? "Participant" : "Participante",
        );
        await reply(
          c.message,
          english
            ? `🌟 ${person.label} received recognition. Total in this group: ${n}. Respect is also a form of strength.`
            : `🌟 ${person.label} recebeu reconhecimento. Total neste grupo: ${n}. Respeito também é uma forma de força.`,
          undefined,
          { mentions: person.mention ? [person.mention] : [] },
        );
      } catch (e) {
        rethrowUnexpected(e);
        rethrowReply(e);
        return (
          "🌙 " +
          (english ? englishErrors.get(e.message) || e.message : e.message) +
          "."
        );
      }
    },
  });
  add({
    name: "rankreputacao",
    description: "Mostra os dez participantes mais reconhecidos neste grupo",
    run: async (c) => {
      const english = c.language === "en";
      const rows = c.store.all(
        "SELECT recipient,COUNT(*) AS n FROM reputation_votes WHERE group_id=? GROUP BY recipient ORDER BY n DESC,recipient LIMIT 10",
        c.chatId,
      );
      if (!rows.length)
        return english
          ? "🌙 This group's recognition board is still empty."
          : "🌙 O quadro de reconhecimento ainda está vazio.";
      const people = await publicGroupMembers(
        c,
        rows.map((r) => r.recipient),
        english ? "Participant unavailable" : "Participante indisponível",
      );
      await reply(
        c.message,
        (english ? "🌟 GROUP RECOGNITION\n" : "🌟 RECONHECIMENTO DO GRUPO\n") +
          rows.map((r, i) => `${i + 1}. ${people[i].label}: ${r.n}`).join("\n"),
        undefined,
        { mentions: people.map((x) => x.mention).filter(Boolean) },
      );
    },
  });
  reg.add({
    name: "favoritar",
    category: "Utilidades",
    usage: "comando|remover comando",
    required: true,
    description: "Guarda ou remove um comando dos seus favoritos",
    run: async (c) => {
      const english = c.language === "en";
      const remove = c.args[0] === "remover";
      if (c.args.length !== (remove ? 2 : 1))
        return english
          ? `Use ${c.prefix}favoritar comando or ${c.prefix}favoritar remover comando.`
          : `Use ${c.prefix}favoritar comando ou ${c.prefix}favoritar remover comando.`;
      const token = c.args[remove ? 1 : 0];
      const name = (
          token.startsWith(c.prefix) ? token.slice(c.prefix.length) : token
        ).toLowerCase(),
        command = reg.get(name);
      if (!command)
        return english
          ? "Choose an existing command."
          : "Escolha um comando existente.";
      if (remove) {
        const r = c.store.run(
          "DELETE FROM favorites WHERE user_id=? AND command=?",
          c.actor,
          command.name,
        );
        return r.changes
          ? english
            ? "🌙 Removed from your favorites."
            : "🌙 Removido dos seus favoritos."
          : english
            ? "That command was not on your list."
            : "Esse comando não estava na sua lista.";
      }
      if (
        c.store.get(
          "SELECT COUNT(*) AS n FROM favorites WHERE user_id=?",
          c.actor,
        ).n >= 20 &&
        !c.store.get(
          "SELECT 1 FROM favorites WHERE user_id=? AND command=?",
          c.actor,
          command.name,
        )
      )
        return english
          ? "Your list has 20 favorites. Remove one to make room."
          : "Sua lista tem 20 favoritos. Remova um para abrir espaço.";
      c.store.run(
        "INSERT OR IGNORE INTO favorites VALUES(?,?,?)",
        c.actor,
        command.name,
        Date.now(),
      );
      return english
        ? `⚔️ ${c.prefix}${command.name} saved to your list.`
        : `⚔️ ${c.prefix}${command.name} guardado na sua lista.`;
    },
  });
  reg.add({
    name: "favoritos",
    category: "Utilidades",
    description: "Lista seus comandos favoritos",
    run: async (c) => {
      const english = c.language === "en";
      const rows = c.store
        .all(
          "SELECT command FROM favorites WHERE user_id=? ORDER BY added",
          c.actor,
        )
        .filter((r) => reg.get(r.command));
      return rows.length
        ? (english ? "⚔️ YOUR FAVORITES\n" : "⚔️ SEUS FAVORITOS\n") +
            rows
              .map((r) => reg.format(reg.get(r.command), c.prefix, c.language))
              .join("\n")
        : english
          ? `Your list is empty. Use ${c.prefix}favoritar comando.`
          : `Sua lista está vazia. Use ${c.prefix}favoritar comando.`;
    },
  });
};
