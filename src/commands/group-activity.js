"use strict";
const birthdays = require("../systems/birthdays");
const { singleMentionError } = require("../core/single-mention");
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Grupo", permission: "grupo", ...d });
  add({
    name: "contador",
    description: "Conta os participantes do grupo",
    run: async (c) =>
      c.language === "en"
        ? `👥 ${c.chat.participants.length} participants.`
        : `👥 ${c.chat.participants.length} participantes.`,
  });
  add({
    name: "rankgrupo",
    aliases: ["topchat", "listonline"],
    description: "Ranking de atividade registrada; não mede presença online",
    run: async (c) => {
      const english = c.language === "en";
      const rows = c.store.all(
        "SELECT user_id, COUNT(*) AS n FROM command_history WHERE chat_id=? AND at>=? GROUP BY user_id ORDER BY n DESC LIMIT 10",
        c.chatId,
        Date.now() - 7 * 86400000,
      );
      if (!rows.length)
        return english
          ? "No command activity in the last 7 days."
          : "Nenhuma atividade de comandos nos últimos 7 dias.";
      const identities = await require("../core/privacy").publicGroupMembers(
        c,
        rows.map((x) => x.user_id),
        english ? "Participant unavailable" : "Participante indisponível",
      );
      const ids = identities.map((x) => x.mention).filter(Boolean);
      await c.message.reply(
        (english
          ? "👥 Commands in the last 7 days (not online presence)\n"
          : "👥 Comandos nos últimos 7 dias (não é presença online)\n") +
          rows
            .map((r, i) => `${i + 1}. ${identities[i].label} — ${r.n}`)
            .join("\n"),
        undefined,
        { mentions: ids },
      );
    },
  });
  add({
    name: "atividade",
    description: "Mostra sua atividade de comandos nesta semana",
    run: async (c) => {
      const n = c.store.get(
        "SELECT COUNT(*) AS n FROM command_history WHERE chat_id=? AND user_id=? AND at>=?",
        c.chatId,
        c.actor,
        Date.now() - 7 * 86400000,
      ).n;
      return c.language === "en"
        ? `⚔️ You used ${n} command(s) in this group in the last 7 days.`
        : `⚔️ Você usou ${n} comando(s) neste grupo nos últimos 7 dias.`;
    },
  });
  add({
    name: "aniversario",
    usage: "[DD/MM|off]",
    description: "Registra seu aniversário ou lista os próximos no grupo",
    run: async (c) => {
      const english = c.language === "en";
      const key = "birthday:" + c.actor;
      if (c.text === "off") {
        c.store.run(
          "DELETE FROM settings WHERE scope=? AND key=?",
          c.chatId,
          key,
        );
        return english ? "Birthday removed." : "Data removida.";
      }
      if (c.text) {
        const date = /^(\d{2})\/(\d{2})$/.exec(c.text);
        if (!date) return "Use DD/MM.";
        const [d, m] = date.slice(1).map(Number),
          check = new Date(Date.UTC(2000, m - 1, d));
        if (check.getUTCDate() !== d || check.getUTCMonth() !== m - 1)
          return english ? "Invalid date." : "Data inválida.";
        c.store.setSetting(c.chatId, key, c.text);
        return english
          ? `🎂 Birthday registered in this group. On that date in UTC, if the economy and command are enabled, you can use ${c.prefix}presenteaniversario once per year across all groups.`
          : `🎂 Aniversário registrado neste grupo. Na data em UTC, se a economia e o comando estiverem ativos, você pode usar ${c.prefix}presenteaniversario uma vez por ano entre todos os grupos.`;
      }
      const rows = birthdays.upcoming(c.store, c.chatId);
      if (!rows.length)
        return english
          ? "No birthdays registered."
          : "Nenhum aniversário registrado.";
      const identities = await require("../core/privacy").publicGroupMembers(
        c,
        rows.map((x) => x.key.slice(9)),
        english ? "Participant unavailable" : "Participante indisponível",
      );
      const ids = identities.map((x) => x.mention).filter(Boolean);
      await c.message.reply(
        (english
          ? "🎂 Upcoming birthdays (UTC)\n"
          : "🎂 Próximos aniversários (UTC)\n") +
          rows.map((x, i) => `${identities[i].label} — ${x.value}`).join("\n"),
        undefined,
        { mentions: ids },
      );
    },
  });
  add({
    name: "totag",
    usage: "@pessoa [mensagem]",
    permission: "admin",
    description: "Envia uma menção selecionada",
    run: async (c) => {
      const ids = c.message.mentionedIds || [];
      if (!ids.length) return "Marque os participantes.";
      const members = new Set(c.chat.participants.map((p) => p.id._serialized));
      if (ids.some((id) => !members.has(id)))
        return "Marque apenas participantes deste grupo.";
      const { resolvePhones, isOwner } = require("../core/privacy");
      const phones = await resolvePhones(c.client, ids);
      let text = c.text;
      for (let i = 0; i < ids.length; i++) {
        if (phones[i] && !isOwner(c.store, c.ownerId, phones[i])) continue;
        for (const id of [ids[i], phones[i]]) {
          const number = /^(\d+)@(?:c\.us|lid)$/.exec(id || "")?.[1];
          if (number)
            text = text.replace(
              new RegExp(`@${number}(?!\\d)`, "g"),
              "Participante",
            );
        }
      }
      await c.client.sendMessage(c.chatId, text, { mentions: ids });
    },
  });
  add({
    name: "add",
    usage: "@pessoa",
    permission: "admin",
    botAdmin: true,
    description:
      "Adiciona uma pessoa marcada; respeita as preferências de entrada",
    run: async (c) => {
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      const id = await c.target();
      if (!id) return "Marque uma pessoa verificável.";
      const result = await c.chat.addParticipants([id], {
        autoSendInviteV4: false,
      });
      const status =
        result && typeof result === "object" && Object.hasOwn(result, id)
          ? result[id]?.code
          : undefined;
      const replies = {
        200: "O WhatsApp informou que a pessoa foi adicionada.",
        403: "A pessoa só pode entrar por convite. Nenhum convite foi enviado automaticamente.",
        404: "O número informado não está registrado no WhatsApp.",
        408: "A pessoa saiu recentemente e não pode ser adicionada agora.",
        409: "A pessoa já participa deste grupo.",
        417: "A pessoa precisa de convite para entrar nesta comunidade. Nenhum convite foi enviado automaticamente.",
        419: "O grupo está cheio.",
      };
      return Object.hasOwn(replies, status)
        ? replies[status]
        : "⚠️ O WhatsApp não confirmou o resultado. Confira os participantes antes de tentar novamente.";
    },
  });
};
