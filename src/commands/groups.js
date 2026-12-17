"use strict";
const { Poll } = require("../core/whatsapp-values");
const crypto = require("node:crypto");
const { booleanResult } = require("../core/whatsapp-result");
const { singleMentionError } = require("../core/single-mention");
function confirmationSyntax(c, name, operation) {
  if (!c.args?.length) return null;
  const active = operation && operation.expires >= Date.now();
  if (c.language === "en")
    return `Use ${c.prefix}${name} without extra text.${active ? ` The operation remains pending; use ${c.prefix}cancelar to discard it.` : ""}`;
  return `Use ${c.prefix}${name} sem texto adicional.${active ? ` A operação continua pendente; use ${c.prefix}cancelar para descartá-la.` : ""}`;
}
module.exports = (reg) => {
  const add = (d) =>
    reg.add({ ...d, category: "Grupo", permission: d.permission || "grupo" });
  add({
    name: "groupinfo",
    description: "Informações do grupo",
    run: async (c) =>
      `👥 ${c.chat.name}\nParticipantes: ${c.chat.participants.length}`,
  });
  add({
    name: "regras",
    description: "Mostra as regras deste grupo",
    run: async (c) =>
      c.store.setting(c.chatId, "rules", "Nenhuma regra configurada."),
  });
  add({
    name: "setregras",
    usage: "texto",
    permission: "admin",
    description: "Define as regras do grupo",
    required: true,
    run: async (c) => {
      c.store.setSetting(c.chatId, "rules", c.text);
      return "⚔️ Regras atualizadas.";
    },
  });
  for (const kind of ["welcome", "goodbye"])
    add({
      name: kind,
      usage: "on|off",
      permission: "admin",
      description: `Ativa ou desativa ${kind === "welcome" ? "boas-vindas" : "despedidas"}`,
      run: async (c) => {
        if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
          return `Use ${c.prefix}${kind} on|off`;
        c.store.setSetting(c.chatId, kind, c.args[0]);
        return "⚔️ Configuração salva.";
      },
    });
  for (const [name, key] of [
    ["setwelcome", "welcome_text"],
    ["setgoodbye", "goodbye_text"],
  ])
    add({
      name,
      usage: "mensagem",
      permission: "admin",
      description: "Define a mensagem do grupo",
      required: true,
      run: async (c) => {
        c.store.setSetting(c.chatId, key, c.text);
        return "⚔️ Mensagem salva.";
      },
    });
  add({
    name: "linkgroup",
    aliases: ["grupolink"],
    description: "Mostra o convite do grupo",
    permission: "admin",
    botAdmin: true,
    run: async (c) =>
      `https://chat.whatsapp.com/${await c.chat.getInviteCode()}`,
  });
  add({
    name: "listadmin",
    description: "Lista administradores",
    run: async (c) => {
      const raw = c.chat.participants
        .filter((p) => p.isAdmin || p.isSuperAdmin)
        .map((p) => p.id._serialized);
      const identities = await require("../core/privacy").publicIdentities(
        c,
        raw,
        "Administrador",
      );
      const ids = identities.map((x) => x.mention).filter(Boolean);
      await c.message.reply(
        "👑 Administradores:\n" + identities.map((x) => x.label).join("\n"),
        undefined,
        { mentions: ids },
      );
    },
  });
  for (const name of ["promote", "demote"])
    add({
      name,
      usage: "@pessoa",
      description: `Solicita ${name === "promote" ? "promoção" : "rebaixamento"} com confirmação`,
      permission: "admin",
      botAdmin: true,
      run: async (c) => {
        const invalid = singleMentionError(c);
        if (invalid) return invalid;
        const raw = c.message.mentionedIds?.[0],
          id = await c.target();
        if (!id || !raw) return "Marque uma pessoa verificável.";
        if (
          name === "demote" &&
          (require("../core/privacy").isOwner(c.store, c.ownerId, id) ||
            id === c.botId)
        )
          return "⚠️ O dono e o bot estão protegidos.";
        if (
          !c.chat.participants.some(
            (p) => p.id._serialized === raw || p.id._serialized === id,
          )
        )
          return "Participante não encontrado no grupo.";
        c.pending.set(`${c.chatId}:${c.actor}`, {
          type: name,
          raw,
          id,
          expires: Date.now() + 60000,
        });
        return `⚠️ Confirme com ${c.prefix}confirmar em 60 segundos ou use ${c.prefix}cancelar.`;
      },
    });
  add({
    name: "warn",
    usage: "@pessoa",
    permission: "admin",
    description: "Adiciona um aviso",
    run: async (c) => {
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      const id = await c.target();
      const raw = c.message.mentionedIds?.[0];
      if (!id || !raw) return "Marque uma pessoa verificável.";
      if (
        require("../core/privacy").isOwner(c.store, c.ownerId, id) ||
        id === c.botId ||
        c.store.protected(id)
      )
        return "⚠️ O proprietário e o bot estão protegidos de advertências.";
      if (
        !c.chat.participants.some((p) => [id, raw].includes(p.id._serialized))
      )
        return "Marque uma pessoa deste grupo.";
      const count = c.store.tx(() => {
        c.store.run(
          "INSERT INTO warnings VALUES(?,?,1) ON CONFLICT(group_id,user_id) DO UPDATE SET count=count+1",
          c.chatId,
          id,
        );
        c.store.run(
          "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
          c.chatId,
          c.actor,
          "aviso registrado",
          Date.now(),
        );
        return c.store.get(
          "SELECT count FROM warnings WHERE group_id=? AND user_id=?",
          c.chatId,
          id,
        ).count;
      });
      const [author, target] =
        await require("../core/privacy").publicIdentities(c, [
          c.message.author || c.actor,
          raw,
        ]);
      await c.message.reply(
        `⚠️ Aviso registrado\nResponsável: ${author.label}\nAlvo: ${target.label}\nTotal de avisos neste grupo: ${count}.`,
        undefined,
        { mentions: [author.mention, target.mention].filter(Boolean) },
      );
    },
  });
  add({
    name: "warnings",
    usage: "[@pessoa]",
    description: "Consulta seus avisos ou os de um membro verificável do grupo",
    run: async (c) => {
      const mentions = c.message.mentionedIds || [];
      if (mentions.length > 1) return "Marque apenas uma pessoa deste grupo.";
      let id = c.actor;
      if (mentions.length) {
        id = await c.target();
        if (
          !id ||
          !c.chat.participants.some((p) =>
            [id, mentions[0]].includes(p.id._serialized),
          )
        )
          return "Marque uma pessoa verificável deste grupo.";
      }
      return `⚠️ Avisos: ${c.store.get("SELECT count FROM warnings WHERE group_id=? AND user_id=?", c.chatId, id)?.count || 0}`;
    },
  });
  add({
    name: "resetwarn",
    usage: "@pessoa",
    permission: "admin",
    description: "Remove avisos",
    run: async (c) => {
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      const id = await c.target();
      const raw = c.message.mentionedIds?.[0];
      if (!id || !raw) return "Marque uma pessoa verificável.";
      if (
        !c.chat.participants.some((p) => [id, raw].includes(p.id._serialized))
      )
        return "Marque uma pessoa deste grupo.";
      const removed = c.store.tx(() => {
        const result = c.store.run(
          "DELETE FROM warnings WHERE group_id=? AND user_id=?",
          c.chatId,
          id,
        );
        if (result.changes)
          c.store.run(
            "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
            c.chatId,
            c.actor,
            "avisos removidos",
            Date.now(),
          );
        return result.changes;
      });
      return removed
        ? "⚔️ Avisos removidos neste grupo."
        : "🌙 Essa pessoa não tinha avisos neste grupo.";
    },
  });

  add({
    name: "kick",
    aliases: ["ban"],
    usage: "@pessoa",
    permission: "admin",
    botAdmin: true,
    description: "Solicita remoção de um participante com confirmação",
    run: async (c) => {
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      const raw = c.message.mentionedIds?.[0];
      const id = await c.target();
      if (!id || !raw) return "Marque uma pessoa verificável.";
      if (
        require("../core/privacy").isOwner(c.store, c.ownerId, id) ||
        id === c.botId
      )
        return "⚠️ O dono e o bot não podem ser removidos.";
      if (
        !c.chat.participants.some(
          (p) => p.id._serialized === raw || p.id._serialized === id,
        )
      )
        return "Participante não encontrado no grupo.";
      c.pending.set(`${c.chatId}:${c.actor}`, {
        type: "kick",
        raw,
        id,
        expires: Date.now() + 60000,
      });
      return `⚠️ Confirmar remoção? Use ${c.prefix}confirmar em 60 segundos ou ${c.prefix}cancelar.`;
    },
  });
  add({
    name: "resetlink",
    aliases: ["revoke"],
    permission: "admin",
    botAdmin: true,
    description: "Solicita revogação do convite com confirmação",
    run: async (c) => {
      const invalid = confirmationSyntax(
        c,
        "resetlink",
        c.pending?.get(`${c.chatId}:${c.actor}`),
      );
      if (invalid) return invalid;
      c.pending.set(`${c.chatId}:${c.actor}`, {
        type: "resetlink",
        expires: Date.now() + 60000,
      });
      return `⚠️ Revogar convite? Use ${c.prefix}confirmar em 60 segundos ou ${c.prefix}cancelar.`;
    },
  });
  add({
    name: "confirmar",
    permission: "confirmação",
    description: "Confirma sua operação pendente",
    run: async (c) => {
      const key = `${c.chatId}:${c.actor}`,
        operation = c.pending.get(key);
      const invalid = confirmationSyntax(c, "confirmar", operation);
      if (invalid) return invalid;
      c.pending.delete(key);
      if (!operation || operation.expires < Date.now())
        return "Não há confirmação válida.";
      if (operation.type === "owner") return operation.action();
      if (operation.type === "kick") {
        if (
          require("../core/privacy").isOwner(
            c.store,
            c.ownerId,
            operation.id,
          ) ||
          operation.id === c.botId
        )
          return "⚠️ Alvo protegido.";
        if (
          !c.chat.participants.some(
            (p) =>
              p.id._serialized === operation.raw ||
              p.id._serialized === operation.id,
          )
        )
          return "Participante não encontrado no grupo.";
        await c.chat.removeParticipants([operation.raw]);
        return "⚔️ Solicitação de remoção enviada ao WhatsApp.";
      }
      if (["promote", "demote"].includes(operation.type)) {
        if (
          operation.type === "demote" &&
          (require("../core/privacy").isOwner(
            c.store,
            c.ownerId,
            operation.id,
          ) ||
            operation.id === c.botId)
        )
          return "⚠️ Alvo protegido.";
        if (
          !c.chat.participants.some(
            (p) =>
              p.id._serialized === operation.raw ||
              p.id._serialized === operation.id,
          )
        )
          return "Participante não encontrado no grupo.";
        await c.chat[
          operation.type === "promote"
            ? "promoteParticipants"
            : "demoteParticipants"
        ]([operation.raw]);
        return "⚔️ Solicitação enviada ao WhatsApp.";
      }
      if (operation.type === "resetlink") {
        const newCode = await c.chat.revokeInvite();
        return typeof newCode === "string" && newCode.length > 0
          ? "⚔️ Convite revogado."
          : "⚠️ A solicitação foi enviada, mas o WhatsApp não confirmou o resultado. Confira o convite antes de repetir.";
      }
      return "Operação inválida.";
    },
  });
  add({
    name: "cancelar",
    permission: "confirmação",
    description: "Cancela sua operação pendente",
    run: async (c) => {
      const key = `${c.chatId}:${c.actor}`;
      const invalid = confirmationSyntax(c, "cancelar", c.pending.get(key));
      if (invalid) return invalid;
      return c.pending.delete(key)
        ? "Operação cancelada."
        : "Não há operação pendente.";
    },
  });
  for (const [name, enabled] of [
    ["mute", true],
    ["unmute", false],
  ])
    add({
      name,
      permission: "admin",
      botAdmin: true,
      description: enabled
        ? "Somente admins podem enviar mensagens"
        : "Permite mensagens de todos",
      run: async (c) => {
        const invalid = confirmationSyntax(
          c,
          name,
          c.pending?.get(`${c.chatId}:${c.actor}`),
        );
        if (invalid) return invalid;
        return booleanResult(
          await c.chat.setMessagesAdminsOnly(enabled),
          enabled
            ? c.language === "en"
              ? "🔒 Group closed. Only admins can send messages."
              : "⚔️ Configuração atualizada.\n🔒 Grupo fechado. Só admins podem enviar mensagens."
            : c.language === "en"
              ? "🔓 Group open. Everyone can send messages."
              : "⚔️ Configuração atualizada.\n🔓 Grupo aberto. Todos podem enviar mensagens.",
        );
      },
    });
  add({
    name: "setnamegroup",
    usage: "nome",
    permission: "admin",
    botAdmin: true,
    description: "Altera o nome do grupo",
    required: true,
    run: async (c) =>
      booleanResult(await c.chat.setSubject(c.text), "⚔️ Nome atualizado."),
  });

  for (const name of ["antilink", "antiflood", "antipalavrao"])
    add({
      name,
      usage: "on|off",
      permission: "admin",
      description: "Configura proteção neste grupo",
      run: async (c) => {
        if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
          return `Use ${c.prefix}${name} on|off`;
        c.store.setSetting(c.chatId, name, c.args[0]);
        return "⚔️ Proteção atualizada.";
      },
    });
  add({
    name: "setpalavras",
    usage: "palavra,palavra",
    permission: "admin",
    description: "Define palavras bloqueadas separadas por vírgula",
    required: true,
    run: async (c) => {
      const words = c.text
        .split(",")
        .map((x) => x.trim().toLocaleLowerCase())
        .filter(Boolean);
      if (words.length > 100 || words.some((w) => !/^\p{L}{2,30}$/u.test(w)))
        return "Use até 100 palavras simples separadas por vírgula.";
      c.store.setSetting(c.chatId, "palavras", words.join(","));
      return "⚔️ Lista atualizada.";
    },
  });

  add({
    name: "enquete",
    aliases: ["poll"],
    usage: "pergunta | opção 1 | opção 2",
    description: "Cria enquete de escolha única",
    required: true,
    run: async (c) => {
      const items = c.text.split("|").map((x) => x.trim());
      if (
        items.length < 3 ||
        items.length > 13 ||
        items.some((x) => !x || x.length > 100) ||
        new Set(items.slice(1).map((x) => x.toLowerCase())).size !==
          items.length - 1
      )
        return "Informe uma pergunta e 2 a 12 opções diferentes, separadas por |.";
      await c.client.sendMessage(c.chatId, new Poll(items[0], items.slice(1)));
    },
  });
  for (const [name, hidden] of [
    ["tagall", false],
    ["hidetag", true],
  ])
    add({
      name,
      usage: "[mensagem]",
      permission: "admin",
      description: hidden
        ? "Envia mensagem mencionando o grupo"
        : "Menciona participantes do grupo",
      run: async (c) => {
        const ids = c.chat.participants.map((p) => p.id._serialized);
        let text = c.text || "⚔️ Atenção.";
        if (!hidden) {
          const identities = await require("../core/privacy").publicIdentities(
            c,
            ids,
          );
          text += `\n${identities.map((identity) => identity.label).join(" ")}`;
        }
        await c.client.sendMessage(c.chatId, text, { mentions: ids });
      },
    });
  add({
    name: "sorteio",
    usage: "@pessoa @pessoa ...",
    description: "Sorteia uma das pessoas marcadas",
    run: async (c) => {
      const ids = [...new Set(c.message.mentionedIds || [])];
      if (ids.length < 2) return "Marque pelo menos duas pessoas.";
      if (
        ids.some(
          (id) => !c.chat.participants.some((p) => p.id._serialized === id),
        )
      )
        return "Marque apenas participantes deste grupo.";
      const winner = ids[crypto.randomInt(ids.length)];
      const identity = await require("../core/privacy").publicIdentity(
        c,
        winner,
        "Participante sorteado",
      );
      await c.client.sendMessage(
        c.chatId,
        `🎲 Pessoa sorteada: ${identity.label}`,
        { mentions: identity.mention ? [identity.mention] : [] },
      );
    },
  });
  add({
    name: "comunicados",
    usage: "on|off",
    permission: "admin",
    description: "Aceita ou desativa comunicados globais do bot",
    run: async (c) => {
      if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
        return "Use on ou off.";
      c.store.setSetting(c.chatId, "broadcast", c.args[0]);
      return "⚔️ Preferência salva.";
    },
  });
  add({
    name: "antifake",
    usage: "off|código de país",
    permission: "admin",
    description:
      "Modera mensagens de números fora do código autorizado, sem expulsar",
    run: async (c) => {
      const mode = c.args[0];
      if (
        c.args.length !== 1 ||
        (mode !== "off" && !/^[1-9][0-9]{0,2}$/.test(mode || ""))
      )
        return "Informe off ou um código internacional, como 55.";
      c.store.setSetting(c.chatId, "country_filter", mode);
      return "⚔️ Filtro atualizado.";
    },
  });
  add({
    name: "antispamgrupo",
    usage: "on|off",
    permission: "admin",
    description: "Ativa o filtro de mensagens repetidas",
    run: async (c) => {
      if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
        return "Use on ou off.";
      c.store.setSetting(c.chatId, "repeat_filter", c.args[0]);
      return "⚔️ Filtro atualizado.";
    },
  });
};
