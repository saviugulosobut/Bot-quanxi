"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { singleMentionError } = require("../core/single-mention");
const englishInvitationErrors = new Map([
  [
    "escolha casamento, amizade ou rivalidade",
    "choose casamento, amizade or rivalidade",
  ],
  [
    "o pedido precisa pertencer a este grupo",
    "the invitation must belong to this group",
  ],
  [
    "há mais de um pedido desse tipo; marque o destinatário",
    "there is more than one invitation of this kind; mention the recipient",
  ],
]);
const englishKind = (kind) =>
  kind === "casamento"
    ? "marriage"
    : kind === "amizade"
      ? "friendship"
      : kind === "rivalidade"
        ? "rivalry"
        : kind;
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "Amor", permission: "grupo" });
  const error = (e, english) => {
    rethrowUnexpected(e);
    if (english)
      return (
        {
          protected:
            "💍 QUANXI IS NOT AVAILABLE.\nFind someone who agrees to join the game.",
          pending: "This person already has a pending proposal in this group.",
          self: "Choose another person.",
          married: "One of you is already married in this group.",
          "no proposal": "You have no pending proposal.",
          single: "You are not in a fictional marriage in this group.",
        }[e.message] || "Could not complete the operation."
      );
    return (
      {
        protected:
          "💍 QUANXI NÃO ESTÁ DISPONÍVEL.\nTente encontrar alguém que aceite participar da brincadeira.",
        pending: "A pessoa já tem um pedido pendente neste grupo.",
        self: "Escolha outra pessoa.",
        married: "Uma das pessoas já está casada neste grupo.",
        "no proposal": "Você não tem pedido pendente.",
        single: "Você não está em um casamento fictício neste grupo.",
      }[e.message] || "Não foi possível concluir a operação."
    );
  };
  add({
    name: "casar",
    aliases: ["pedido"],
    usage: "@pessoa",
    description: "Envia pedido fictício de casamento",
    run: async (c) => {
      const english = c.language === "en";
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      let target;
      try {
        target = await c.target();
        if (!target)
          return english
            ? "Mention a person whose identity can be verified."
            : "Marque uma pessoa com identidade verificável.";
        if (
          !c.store.protected(target) &&
          !c.chat.participants.some((p) =>
            [target, c.message.mentionedIds?.[0]].includes(p.id._serialized),
          )
        )
          return english
            ? "Mention a person in this group."
            : "Marque uma pessoa deste grupo.";
        c.store.propose(c.chatId, c.actor, target);
      } catch (e) {
        return error(e, english);
      }
      const identity = require("../core/privacy").publicResolvedIdentity;
      const label = english ? "Participant" : "Participante";
      const sender = identity(c, c.message.author || c.actor, c.actor, label);
      const recipient = identity(c, c.message.mentionedIds[0], target, label);
      await c.message.reply(
        english
          ? `💍 Fictional proposal\nFrom: ${sender.label}\nTo: ${recipient.label}\nUse ${c.prefix}aceitar or ${c.prefix}recusar within 24 hours.`
          : `💍 Pedido fictício\nDe: ${sender.label}\nPara: ${recipient.label}\nUse ${c.prefix}aceitar ou ${c.prefix}recusar em até 24 horas.`,
        undefined,
        { mentions: [sender.mention, recipient.mention].filter(Boolean) },
      );
    },
  });
  add({
    name: "pedidos",
    usage: "[página]",
    description: "Lista seus pedidos e convites pendentes neste grupo",
    run: async (c) => {
      const english = c.language === "en";
      const page = c.args[0] || "1";
      if (c.args.length > 1 || !/^[1-9]\d{0,2}$/.test(page))
        return english
          ? "Choose a page from 1 to 999."
          : "Escolha uma página de 1 a 999.";
      const now = Date.now(),
        cutoff = now - 86400000;
      const rows = c.store.all(
        `SELECT 'casamento' AS kind,sender,recipient,created+86400000 AS expires,NULL AS guild_name FROM proposals
         WHERE group_id=? AND (sender=? OR recipient=?) AND created>=?
         UNION ALL
         SELECT kind,sender,recipient,created+86400000 AS expires,NULL AS guild_name FROM social_requests
         WHERE group_id=? AND (sender=? OR recipient=?) AND created>?
         UNION ALL
         SELECT 'guilda',NULL,i.user_id,i.expires,g.name FROM guild_invites i
         JOIN guilds g ON g.id=i.guild_id
         WHERE i.group_id=? AND i.user_id=? AND i.expires>?
         ORDER BY expires DESC,kind,sender,recipient LIMIT 11 OFFSET ?`,
        c.chatId,
        c.actor,
        c.actor,
        cutoff,
        c.chatId,
        c.actor,
        c.actor,
        cutoff,
        c.chatId,
        c.actor,
        now,
        (Number(page) - 1) * 10,
      );
      if (!rows.length)
        return english
          ? "🌙 You have no pending invitations on this page."
          : "🌙 Você não tem pedidos pendentes nesta página.";
      const visible = rows.slice(0, 10);
      const identities = await require("../core/privacy").publicGroupMembers(
        c,
        visible.map((row) =>
          row.kind === "guilda"
            ? null
            : row.sender === c.actor
              ? row.recipient
              : row.sender,
        ),
        english ? "Participant unavailable" : "Participante indisponível",
      );
      const lines = visible.map((row, index) => {
        const expires = new Date(row.expires)
          .toISOString()
          .slice(0, 16)
          .replace("T", " ");
        if (row.kind === "guilda")
          return english
            ? `Received: invitation to the guild ${row.guild_name} · until ${expires} UTC`
            : `Recebido: convite para a guilda ${row.guild_name} · até ${expires} UTC`;
        const direction =
          row.sender === c.actor
            ? english
              ? "Sent to"
              : "Enviado para"
            : english
              ? "Received from"
              : "Recebido de";
        return `${direction} ${identities[index].label} · ${english ? englishKind(row.kind) : row.kind} · ${english ? "until" : "até"} ${expires} UTC`;
      });
      const next =
        rows.length > 10
          ? `\n${english ? "Next" : "Próxima"}: ${c.prefix}pedidos ${Number(page) + 1}`
          : "";
      return english
        ? `💌 YOUR INVITATIONS · page ${page}\n${lines.join("\n")}${next}\nFor marriage use ${c.prefix}aceitar or ${c.prefix}recusar; for friendship or rivalry use ${c.prefix}aceitarsocial or ${c.prefix}recusarsocial followed by amizade or rivalidade; for a guild use ${c.prefix}aceitarcla or ${c.prefix}recusarcla.\nTo withdraw an invitation: ${c.prefix}retirarpedido amizade [@pessoa].`
        : `💌 SEUS PEDIDOS · página ${page}\n${lines.join("\n")}${next}\nPedidos recebidos: ${c.prefix}aceitar ou ${c.prefix}recusar; para amizade ou rivalidade use ${c.prefix}aceitarsocial ou ${c.prefix}recusarsocial seguido do tipo; para guilda use ${c.prefix}aceitarcla ou ${c.prefix}recusarcla.\nPara retirar um pedido enviado: ${c.prefix}retirarpedido tipo [@pessoa].`;
    },
  });
  add({
    name: "retirarpedido",
    usage: "casamento|amizade|rivalidade [@pessoa]",
    description: "Retira um convite que você enviou neste grupo",
    run: async (c) => {
      const english = c.language === "en";
      const mentions = c.message.mentionedIds || [];
      if (
        c.args.length < 1 ||
        c.args.length > 2 ||
        mentions.length > 1 ||
        (c.args.length === 2 && mentions.length !== 1)
      )
        return `Use ${c.prefix}retirarpedido amizade [@pessoa].`;
      const target = mentions.length ? await c.target() : null;
      if (mentions.length && !target)
        return english
          ? "Could not verify the recipient."
          : "Não foi possível verificar o destinatário.";
      try {
        const removed = require("../systems/invitations").withdraw(
          c.store,
          c.chatId,
          c.actor,
          c.args[0].toLowerCase(),
          target,
        );
        if (english)
          return removed
            ? "🌙 Invitation withdrawn. A notice already sent may still have been received."
            : "🌙 No valid invitation sent by you was found in this group.";
        return removed
          ? "🌙 Pedido retirado. Um aviso enviado anteriormente ainda pode ter sido recebido."
          : "🌙 Nenhum pedido enviado e válido foi encontrado neste grupo.";
      } catch (e) {
        rethrowUnexpected(e);
        return `🌙 ${english ? englishInvitationErrors.get(e.message) || e.message : e.message}.`;
      }
    },
  });
  add({
    name: "aceitar",
    description: "Aceita seu pedido fictício pendente",
    run: async (c) => {
      if (c.args?.length) return `Use ${c.prefix}aceitar.`;
      const english = c.language === "en";
      try {
        c.store.respond(c.chatId, c.actor, true);
        return english
          ? "💍 Proposal accepted. Fictional marriage registered in this group."
          : "💍 Pedido aceito. Casamento fictício registrado neste grupo.";
      } catch (e) {
        return error(e, english);
      }
    },
  });
  add({
    name: "recusar",
    description: "Recusa seu pedido fictício pendente",
    run: async (c) => {
      if (c.args?.length) return `Use ${c.prefix}recusar.`;
      const english = c.language === "en";
      try {
        c.store.respond(c.chatId, c.actor, false);
        return english ? "Proposal declined." : "Pedido recusado.";
      } catch (e) {
        return error(e, english);
      }
    },
  });
  add({
    name: "divorciar",
    description: "Encerra seu casamento fictício",
    run: async (c) => {
      if (c.args?.length) return `Use ${c.prefix}divorciar.`;
      const english = c.language === "en";
      try {
        c.store.divorce(c.chatId, c.actor);
        return english
          ? "Fictional marriage ended."
          : "Casamento fictício encerrado.";
      } catch (e) {
        return error(e, english);
      }
    },
  });
  add({
    name: "casal",
    description: "Mostra seu casamento fictício neste grupo",
    run: async (c) => {
      const english = c.language === "en";
      const p = c.store.partner(c.chatId, c.actor);
      if (!p)
        return english
          ? "You are not in a fictional marriage in this group."
          : "Você não está em um casamento fictício neste grupo.";
      const identities = await require("../core/privacy").publicGroupMembers(
        c,
        [p.a, p.b],
        english ? "Participant unavailable" : "Participante indisponível",
      );
      const text =
        (english ? "💍 Fictional couple: " : "💍 Casal fictício: ") +
        identities.map((i) => i.label).join(english ? " and " : " e ") +
        ".";
      const mentions = identities.map((i) => i.mention).filter(Boolean);
      if (c.message) {
        await c.message.reply(text, undefined, { mentions });
        return;
      }
      return text;
    },
  });
};
