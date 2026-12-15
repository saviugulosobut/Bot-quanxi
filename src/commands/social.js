"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const { singleMentionError } = require("../core/single-mention");
const social = require("../systems/social");
const englishErrors = new Map([
  ["escolha amizade ou rivalidade", "choose amizade or rivalidade"],
  ["escolha outra pessoa", "choose another person"],
  ["QUANXI não está disponível", "QUANXI is not available"],
  [
    "vocês já possuem esse vínculo fictício",
    "you already share this fictional bond",
  ],
  [
    "a pessoa já tem um convite pendente dessa categoria",
    "this person already has a pending invitation of this kind",
  ],
  ["não há convite válido para você", "you have no valid invitation"],
  [
    "um participante atingiu o limite de vínculos",
    "a participant has reached the bond limit",
  ],
  ["vínculo não encontrado", "bond not found"],
]);
const kindLabel = (type) =>
  type === "amizade" ? "friendship" : type === "rivalidade" ? "rivalry" : type;
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Amor", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowReply(e);
      rethrowUnexpected(e);
      return (
        "🌙 " +
        (c.language === "en"
          ? englishErrors.get(e.message) || e.message
          : e.message) +
        "."
      );
    }
  };
  for (const type of ["amizade", "rivalidade"])
    add({
      name: type === "amizade" ? "convidaramizade" : "convidarrivalidade",
      usage: "@pessoa",
      description: "Envia convite fictício; a outra pessoa decide se aceita",
      run: async (c) => {
        const english = c.language === "en";
        const invalid = singleMentionError(c);
        if (invalid) return invalid;
        const raw = c.message.mentionedIds?.[0],
          target = await c.target();
        if (
          !raw ||
          !target ||
          !c.chat.participants.some((p) => p.id._serialized === raw)
        )
          return english
            ? "Mention a verifiable person in this group."
            : "Marque uma pessoa verificável deste grupo.";
        try {
          social.request(c.store, c.chatId, c.actor, target, type);
        } catch (e) {
          rethrowUnexpected(e);
          return (
            "🌙 " +
            (english ? englishErrors.get(e.message) || e.message : e.message) +
            "."
          );
        }
        const identity = require("../core/privacy").publicResolvedIdentity;
        const label = english ? "Participant" : "Participante";
        const sender = identity(c, c.message.author || c.actor, c.actor, label);
        const recipient = identity(c, raw, target, label);
        await reply(
          c.message,
          english
            ? `🎭 Fictional ${kindLabel(type)} invitation\nFrom: ${sender.label}\nTo: ${recipient.label}\nUse ${c.prefix}aceitarsocial ${type} or ${c.prefix}recusarsocial ${type} within 24 hours.`
            : `🎭 Convite de ${type} fictícia\nDe: ${sender.label}\nPara: ${recipient.label}\nUse ${c.prefix}aceitarsocial ${type} ou ${c.prefix}recusarsocial ${type} em até 24 horas.`,
          undefined,
          { mentions: [sender.mention, recipient.mention].filter(Boolean) },
        );
      },
    });
  for (const [name, accept] of [
    ["aceitarsocial", true],
    ["recusarsocial", false],
  ])
    add({
      name,
      usage: "amizade|rivalidade",
      required: true,
      description: accept
        ? "Aceita seu convite fictício"
        : "Recusa seu convite fictício",
      run: wrap(async (c) => {
        if (c.args.length !== 1)
          return `Use ${c.prefix}${name} amizade|rivalidade.`;
        social.respond(c.store, c.chatId, c.actor, c.args[0], accept);
        if (c.language === "en")
          return accept
            ? "⚔️ Invitation accepted. A new fictional chapter was recorded in this group."
            : "🌙 Invitation declined. The story continues without a bond.";
        return accept
          ? "⚔️ Convite aceito. Um novo capítulo fictício foi registrado neste grupo."
          : "🌙 Convite recusado. A história segue sem vínculo.";
      }),
    });
  add({
    name: "desfazervinculo",
    usage: "amizade|rivalidade @pessoa",
    required: true,
    description: "Remove um vínculo seu neste grupo",
    run: wrap(async (c) => {
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      const target = await c.target();
      if (!target)
        return c.language === "en" ? "Mention the person." : "Marque a pessoa.";
      social.remove(c.store, c.chatId, c.actor, target, c.args[0]);
      return c.language === "en"
        ? "🌙 Fictional bond ended."
        : "🌙 Vínculo fictício encerrado.";
    }),
  });
  add({
    name: "circulo",
    description: "Mostra a quantidade dos seus vínculos fictícios neste grupo",
    run: async (c) => {
      const rows = c.store.all(
        "SELECT kind,COUNT(*) AS n FROM social_links WHERE group_id=? AND (a=? OR b=?) GROUP BY kind",
        c.chatId,
        c.actor,
        c.actor,
      );
      const by = new Map(rows.map((x) => [x.kind, x.n]));
      return c.language === "en"
        ? `⚔️ Your circle in this group\nFriendships: ${by.get("amizade") || 0} · Rivalries: ${by.get("rivalidade") || 0}`
        : `⚔️ Seu círculo neste grupo\nAmizades: ${by.get("amizade") || 0} · Rivalidades: ${by.get("rivalidade") || 0}`;
    },
  });
  add({
    name: "vinculos",
    usage: "[página]",
    description:
      "Lista seus vínculos fictícios neste grupo, com proteção de identidade",
    run: wrap(async (c) => {
      const english = c.language === "en";
      const page = c.args[0] || "1";
      if (!/^[1-9]\d{0,2}$/.test(page) || c.args.length > 1)
        return english
          ? "Choose a page from 1 to 999."
          : "Escolha uma página de 1 a 999.";
      const rows = c.store.all(
        "SELECT kind,a,b,created FROM social_links WHERE group_id=? AND a=? UNION ALL SELECT kind,a,b,created FROM social_links WHERE group_id=? AND b=? ORDER BY created DESC,kind,a,b LIMIT 21 OFFSET ?",
        c.chatId,
        c.actor,
        c.chatId,
        c.actor,
        (Number(page) - 1) * 20,
      );
      if (!rows.length)
        return english
          ? "🌙 You have no bonds on this page."
          : "🌙 Não há vínculos seus nesta página.";
      const visible = rows.slice(0, 20);
      const identities = await require("../core/privacy").publicGroupMembers(
        c,
        visible.map((row) => (row.a === c.actor ? row.b : row.a)),
        english ? "Participant unavailable" : "Participante indisponível",
      );
      const lines = visible.map(
        (row, i) =>
          `${english ? kindLabel(row.kind) : row.kind}: ${identities[i].label} · ${english ? "since" : "desde"} ${new Date(row.created).toISOString().slice(0, 10)}`,
      );
      const next =
        rows.length > 20
          ? `\n${english ? "Next" : "Próxima"}: ${c.prefix}vinculos ${Number(page) + 1}`
          : "";
      await reply(
        c.message,
        `🎭 ${english ? "YOUR BONDS · page" : "SEUS VÍNCULOS · página"} ${page}\n${lines.join("\n")}${next}`,
        undefined,
        { mentions: identities.map((x) => x.mention).filter(Boolean) },
      );
    }),
  });
  add({
    name: "historicosocial",
    usage: "[página]",
    description: "Mostra seus últimos aceites e encerramentos neste grupo",
    run: wrap(async (c) => {
      const english = c.language === "en";
      const page = c.args[0] || "1";
      if (!/^[1-9]\d{0,2}$/.test(page) || c.args.length > 1)
        return english
          ? "Choose a page from 1 to 999."
          : "Escolha uma página de 1 a 999.";
      const rows = c.store.all(
        "SELECT id,kind,event,at FROM social_history WHERE group_id=? AND a=? UNION ALL SELECT id,kind,event,at FROM social_history WHERE group_id=? AND b=? ORDER BY id DESC LIMIT 11 OFFSET ?",
        c.chatId,
        c.actor,
        c.chatId,
        c.actor,
        (Number(page) - 1) * 10,
      );
      if (!rows.length)
        return english
          ? "📜 No records of yours on this page."
          : "📜 Nenhum registro seu nesta página.";
      const lines = rows
        .slice(0, 10)
        .map(
          (row) =>
            `${new Date(row.at).toISOString().slice(0, 10)} · ${english ? kindLabel(row.kind) : row.kind} ${english ? (row.event === "aceito" ? "accepted" : "ended") : row.event === "aceito" ? "aceita" : "encerrada"}`,
        );
      const next =
        rows.length > 10
          ? `\n${english ? "Next" : "Próxima"}: ${c.prefix}historicosocial ${Number(page) + 1}`
          : "";
      return english
        ? `📜 YOUR SOCIAL HISTORY · page ${page}\n${lines.join("\n")}${next}\nRecords from before this feature was enabled were not reconstructed.`
        : `📜 SEU HISTÓRICO SOCIAL · página ${page}\n${lines.join("\n")}${next}\nRegistros anteriores à ativação deste recurso não foram reconstruídos.`;
    }),
  });
};
