"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const guilds = require("../systems/guilds");
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "RPG", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowReply(e);
      rethrowUnexpected(e);
      return `⚔️ ${e.message}.`;
    }
  };
  add({
    name: "criarcla",
    usage: "nome",
    required: true,
    description: "Cria uma guilda neste grupo; exige ficha de RPG",
    run: wrap(async (c) => {
      const name = c.text.trim().replace(/\s+/g, " ");
      guilds.create(c.store, c.chatId, c.actor, name);
      return `⚔️ A guilda ${name} abriu as portas neste grupo. Use ${c.prefix}convidarcla @pessoa para reunir a equipe.`;
    }),
  });
  add({
    name: "cla",
    aliases: ["guilda"],
    description: "Mostra a guilda da qual você participa neste grupo",
    run: wrap(async (c) => {
      const g = guilds.getMembership(c.store, c.chatId, c.actor);
      if (!g)
        return `Você ainda não participa de uma guilda aqui. Use ${c.prefix}criarcla nome.`;
      const n = c.store.get(
        "SELECT COUNT(*) AS n FROM guild_members WHERE guild_id=?",
        g.id,
      ).n;
      return `⚔️ GUILDA ${g.name}\nMembros: ${n}/20 · Cofre: ${g.treasury} lâminas\n${g.leader === c.actor ? "Você lidera esta guilda." : "Você é integrante."}`;
    }),
  });
  add({
    name: "convidarcla",
    usage: "@pessoa",
    description: "Líder convida alguém do grupo por 24 horas",
    run: wrap(async (c) => {
      const raw = c.message.mentionedIds?.[0],
        id = await c.target();
      if (
        !id ||
        !raw ||
        c.message.mentionedIds.length !== 1 ||
        !c.chat.participants.some((p) => p.id._serialized === raw)
      )
        return "Marque uma pessoa verificável deste grupo.";
      const name = guilds.invite(c.store, c.chatId, c.actor, id);
      const identity = require("../core/privacy").publicResolvedIdentity(
        c,
        raw,
        id,
      );
      await reply(
        c.message,
        `⚔️ ${identity.label}, a guilda ${name} deixou um convite. Use ${c.prefix}aceitarcla ou ${c.prefix}recusarcla em até 24 horas.`,
        undefined,
        { mentions: identity.mention ? [identity.mention] : [] },
      );
    }),
  });
  add({
    name: "aceitarcla",
    description: "Aceita seu convite de guilda neste grupo",
    run: wrap(async (c) => {
      if (c.args?.length)
        return `Use ${c.prefix}aceitarcla sem texto adicional.`;
      return `⚔️ Você entrou na guilda ${guilds.accept(c.store, c.chatId, c.actor)}. A mesa ganhou mais uma cadeira.`;
    }),
  });
  add({
    name: "convitescla",
    usage: "[página]",
    description: "Líder consulta convites ativos da guilda neste grupo",
    run: wrap(async (c) => {
      const guild = guilds.getMembership(c.store, c.chatId, c.actor);
      if (!guild || guild.leader !== c.actor)
        return "🌙 Apenas o líder pode consultar convites da guilda.";
      const page = c.args[0] || "1";
      if (c.args.length > 1 || !/^[1-9]\d{0,2}$/.test(page))
        return "Escolha uma página de 1 a 999.";
      const rows = c.store.all(
        "SELECT user_id,expires FROM guild_invites WHERE guild_id=? AND group_id=? AND expires>? ORDER BY expires DESC,user_id LIMIT 11 OFFSET ?",
        guild.id,
        c.chatId,
        Date.now(),
        (Number(page) - 1) * 10,
      );
      if (!rows.length)
        return "🌙 Não há convites ativos da sua guilda nesta página.";
      const visible = rows.slice(0, 10);
      const people = await require("../core/privacy").publicGroupMembers(
        c,
        visible.map((x) => x.user_id),
      );
      const lines = visible.map(
        (x, i) =>
          `${people[i].label} · até ${new Date(x.expires).toISOString().slice(0, 16).replace("T", " ")} UTC`,
      );
      return `💌 CONVITES DA GUILDA · página ${page}\n${lines.join("\n")}${rows.length > 10 && Number(page) < 999 ? `\nPróxima: ${c.prefix}convitescla ${Number(page) + 1}` : ""}\nPara retirar: ${c.prefix}retirarconvitecla @pessoa.`;
    }),
  });
  add({
    name: "retirarconvitecla",
    usage: "@pessoa",
    required: true,
    description: "Líder retira convite ativo da sua guilda",
    run: wrap(async (c) => {
      if (c.message.mentionedIds?.length !== 1)
        return "Marque uma pessoa verificável.";
      const target = await c.target();
      if (!target) return "Marque uma pessoa verificável.";
      return guilds.withdrawInvite(c.store, c.chatId, c.actor, target)
        ? "🌙 Convite retirado. Um aviso enviado anteriormente ainda pode ter sido recebido."
        : "🌙 Nenhum convite válido dessa guilda foi encontrado para a pessoa.";
    }),
  });
  add({
    name: "recusarcla",
    description: "Recusa seu convite de guilda neste grupo",
    run: wrap(async (c) => {
      if (c.args?.length)
        return `Use ${c.prefix}recusarcla sem texto adicional.`;
      return guilds.declineInvite(c.store, c.chatId, c.actor)
        ? "🌙 Convite de guilda recusado neste grupo."
        : "🌙 Nenhum convite de guilda válido para você neste grupo.";
    }),
  });
  add({
    name: "saircla",
    description: "Sai da guilda ou encerra a guilda vazia",
    run: wrap(async (c) => {
      if (c.args?.length) return `Use ${c.prefix}saircla sem texto adicional.`;
      guilds.leave(c.store, c.chatId, c.actor);
      return "⚔️ Seu registro na guilda foi encerrado.";
    }),
  });
  add({
    name: "lidercla",
    usage: "@integrante",
    description: "Transfere a liderança para outro membro da guilda",
    run: wrap(async (c) => {
      const raw = c.message.mentionedIds?.[0],
        id = await c.target();
      if (
        !id ||
        c.message.mentionedIds?.length !== 1 ||
        !c.chat.participants.some((p) => p.id._serialized === raw)
      )
        return "Marque alguém deste grupo.";
      guilds.transferLeadership(c.store, c.chatId, c.actor, id);
      const identity = require("../core/privacy").publicResolvedIdentity(
        c,
        raw,
        id,
      );
      await reply(
        c.message,
        `⚔️ ${identity.label} agora lidera a guilda.`,
        undefined,
        { mentions: identity.mention ? [identity.mention] : [] },
      );
    }),
  });
  for (const [name, fn] of [
    ["doarcla", guilds.deposit],
    ["sacarcla", guilds.withdraw],
  ])
    add({
      name,
      usage: "valor",
      required: true,
      description:
        name === "doarcla"
          ? "Move lâminas da carteira para o cofre"
          : "Líder retira lâminas do cofre para a própria carteira",
      run: wrap(async (c) => {
        if (c.args.length !== 1) return `Use ${c.prefix}${name} valor.`;
        const left = fn(c.store, c.chatId, c.actor, c.args[0]);
        return `🏦 Movimento concluído. Cofre da guilda: ${left} lâminas fictícias.`;
      }),
    });
  add({
    name: "expedicao",
    usage: "[cisterna|jardim|estacao|arquivo]",
    description: "Líder abre expedição de guilda para 2 a 5 jogadores",
    run: wrap(async (c) => {
      const dungeon = c.args[0] || "cisterna";
      if (c.args.length > 1 || !Object.hasOwn(guilds.DUNGEONS, dungeon))
        return `Escolha cisterna, jardim, estacao ou arquivo. Exemplo: ${c.prefix}expedicao jardim.`;
      const name = guilds.openRaid(
        c.store,
        c.chatId,
        c.actor,
        Date.now(),
        dungeon,
      );
      return `⚔️ ${name} abriu a rota ${guilds.DUNGEONS[dungeon].title}. Integrantes: ${c.prefix}entraexpedicao. O líder inicia com ${c.prefix}iniciaexpedicao.`;
    }),
  });
  add({
    name: "entraexpedicao",
    description: "Entra na expedição antes do início",
    run: wrap(async (c) => {
      if (c.args?.length)
        return `Use ${c.prefix}entraexpedicao sem texto adicional.`;
      return `⚔️ Você entrou. Equipe: ${guilds.joinRaid(c.store, c.chatId, c.actor)}/5.`;
    }),
  });
  add({
    name: "iniciaexpedicao",
    description: "Líder inicia a batalha cooperativa",
    run: wrap(async (c) => {
      if (c.args?.length)
        return `Use ${c.prefix}iniciaexpedicao sem texto adicional.`;
      const r = guilds.startRaid(c.store, c.chatId, c.actor);
      const dungeon = guilds.DUNGEONS[r.dungeon] || guilds.DUNGEONS.cisterna;
      return `⚔️ ${dungeon.enemy} desperta em ${dungeon.title}: ${r.boss} HP. Equipe: ${r.team} HP. O líder joga primeiro com ${c.prefix}turno atacar|proteger|curar.${dungeon.cooperation ? " Proteger prepara +6 de dano para o próximo ataque da equipe; o bônus não acumula e curar não o consome." : ""}`;
    }),
  });
  add({
    name: "expedicaoatual",
    description: "Mostra o estado e o próximo turno da expedição da sua guilda",
    run: wrap(async (c) => {
      const raid = guilds.raidStatus(c.store, c.chatId, c.actor);
      const dungeon = guilds.DUNGEONS[raid.dungeon];
      if (raid.phase === "joining")
        return `⚔️ ${dungeon.title} · equipe: ${raid.players}/5. Integrantes usam ${c.prefix}entraexpedicao; o líder inicia com ${c.prefix}iniciaexpedicao.`;
      const [next] = await require("../core/privacy").publicGroupMembers(
        c,
        [raid.next],
        "Integrante",
      );
      const text = `⚔️ ${dungeon.title} · rodada ${raid.round}\n${dungeon.enemy}: ${raid.boss} HP · Equipe: ${raid.team} HP${dungeon.cooperation ? (raid.focusReady ? "\nBônus preparado: +6 no próximo ataque." : "\nProteger prepara +6 no próximo ataque da equipe.") : ""}\nPróximo turno: ${next.label}. Use ${c.prefix}turno atacar|proteger|curar. Após dois minutos sem ação, o líder pode usar ${c.prefix}passarexpedicao.`;
      if (next.mention) {
        await reply(c.message, text, undefined, { mentions: [next.mention] });
        return;
      }
      return text;
    }),
  });
  add({
    name: "passarexpedicao",
    description: "Líder passa um turno de expedição parado por dois minutos",
    run: wrap(async (c) => {
      if (c.args?.length)
        return `Use ${c.prefix}passarexpedicao sem texto adicional.`;
      const raid = guilds.skipRaidTurn(c.store, c.chatId, c.actor);
      const [next] = await require("../core/privacy").publicGroupMembers(
        c,
        [raid.next],
        "Integrante",
      );
      const text = `🌙 Turno passado. Criatura: ${raid.boss} HP · Equipe: ${raid.team} HP · Rodada ${raid.round}. Próximo turno: ${next.label}.`;
      if (next.mention) {
        await reply(c.message, text, undefined, { mentions: [next.mention] });
        return;
      }
      return text;
    }),
  });
  add({
    name: "turno",
    usage: "atacar|proteger|curar",
    required: true,
    description: "Joga seu turno na expedição da guilda",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}turno atacar|proteger|curar.`;
      const r = guilds.raidTurn(c.store, c.chatId, c.actor, c.args[0]);
      if (r.result === "won")
        return `🏆 ${guilds.DUNGEONS[r.dungeon].title}: vitória da equipe. Cada um dos ${r.players} integrantes recebeu ${r.reward} lâminas e ${r.xp} XP. O livro da guilda registra a vitória.`;
      if (r.result === "lost")
        return "🌙 A equipe recuou. A próxima expedição poderá abrir após o intervalo de 24 horas.";
      const [next] = await require("../core/privacy").publicGroupMembers(
        c,
        [r.next],
        "Integrante",
      );
      const action = r.healed
        ? `Cura: +${r.healed} HP (1 poção)`
        : `Golpe: ${r.damage}`;
      const focus = r.focusUsed
        ? " Bônus cooperativo usado: +6 de dano."
        : r.focusReady
          ? " Bônus preparado: +6 no próximo ataque da equipe."
          : "";
      const text = `⚔️ ${action} · Dano recebido: ${r.incoming} · Criatura: ${r.boss} HP · Equipe: ${r.team} HP · Rodada ${r.round}.${focus} Próximo turno: ${next.label}.`;
      if (next.mention) {
        await reply(c.message, text, undefined, { mentions: [next.mention] });
        return;
      }
      return text;
    }),
  });
  add({
    name: "fecharexpedicao",
    description: "Líder encerra a expedição sem distribuir prêmios",
    run: wrap(async (c) => {
      if (c.args?.length)
        return `Use ${c.prefix}fecharexpedicao sem texto adicional.`;
      guilds.endRaid(c.store, c.chatId, c.actor);
      return "⚔️ Expedição encerrada. Ninguém recebeu recompensa.";
    }),
  });
  add({
    name: "historicoexpedicao",
    description: "Mostra os últimos resultados das expedições da sua guilda",
    run: wrap(async (c) => {
      const guild = guilds.getMembership(c.store, c.chatId, c.actor);
      if (!guild) return "Você não pertence a uma guilda neste grupo.";
      const rows = c.store.all(
        "SELECT dungeon,result,players,reward,xp,completed FROM guild_raid_history WHERE guild_id=? ORDER BY id DESC LIMIT 10",
        guild.id,
      );
      if (!rows.length)
        return "📜 Ainda não há expedições concluídas neste livro.";
      return (
        "📜 EXPEDIÇÕES · " +
        guild.name +
        "\n" +
        rows
          .map(
            (r) =>
              `${new Date(r.completed).toISOString().slice(0, 10)} · ${guilds.DUNGEONS[r.dungeon]?.title || r.dungeon} · ${{ won: "vitória", lost: "derrota", cancelled: "encerrada" }[r.result]} · ${r.players} participantes${r.result === "won" ? ` · ${r.reward} lâminas e ${r.xp} XP por pessoa` : ""}`,
          )
          .join("\n")
      );
    }),
  });
  add({
    name: "extratocla",
    description: "Mostra as últimas movimentações do cofre da sua guilda",
    run: wrap(async (c) => {
      const g = guilds.getMembership(c.store, c.chatId, c.actor);
      if (!g) return "Você não pertence a uma guilda neste grupo.";
      const rows = c.store.all(
        "SELECT actor,action,amount,created FROM guild_ledger WHERE guild_id=? ORDER BY id DESC LIMIT 10",
        g.id,
      );
      if (!rows.length) return "🏦 O livro do cofre ainda está vazio.";
      const labels = await require("../core/privacy").publicGroupMembers(
        c,
        rows.map((x) => x.actor),
      );
      await reply(
        c.message,
        "🏦 COFRE · " +
          g.name +
          " (registros após ativação)\n" +
          rows
            .map(
              (x, i) =>
                `${labels[i].label}: ${x.action === "deposit" ? "depósito" : "retirada"} de ${x.amount} lâminas · ${new Date(x.created).toISOString().slice(0, 10)}`,
            )
            .join("\n"),
        undefined,
        { mentions: labels.map((x) => x.mention).filter(Boolean) },
      );
    }),
  });
};
