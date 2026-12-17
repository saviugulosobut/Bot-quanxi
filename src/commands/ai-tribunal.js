"use strict";
// Tribunal com juíza de IA: !tribunal "crime" @pessoa e comandos relacionados.
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const { singleMentionError } = require("../core/single-mention");
const privacy = require("../core/privacy");
const ai = require("../systems/ai-trial");
const gemini = require("../systems/gemini");
const { asset } = require("../systems/media");

const SENTENCES = {
  absolvicao: "absolvição: o réu está livre",
  repreensao: "repreensão formal, sem outras consequências",
  advertencia: "advertência registrada no grupo",
  multa: "multa em lâminas fictícias",
  ban: "remoção do grupo",
};

function parseCrime(text) {
  return ai.clean(
    String(text || "")
      .replace(/@\S+/g, " ")
      .replace(/^[\s"'“”‘’«»]+|[\s"'“”‘’«»]+$/g, ""),
    200,
  );
}
function participantOf(c, ids) {
  return c.chat?.participants?.find((p) => ids.includes(p.id?._serialized));
}
function isAdminMember(member) {
  return !!(member && (member.isAdmin || member.isSuperAdmin));
}
function actorIsAdmin(c) {
  return isAdminMember(
    participantOf(c, [c.message?.author, c.actor].filter(Boolean)),
  );
}
function geminiMessage(error) {
  switch (error.code) {
    case "NO_KEY":
      return "A juíza de IA não está configurada neste servidor (GEMINI_API_KEY).";
    case "BUSY":
      return "A juíza está com a pauta cheia. Tente novamente em instantes.";
    case "TIMEOUT":
      return "A juíza demorou demais para decidir. Tente de novo.";
    case "BLOCKED":
      return "A juíza se recusou a julgar este caso. Reformule a acusação.";
    default:
      return "A juíza não conseguiu decidir agora. Tente de novo em instantes.";
  }
}
async function sendArt(c, art, caption, mentions = []) {
  if (c.client && c.chatId && caption.length <= 1024) {
    for (const name of [`tribunal-${art}`, "jogos"]) {
      try {
        await c.client.sendMessage(c.chatId, asset(name), {
          caption,
          mentions,
          mediaUploadTimeoutMs: 2000,
        });
        return;
      } catch {
        /* tenta a próxima arte e, por fim, o texto */
      }
    }
  }
  await reply(c.message, caption, undefined, { mentions });
}
async function identity(c, raw, label) {
  const [one] = await privacy.publicGroupMembers(c, [raw], label);
  return one;
}

function sentenceLine(state) {
  const v = state.verdict;
  if (v.sentence === "multa")
    return `multa de ${v.fineApplied} lâmina(s) fictícia(s)${v.fineApplied < v.fine ? " (a carteira não cobria tudo)" : ""}`;
  if (v.sentence !== "ban") return SENTENCES[v.sentence];
  if (state.banState === "scheduled")
    return "REMOÇÃO em 60 segundos, salvo recurso ou perdão de um administrador";
  if (state.banState === "pardoned") return "remoção perdoada";
  return "REMOÇÃO recomendada. Um administrador decide a execução";
}
async function verdictText(c, state, N) {
  const defendant = await identity(c, state.defendantRaw, "Réu");
  const v = state.verdict;
  const jury = ai.tally(state);
  const lines = [
    `⚖️ SENTENÇA · Caso #${state.caseId}`,
    `Réu: ${defendant.label}`,
    `Acusação: “${state.crime}”`,
  ];
  if (jury.culpado + jury.inocente)
    lines.push(`Júri: ${jury.culpado} culpado × ${jury.inocente} inocente`);
  lines.push(
    `Veredito: ${v.verdict === "culpado" ? "CULPADO" : "INOCENTE"}${v.verdict === "culpado" ? ` · gravidade ${v.severity}/5` : ""}`,
  );
  if (v.ruling) lines.push(`“${v.ruling}”`);
  if (v.reasoning) lines.push(`Motivo: ${v.reasoning}`);
  lines.push(`Pena: ${sentenceLine(state)}.`);
  if (v.accuserFine)
    lines.push(`Acusação de má-fé: o acusador pagou ${v.accuserFine} lâmina(s).`);
  if (v.verdict === "culpado" && !state.appealed)
    lines.push(`O réu pode recorrer uma vez com ${c.prefix}${N.apelar}.`);
  return {
    text: lines.join("\n"),
    mentions: defendant.mention ? [defendant.mention] : [],
  };
}

async function removeDefendant(c, state, N) {
  let chat = c.chat;
  if (c.message && c.client) {
    const lookup = await require("../core/chat-lookup").lookupChat(
      c.client,
      c.message,
      { timeoutMs: 5000, isActive: c.isActive },
    );
    if (lookup.status === "ok") chat = lookup.chat;
    else return "⚠️ Não consegui reverificar o grupo; a remoção foi cancelada.";
  }
  const member = chat?.participants?.find((p) =>
    [state.defendantRaw, state.defendant].includes(p.id?._serialized),
  );
  if (!member) return "🌙 O réu já saiu do grupo.";
  if (
    isAdminMember(member) ||
    privacy.isOwner(c.store, c.ownerId, state.defendant) ||
    state.defendant === c.botId ||
    c.store.protected(state.defendant)
  )
    return "⚠️ O réu está protegido e não pode ser removido.";
  await chat.removeParticipants([state.defendantRaw]);
  c.store.run(
    "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
    c.chatId,
    null,
    `tribunal IA: remoção solicitada (caso ${state.caseId})`,
    Date.now(),
  );
  ai.markBan(c.store, c.chatId, "executed");
  return "⚔️ Sentença cumprida: solicitação de remoção enviada ao WhatsApp.";
}
function scheduleBan(c, state, N) {
  const caseId = state.caseId,
    at = state.verdict.at;
  const timer = setTimeout(async () => {
    try {
      if (c.isActive && !c.isActive()) return;
      const now = ai.current(c.store, c.chatId);
      if (
        !now ||
        now.caseId !== caseId ||
        now.phase !== "closed" ||
        now.banState !== "scheduled" ||
        now.verdict?.at !== at
      )
        return;
      const text = await removeDefendant(c, now, N);
      await c.client.sendMessage(c.chatId, `⚖️ Caso #${caseId}: ${text}`);
    } catch {
      /* Sem resultado confirmado; o estado permanece consultável. */
    }
  }, ai.BAN_DELAY);
  timer.unref?.();
}

async function openCase(c, N) {
  if (ai.mode(c.store, c.chatId) === "off")
    return `⚖️ O tribunal com juíza de IA está desativado aqui. Um administrador pode ativar com ${c.prefix}${N.tribunalconfig} modo sugestao.`;
  if (!gemini.available())
    return "⚖️ A juíza de IA não está configurada neste servidor (falta GEMINI_API_KEY).";
  const invalid = singleMentionError(c);
  if (invalid) return invalid;
  const raw = c.message.mentionedIds[0];
  const id = await c.target();
  if (!id) return "Marque uma pessoa verificável.";
  if (
    privacy.isOwner(c.store, c.ownerId, id) ||
    id === c.botId ||
    c.store.protected(id)
  )
    return "⚠️ O proprietário e o bot são intocáveis neste tribunal.";
  const member = participantOf(c, [raw, id]);
  if (!member) return "Marque uma pessoa deste grupo.";
  const crime = parseCrime(c.text);
  const state = ai.open(c.store, c.chatId, {
    crime,
    accuser: c.actor,
    accuserRaw: c.message.author || c.actor,
    defendant: id,
    defendantRaw: raw,
    defendantIsAdmin: isAdminMember(member),
  });
  const defendant = await identity(c, raw, "Réu");
  const text = `⚖️ TRIBUNAL DA QUANXI · Caso #${state.caseId}
Réu: ${defendant.label}
Acusação: “${state.crime}”

1) O réu se defende com ${c.prefix}${N.defesa} texto
2) Testemunhas: ${c.prefix}${N.depor} texto
3) Júri popular: ${c.prefix}${N.jurar} culpado|inocente
4) Depois de 90 segundos, ou da defesa, o acusador pede ${c.prefix}${N.sentenca}.
O caso expira em 30 minutos. Os textos do caso são enviados ao Gemini (Google) e guardados só até o fim do caso.`;
  await sendArt(
    c,
    "abertura",
    text,
    defendant.mention ? [defendant.mention] : [],
  );
}

let NAMES = null;
function register(reg) {
  const free = (name) => (reg.names.has(name) ? "tb" + name : name);
  const N = {};
  for (const n of [
    "defesa",
    "depor",
    "jurar",
    "sentenca",
    "apelar",
    "executarsentenca",
    "perdoar",
    "caso",
    "fichacriminal",
    "ranktribunal",
    "tribunalconfig",
    "menutribunal",
  ])
    N[n] = free(n);
  N.tribunal = "tribunal";
  NAMES = N;
  const add = (d) =>
    reg.add({ category: "Jogos", permission: "grupo", ...d, name: N[d.name] });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (error) {
      rethrowReply(error);
      rethrowUnexpected(error);
      return `⚖️ ${error.message}.`;
    }
  };

  add({
    name: "defesa",
    usage: "texto",
    example: "Eu estava dormindo, não fui eu.",
    required: true,
    description: "Réu apresenta sua defesa à juíza de IA",
    run: wrap(async (c) => {
      ai.defend(c.store, c.chatId, c.actor, c.text);
      return `🛡️ Defesa registrada. Quem acusou ou um admin pode pedir ${c.prefix}${N.sentenca}.`;
    }),
  });
  add({
    name: "depor",
    usage: "texto",
    example: "Vi ele mandar o mesmo áudio dez vezes.",
    required: true,
    description: "Testemunha adiciona um depoimento ao caso",
    run: wrap(async (c) => {
      const state = ai.testify(c.store, c.chatId, c.actor, c.text);
      return `📜 Depoimento registrado (${state.witnesses.length}/5).`;
    }),
  });
  add({
    name: "jurar",
    usage: "culpado|inocente",
    example: "culpado",
    required: true,
    description: "Vota como jurado; o júri influencia a juíza",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}${N.jurar} culpado ou inocente.`;
      const state = ai.vote(
        c.store,
        c.chatId,
        c.actor,
        c.args[0].toLowerCase(),
      );
      const t = ai.tally(state);
      return `🗳️ Voto registrado. Júri: ${t.culpado} culpado × ${t.inocente} inocente.`;
    }),
  });

  async function deliberate(c, appeal) {
    const isAdmin = actorIsAdmin(c);
    const snapshot = appeal
      ? ai.startAppeal(c.store, c.chatId, c.actor)
      : ai.beginJudgment(c.store, c.chatId, c.actor, isAdmin);
    const previous = appeal ? snapshot.verdict : undefined;
    let output;
    try {
      await reply(
        c.message,
        appeal
          ? "⚖️ A Corte de Apelação está reavaliando o caso…"
          : "⚖️ A juíza Quanxi está deliberando…",
      );
      output = await ai.judge(
        snapshot,
        ai.record(c.store, c.chatId, snapshot.defendant),
        { previous },
      );
    } catch (error) {
      ai.abortJudgment(c.store, c.chatId);
      if (error instanceof gemini.GeminiError)
        return `⚖️ ${geminiMessage(error)}`;
      throw error;
    }
    const decision = ai.decide(output, {
      jury: ai.tally(snapshot),
      record: ai.record(c.store, c.chatId, snapshot.defendant),
      economy: c.store.setting(c.chatId, "feature:Economia", "on") !== "off",
      canBan:
        !snapshot.defendantIsAdmin &&
        !privacy.isOwner(c.store, c.ownerId, snapshot.defendant) &&
        snapshot.defendant !== c.botId &&
        !c.store.protected(snapshot.defendant),
      previous,
    });
    let state;
    try {
      state = ai.finishJudgment(c.store, c.chatId, snapshot, decision, {
        actor: c.actor,
        mode: ai.mode(c.store, c.chatId),
        appeal: !!appeal,
      });
    } catch (error) {
      ai.abortJudgment(c.store, c.chatId);
      throw error;
    }
    const out = await verdictText(c, state, N);
    await sendArt(
      c,
      state.verdict.sentence === "ban"
        ? "ban"
        : state.verdict.verdict === "culpado"
          ? "culpado"
          : "inocente",
      out.text,
      out.mentions,
    );
    if (state.banState === "scheduled") scheduleBan(c, state, N);
  }
  add({
    name: "sentenca",
    description: "Pede a sentença da juíza de IA (Gemini)",
    run: wrap(async (c) => {
      if (c.args.length)
        return `Use ${c.prefix}${N.sentenca} sem texto adicional.`;
      return deliberate(c, false);
    }),
  });
  add({
    name: "apelar",
    description: "Réu condenado recorre uma vez à Corte de Apelação",
    run: wrap(async (c) => {
      if (c.args.length) return `Use ${c.prefix}${N.apelar} sem texto adicional.`;
      return deliberate(c, true);
    }),
  });

  add({
    name: "executarsentenca",
    permission: "admin",
    botAdmin: true,
    description: "Admin confirma a remoção recomendada pela juíza",
    run: wrap(async (c) => {
      const state = ai.current(c.store, c.chatId);
      if (
        !state ||
        state.phase !== "closed" ||
        state.verdict?.sentence !== "ban"
      )
        return "Não há remoção recomendada no momento.";
      if (!["recommended", "scheduled"].includes(state.banState))
        return "Esta remoção já foi resolvida.";
      const member = participantOf(c, [state.defendantRaw, state.defendant]);
      if (!member) return "O réu já saiu do grupo.";
      if (
        isAdminMember(member) ||
        privacy.isOwner(c.store, c.ownerId, state.defendant) ||
        state.defendant === c.botId
      )
        return "⚠️ O réu está protegido e não pode ser removido.";
      c.pending.set(`${c.chatId}:${c.actor}`, {
        type: "kick",
        raw: state.defendantRaw,
        id: state.defendant,
        expires: Date.now() + 60000,
      });
      return `⚠️ Confirmar a remoção do réu do caso #${state.caseId}? Use ${c.prefix}confirmar em 60 segundos ou ${c.prefix}cancelar.`;
    }),
  });
  add({
    name: "perdoar",
    permission: "admin",
    description: "Admin perdoa a sentença atual e reverte a pena",
    run: wrap(async (c) => {
      const state = ai.pardon(c.store, c.chatId);
      return `🕊️ Perdão concedido no caso #${state.caseId}: pena revertida.`;
    }),
  });
  add({
    name: "caso",
    description: "Mostra o caso em andamento no tribunal de IA",
    run: wrap(async (c) => {
      const state = ai.current(c.store, c.chatId);
      if (!state)
        return `⚖️ Sem caso em andamento. Abra um com ${c.prefix}tribunal "crime" @pessoa.`;
      const defendant = await identity(c, state.defendantRaw, "Réu");
      const t = ai.tally(state);
      const phase = {
        open: "aberto",
        judging: "em deliberação",
        closed: "julgado",
      }[state.phase];
      await reply(
        c.message,
        `⚖️ Caso #${state.caseId} (${phase})\nRéu: ${defendant.label}\nAcusação: “${state.crime}”\nDefesa: ${state.defense ? "apresentada" : "pendente"} · Depoimentos: ${state.witnesses.length}/5 · Júri: ${t.culpado} culpado × ${t.inocente} inocente`,
        undefined,
        { mentions: defendant.mention ? [defendant.mention] : [] },
      );
    }),
  });
  add({
    name: "fichacriminal",
    usage: "[@pessoa]",
    example: "@pessoa",
    description: "Mostra a ficha criminal no tribunal de IA",
    run: wrap(async (c) => {
      let id = c.actor,
        raw = c.message.author || c.actor;
      if (c.message.mentionedIds?.length) {
        const invalid = singleMentionError(c);
        if (invalid) return invalid;
        raw = c.message.mentionedIds[0];
        id = await c.target();
        if (!id || !participantOf(c, [raw, id]))
          return "Marque uma pessoa verificável deste grupo.";
      }
      const r = ai.record(c.store, c.chatId, id);
      const profile =
        r.bans > 0 || r.convictions >= 5
          ? "Procurado(a) pela névoa"
          : r.convictions >= 3
            ? "Reincidente"
            : r.convictions >= 1
              ? "Suspeito(a)"
              : "Ficha limpa";
      const who = await identity(c, raw, "Participante");
      await reply(
        c.message,
        `📁 FICHA CRIMINAL · ${who.label}\nCondenações: ${r.convictions} · Absolvições: ${r.acquittals}\nMultas pagas: ${r.fines} lâmina(s) fictícia(s) · Remoções recomendadas: ${r.bans}\nPerfil: ${profile}`,
        undefined,
        { mentions: who.mention ? [who.mention] : [] },
      );
    }),
  });
  add({
    name: "ranktribunal",
    description: "Ranking de condenados e de absolvidos do grupo",
    run: wrap(async (c) => {
      const r = ai.ranking(c.store, c.chatId);
      const ids = [...r.convicted, ...r.acquitted].map((x) => x.id);
      if (!ids.length) return "⚖️ Nenhum caso julgado neste grupo ainda.";
      const people = await privacy.publicGroupMembers(
        c,
        ids,
        "Participante indisponível",
      );
      let index = 0;
      const list = (rows) =>
        rows.length
          ? rows
              .map((x, i) => `${i + 1}. ${people[index++].label} — ${x.n}`)
              .join("\n")
          : "—";
      const first = list(r.convicted);
      const second = list(r.acquitted);
      await reply(
        c.message,
        `🏛️ RANKING DO TRIBUNAL\n\nMais condenados:\n${first}\n\nMais absolvidos:\n${second}`,
        undefined,
        { mentions: people.map((p) => p.mention).filter(Boolean) },
      );
    }),
  });
  add({
    name: "tribunalconfig",
    usage: "modo off|sugestao|auto | limpar",
    example: "modo sugestao",
    permission: "admin",
    description: "Configura o tribunal de IA (modo e histórico)",
    run: wrap(async (c) => {
      const [what, value, extra] = c.args;
      if (what === "limpar" && c.args.length === 1) {
        ai.clearHistory(c.store, c.chatId);
        return "⚖️ Histórico e caso atual do tribunal apagados neste grupo.";
      }
      if (
        what === "modo" &&
        ["off", "sugestao"].includes(value) &&
        c.args.length === 2
      ) {
        c.store.setSetting(c.chatId, "aitrial:mode", value);
        return value === "off"
          ? "⚖️ Tribunal de IA desativado."
          : "⚖️ Modo sugestão: a juíza recomenda e um admin executa a remoção.";
      }
      if (what === "modo" && value === "auto") {
        if (extra !== "confirmo" || c.args.length !== 3)
          return `⚠️ No modo auto o bot remove sozinho, 60s após a sentença, réus que a IA condenar com gravidade 4 ou 5 e que o júri (3+ votos, 2/3) também condenar. Admins, donos e o bot nunca são removidos. Para ativar: ${c.prefix}${N.tribunalconfig} modo auto confirmo`;
        c.store.setSetting(c.chatId, "aitrial:mode", "auto");
        return "⚖️ Modo auto ativado. O bot precisa ser administrador para remover.";
      }
      const now = ai.mode(c.store, c.chatId);
      return `⚖️ Modo atual: ${now}.\nUse ${c.prefix}${N.tribunalconfig} modo off|sugestao|auto, ou ${c.prefix}${N.tribunalconfig} limpar.`;
    }),
  });
  add({
    name: "menutribunal",
    description: "Menu do tribunal com juíza de IA",
    run: wrap(async (c) => {
      const p = c.prefix;
      const text = `「 ⚖️ TRIBUNAL DA QUANXI 」
A juíza de IA (Gemini) ouve acusação, defesa, testemunhas e júri.
━━━━━━━━━━━━━━━━━━
${p}tribunal "crime" @pessoa — abre o caso
${p}${N.defesa} texto — defesa do réu
${p}${N.depor} texto — testemunha
${p}${N.jurar} culpado|inocente — júri popular
${p}${N.sentenca} — pede a sentença
${p}${N.apelar} — réu recorre (1 vez)
${p}${N.caso} — mostra o caso atual
${p}${N.fichacriminal} [@pessoa] — ficha criminal
${p}${N.ranktribunal} — condenados e absolvidos
🛡️ Admins: ${p}${N.executarsentenca}, ${p}${N.perdoar}, ${p}${N.tribunalconfig}
━━━━━━━━━━━━━━━━━━
_Sem texto, ${p}tribunal abre o tribunal fictício de 3 a 12 pessoas._`;
      await sendArt(c, "menu", text);
    }),
  });
}

module.exports = register;
module.exports.openCase = (c) => openCase(c, NAMES);
