"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { singleMentionError } = require("../core/single-mention");
const { randomInt } = require("node:crypto");
const LIMIT = 5 * 60000;
const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
const boardText = (board) =>
  [0, 3, 6]
    .map((n) =>
      board
        .slice(n, n + 3)
        .map((mark, i) => mark || String(n + i + 1))
        .join(" │ "),
    )
    .join("\n");
function get(c, now) {
  const row = c.store.get(
    "SELECT state,expires FROM group_duels WHERE chat_id=?",
    c.chatId,
  );
  return row && row.expires > now ? JSON.parse(row.state) : null;
}
function save(c, value, now) {
  c.store.run(
    "INSERT INTO group_duels VALUES(?,?,?) ON CONFLICT(chat_id) DO UPDATE SET state=excluded.state,expires=excluded.expires",
    c.chatId,
    JSON.stringify(value),
    now + LIMIT,
  );
}
const drop = (c) =>
  c.store.run("DELETE FROM group_duels WHERE chat_id=?", c.chatId);
function finish(c, duel, id, mark, now) {
  c.store.run(
    "INSERT INTO game_scores VALUES(?,?,2) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+2",
    c.chatId,
    id,
  );
  save(
    c,
    { players: duel.players, board: duel.board, finished: true, result: mark },
    now,
  );
}
function resultText(duel) {
  const board = boardText(duel.board);
  return duel.result === "draw"
    ? `⚔️ Empate. Nenhum ponto distribuído.\n${board}`
    : `🏆 ${duel.result} venceu. +2 pontos no ranking.\n${board}\nA névoa abriu caminho para o vencedor.`;
}
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Jogos", permission: "grupo", ...d });
  add({
    name: "duelo",
    usage: "@pessoa",
    description: "Convida alguém para uma disputa de tabuleiro",
    run: async (c) => {
      const invalid = singleMentionError(c);
      if (invalid) return invalid;
      const raw = c.message.mentionedIds?.[0],
        id = await c.target();
      if (
        !id ||
        id === c.actor ||
        c.store.protected(id) ||
        !c.chat.participants.some((p) => p.id._serialized === raw)
      )
        return "Escolha outra pessoa deste grupo. Quanxi não entra na arena.";
      const available = c.store.tx(() => {
        const now = Date.now();
        const current = get(c, now);
        if (current && !current.finished) return false;
        c.store.run(
          "DELETE FROM group_duels WHERE chat_id=? AND expires<=?",
          c.chatId,
          now,
        );
        c.store.run(
          "DELETE FROM group_duels WHERE rowid IN (SELECT rowid FROM group_duels WHERE expires<=? ORDER BY expires LIMIT 100)",
          now,
        );
        save(
          c,
          {
            players: [c.actor, id],
            raw,
            accepted: false,
            board: Array(9).fill(null),
            next: 0,
          },
          now,
        );
        return true;
      });
      if (!available)
        return "⚔️ Há um duelo neste grupo. A arena fecha após cinco minutos de inatividade.";
      const identity = require("../core/privacy").publicResolvedIdentity(
        c,
        raw,
        id,
      );
      await c.message.reply(
        `⚔️ ${identity.label}, você foi desafiado. Use ${c.prefix}aceitarduelo para entrar. A arena espera cinco minutos.`,
        undefined,
        { mentions: identity.mention ? [identity.mention] : [] },
      );
    },
  });
  add({
    name: "aceitarduelo",
    description: "Aceita o desafio antes do prazo",
    run: async (c) => {
      if (c.args?.length) return `Use ${c.prefix}aceitarduelo.`;
      return c.store.tx(() => {
        const now = Date.now(),
          d = get(c, now);
        if (!d || d.finished || d.accepted || d.players[1] !== c.actor)
          return "Não há um convite pendente para você.";
        d.accepted = true;
        save(c, d, now);
        return `⚔️ Arena aberta. Quem convidou joga primeiro (X). Use ${c.prefix}jogada 1 a 9.\n${boardText(d.board)}`;
      });
    },
  });
  add({
    name: "dueloatual",
    description: "Mostra o convite, tabuleiro ou resultado recente do duelo",
    run: async (c) => {
      const d = get(c, Date.now());
      if (!d) return "⚔️ Não há duelo ativo neste grupo.";
      if (d.finished) return resultText(d);
      if (!d.accepted)
        return `⚔️ Há um convite pendente. A pessoa convidada pode usar ${c.prefix}aceitarduelo.`;
      return `⚔️ Turno de ${d.next ? "O" : "X"}. Use ${c.prefix}jogada 1 a 9.\n${boardText(d.board)}`;
    },
  });
  add({
    name: "jogada",
    usage: "posição de 1 a 9",
    description: "Marca uma casa livre no seu turno",
    run: async (c) => {
      if (c.args?.length !== 1) return `Use ${c.prefix}jogada 1 a 9.`;
      return c.store.tx(() => {
        const now = Date.now(),
          d = get(c, now),
          choice = c.args[0];
        if (!d?.accepted || d.finished || !d.players.includes(c.actor))
          return "Você não tem um duelo ativo neste grupo.";
        if (d.players[d.next] !== c.actor)
          return "⚔️ Agora é o turno da outra pessoa.";
        if (!/^[1-9]$/.test(choice || "") || d.board[Number(choice) - 1])
          return "Escolha uma casa livre de 1 a 9.";
        const mark = d.next ? "O" : "X";
        d.board[Number(choice) - 1] = mark;
        const display = boardText(d.board);
        if (LINES.some((line) => line.every((pos) => d.board[pos] === mark))) {
          finish(c, d, c.actor, mark, now);
          return resultText({ result: mark, board: d.board });
        }
        if (d.board.every(Boolean)) {
          save(
            c,
            {
              players: d.players,
              board: d.board,
              finished: true,
              result: "draw",
            },
            now,
          );
          return resultText({ result: "draw", board: d.board });
        }
        d.next = 1 - d.next;
        save(c, d, now);
        return `⚔️ Turno de ${d.next ? "O" : "X"}.\n${display}`;
      });
    },
  });
  add({
    name: "encerrarduelo",
    description: "Encerra seu duelo ou remove o resultado recente",
    run: async (c) => {
      if (c.args?.length) return `Use ${c.prefix}encerrarduelo.`;
      return c.store.tx(() => {
        const d = get(c, Date.now());
        if (!d?.players.includes(c.actor))
          return "Você não participa do duelo atual.";
        drop(c);
        return d.finished
          ? "⚔️ Resultado do duelo removido. Os pontos conquistados permanecem."
          : "⚔️ A arena fechou. Nenhum ponto foi distribuído.";
      });
    },
  });
  const scenes = {
    arena: [
      "A arena está em silêncio. Dois rivais cruzam a linha.",
      "O juiz acendeu o placar. Começa a batalha de espuma.",
    ],
    detector: [
      "O detector de papel apitou para uma torradeira.",
      "A máquina inventada encontrou três segredos e um botão solto.",
    ],
    apocalipse: [
      "A estação ficou sem energia. O rádio ainda chama.",
      "A ponte caiu. O mapa indica um túnel.",
    ],
    julgamento: [
      "O tribunal fictício investiga o sumiço de um bolo de borracha.",
      "O juiz de papel convocou testemunhas por causa de um chapéu falante.",
    ],
    prisao: [
      "A prisão de desenho tem uma porta que abre com uma piada.",
      "O carcereiro fictício só aceita trocas de figurinhas.",
    ],
    traicao: [
      "O vilão trocou o mapa por uma receita de bolo.",
      "O elenco descobriu que a bandeira era de papel.",
    ],
  };
  for (const name of [
    "simular",
    "julgamento",
    "sobreviver",
    "batalha",
    "quemvenceria",
    "detector",
  ])
    reg.add({
      name,
      category: "Diversão",
      usage:
        name === "simular"
          ? "apocalipse|julgamento|prisao|traicao"
          : "[@pessoa] [@pessoa]",
      description:
        "Sorteia uma cena fictícia para os participantes deste grupo",
      run: async (c) => {
        const ids = [...new Set(c.message?.mentionedIds || [])];
        if (
          ids.length > 2 ||
          ids.some(
            (id) => !c.chat.participants?.some((p) => p.id._serialized === id),
          )
        )
          return "Escolha até duas pessoas deste grupo.";
        if (["batalha", "quemvenceria"].includes(name) && ids.length !== 2)
          return "Marque dois participantes para a disputa fictícia.";
        const scenario =
          name === "simular"
            ? c.args[0]
            : name === "julgamento"
              ? "julgamento"
              : name === "detector"
                ? "detector"
                : ["batalha", "quemvenceria"].includes(name)
                  ? "arena"
                  : "apocalipse";
        if (!Object.hasOwn(scenes, scenario))
          return "Escolha apocalipse, julgamento, prisao ou traicao.";
        const opener = scenes[scenario][randomInt(2)];
        const identities = ids.length
          ? await require("../core/privacy").publicIdentities(c, ids)
          : [];
        const winner = identities.length
          ? identities[randomInt(identities.length)].label
          : "Você";
        const participants = identities.length
          ? `\nParticipantes: ${identities.map((x) => x.label).join(" e ")}`
          : "";
        const outcomes = [
          "encontrou uma saída que nem o narrador conhecia",
          "guardou a melhor carta para o último ato",
          "conquistou um intervalo antes de a história continuar",
        ];
        const answer =
          scenario === "detector"
            ? `🎭 Detector de mentira fictício${participants}\n${opener}\n${winner}: resultado de sorteio, sem avaliar a verdade ou a pessoa.`
            : `🎭 Cena fictícia · ${scenario}${participants}\n${opener}\n${winner} ${outcomes[randomInt(outcomes.length)]}.\nIsso é improviso, não uma acusação.`;
        if (ids.length) {
          await c.message.reply(answer, undefined, {
            mentions: identities.map((x) => x.mention).filter(Boolean),
          });
          return;
        }
        return answer;
      },
    });
  reg.add({
    name: "presentequanxi",
    category: "Economia",
    description: "Abre o presente fictício mensal no dia 15 UTC",
    run: async (c) => {
      if (c.args?.length)
        return c.language === "en"
          ? `Use ${c.prefix || "!"}presentequanxi without additional text.`
          : `Use ${c.prefix || "!"}presentequanxi sem texto adicional.`;
      try {
        const reward = require("../systems/events").quanxiGift(
          c.store,
          c.actor,
        );
        return `🎁 Quanxi deixou um envelope no balcão. Dentro: ${reward} lâminas fictícias. Até o próximo mês.`;
      } catch (e) {
        rethrowUnexpected(e);
        return "🌙 " + e.message + ".";
      }
    },
  });
  reg.add({
    name: "eventos",
    category: "Grupo",
    description:
      "Mostra o calendário interno em UTC, sem mensagens automáticas",
    run: async (c) => {
      const now = new Date(),
        d = now.getUTCDate(),
        day = now.getUTCDay(),
        english = c.language === "en";
      const active = [
        ...(!c.chat?.isGroup ||
        (c.store.setting(c.chatId, "feature:Economia", "on") !== "off" &&
          c.store.setting(c.chatId, "command:contrato", "on") !== "off" &&
          c.store.setting(c.chatId, "command:respondercontrato", "on") !==
            "off")
          ? [
              english
                ? `Daily logic challenge — see ${c.prefix}contrato`
                : `Desafio diário de raciocínio — consulte ${c.prefix}contrato`,
            ]
          : []),
        english
          ? `Daily patrol — use ${c.prefix}daily`
          : "Patrulha diária — solicite daily",
        ...(c.chat?.isGroup &&
        c.store.setting(c.chatId, "event:dxp") === "on" &&
        (day === 0 || day === 6)
          ? [
              english
                ? "Weekend: double XP in RPG battles started in this group"
                : "Fim de semana: XP em dobro em batalhas de RPG iniciadas neste grupo",
            ]
          : []),
        ...(require("../systems/events").economySaleActive(
          c.store,
          c.chatId,
          now.getTime(),
        )
          ? [
              english
                ? "Fog Fair: 20% off shop purchases in this group"
                : "Feira da Névoa: 20% de desconto em compras da loja neste grupo",
            ]
          : []),
        ...(c.chat?.isGroup &&
        c.store.setting(c.chatId, "event:festival") === "on"
          ? [
              english
                ? `Fog Festival: monthly game goal; see ${c.prefix}festival`
                : `Festival da Névoa: meta mensal de jogos; consulte ${c.prefix}festival`,
            ]
          : []),
        ...(day === 0 || day === 6
          ? [
              english
                ? `Guild weekend — use ${c.prefix}weekly`
                : "Fim de semana da guilda — solicite weekly",
            ]
          : []),
        ...(d === 1
          ? [
              english
                ? "New month — see rankmoney and rankrpg"
                : "Virada do mês — consulte rankmoney e rankrpg",
            ]
          : []),
      ];
      if (d === 15)
        active.push(
          (english
            ? "Quanxi Day — monthly gift with "
            : "Dia de Quanxi — um presente mensal com ") +
            c.prefix +
            "presentequanxi",
        );
      if (c.chat?.isGroup) {
        const today =
          String(d).padStart(2, "0") +
          "/" +
          String(now.getUTCMonth() + 1).padStart(2, "0");
        const birthdays = c.store.get(
          "SELECT COUNT(*) AS n FROM settings WHERE scope=? AND key LIKE 'birthday:%' AND value=?",
          c.chatId,
          today,
        ).n;
        if (birthdays) {
          const giftAvailable =
            c.store.setting(c.chatId, "feature:Economia", "on") !== "off" &&
            c.store.setting(c.chatId, "command:presenteaniversario", "on") !==
              "off";
          active.push(
            english
              ? `🎂 ${birthdays} birthday(s) registered today; see ${c.prefix}aniversario.${giftAvailable ? ` If yours is today, use ${c.prefix}presenteaniversario.` : ""}`
              : `🎂 ${birthdays} aniversário(s) cadastrado(s) hoje; consulte ${c.prefix}aniversario.${giftAvailable ? ` Se o seu é hoje, use ${c.prefix}presenteaniversario.` : ""}`,
          );
        }
      }
      return english
        ? `📅 FOG BOARD · ${now.toISOString().slice(0, 10)} UTC\n${active.map((x) => "• " + x).join("\n")}\nNext daily cycle: 00:00 UTC. Personal reward cooldowns still apply.`
        : `📅 QUADRO DA NÉVOA · ${now.toISOString().slice(0, 10)} UTC\n${active.map((x) => "• " + x).join("\n")}\nPróximo ciclo diário: 00:00 UTC. O intervalo pessoal entre recompensas continua valendo.`;
    },
  });
};
