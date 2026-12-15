"use strict";
const { publicGroupMembers } = require("../core/privacy");
module.exports = (reg) => {
  reg.add({
    name: "temporada",
    category: "Jogos",
    permission: "grupo",
    description: "Mostra os pontos ganhos na temporada mensal UTC",
    run: async (c) => {
      const month = new Date().toISOString().slice(0, 7);
      const row = c.store.get(
        "SELECT points FROM season_scores WHERE group_id=? AND user_id=? AND month=?",
        c.chatId,
        c.actor,
        month,
      );
      return c.language === "en"
        ? `⚔️ SEASON ${month} UTC\nYour game points: ${row?.points || 0}. Seasons track points earned after this system was enabled. See ${c.prefix}ranktemporada.`
        : `⚔️ TEMPORADA ${month} UTC\nSeus pontos de jogo: ${row?.points || 0}. Cada temporada acompanha pontos conquistados após a ativação do sistema. Veja ${c.prefix}ranktemporada.`;
    },
  });
  reg.add({
    name: "ranktemporada",
    category: "Jogos",
    permission: "grupo",
    usage: "[AAAA-MM]",
    description: "Ranking de pontos de jogo em uma temporada",
    run: async (c) => {
      const month = c.args[0] || new Date().toISOString().slice(0, 7);
      if (c.args.length > 1 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
        return c.language === "en"
          ? "Use a season such as 2026-12."
          : "Use uma temporada como 2026-12.";
      const rows = c.store.all(
        "SELECT user_id,points FROM season_scores WHERE group_id=? AND month=? ORDER BY points DESC,user_id LIMIT 10",
        c.chatId,
        month,
      );
      if (!rows.length)
        return c.language === "en"
          ? `🌙 No points recorded in ${month} for this group.`
          : `🌙 Nenhum ponto registrado em ${month} neste grupo.`;
      const ids = await publicGroupMembers(
        c,
        rows.map((x) => x.user_id),
        c.language === "en"
          ? "Participant unavailable"
          : "Participante indisponível",
      );
      await c.message.reply(
        (c.language === "en"
          ? `🏆 SEASON ${month} UTC\n`
          : `🏆 TEMPORADA ${month} UTC\n`) +
          rows
            .map(
              (x, i) =>
                `${i + 1}. ${ids[i].label} — ${x.points} ${c.language === "en" ? "points" : "pontos"}`,
            )
            .join("\n"),
        undefined,
        { mentions: ids.map((x) => x.mention).filter(Boolean) },
      );
    },
  });
};
