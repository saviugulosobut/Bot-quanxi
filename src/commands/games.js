"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const games = require("../systems/games");
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "Jogos" });
  for (const name of [
    "forca",
    "adivinhar",
    "quiz",
    "matematica",
    "anagrama",
    "palavra",
    "stop",
    "detetive",
  ])
    add({
      name,
      usage: name === "forca" ? "[medidor]" : undefined,
      description:
        "Inicia sessão individual; expira após 30 minutos de inatividade",
      run: async (c) => {
        if (name === "forca" && c.args[0] === "medidor")
          return require("./meters").single(
            c,
            require("./meters").meters.get("forca"),
          );
        try {
          return `${games.start(c.store, c.chatId, c.actor, name)}\nResponda com ${c.prefix}responder ${name} seu palpite. A sessão expira após 30 minutos sem atividade.`;
        } catch (e) {
          rethrowUnexpected(e);
          return `⚠️ ${e.message}.`;
        }
      },
    });
  add({
    name: "responder",
    usage: "jogo palpite",
    required: true,
    description: "Responde à sua sessão de jogo",
    run: async (c) => {
      try {
        return games.answer(
          c.store,
          c.chatId,
          c.actor,
          c.args[0],
          c.args.slice(1).join(" "),
        );
      } catch (e) {
        rethrowUnexpected(e);
        return `⚠️ ${e.message}.`;
      }
    },
  });
  add({
    name: "jogoatual",
    usage: "forca|adivinhar|quiz|palavra|detetive|stop|matematica|anagrama",
    required: true,
    description: "Recupera a pergunta e o estado do seu jogo individual",
    run: async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}jogoatual quiz.`;
      const kind = c.args[0].toLowerCase();
      try {
        const state = games.status(c.store, c.chatId, c.actor, kind);
        if (!state.prompt)
          return `🎲 A pergunta desta sessão antiga não pode ser recuperada. Ela continua ativa; use ${c.prefix}cancelarjogo ${kind} se quiser recomeçar.`;
        return `🎲 JOGO ATUAL · ${kind}\n${state.prompt}${state.lastHint ? "\n" + state.lastHint : ""}\nTentativas restantes: ${state.remaining}.\nResponda com ${c.prefix}responder ${kind} seu palpite.`;
      } catch (e) {
        rethrowUnexpected(e);
        return `⚠️ ${e.message}.`;
      }
    },
  });
  add({
    name: "resultadojogo",
    usage: "jogo [apagar]",
    required: true,
    description:
      "Consulta ou remove seu resultado recente de jogo individual neste chat",
    run: async (c) => {
      const kind = c.args[0]?.toLowerCase();
      const kinds = [
        "forca",
        "adivinhar",
        "quiz",
        "palavra",
        "detetive",
        "stop",
        "matematica",
        "anagrama",
        "velha",
        "memoria",
      ];
      if (
        !kinds.includes(kind) ||
        c.args.length > 2 ||
        (c.args[1] && c.args[1] !== "apagar")
      )
        return `Use ${c.prefix}resultadojogo quiz [apagar]. Jogos: ${kinds.join(", ")}.`;
      const sessions = require("../systems/game-sessions");
      if (c.args[1] === "apagar") {
        sessions.clearResult(c.store, c.chatId, c.actor, kind);
        return "🎲 Resultado removido. Os pontos conquistados permanecem.";
      }
      const result = sessions.recentResult(c.store, c.chatId, c.actor, kind);
      return result
        ? `🎲 ÚLTIMO RESULTADO · ${kind}\n${result}\nDisponível por até 30 minutos ou até outra rodada. Para remover: ${c.prefix}resultadojogo ${kind} apagar.`
        : "🎲 Não há resultado recente deste jogo para você neste chat.";
    },
  });
  add({
    name: "cancelarjogo",
    usage: "jogo",
    description: "Encerra sua sessão de jogo",
    run: async (c) => {
      const r = c.store.run(
        "DELETE FROM game_sessions WHERE chat_id=? AND user_id=? AND kind=?",
        c.chatId,
        c.actor,
        c.args[0] || "",
      );
      return r.changes ? "Sessão encerrada." : "Sessão não encontrada.";
    },
  });
  add({
    name: "rank",
    aliases: ["top"],
    description: "Ranking de jogos deste chat",
    run: async (c) => {
      const rows = c.store.all(
        "SELECT user_id,points FROM game_scores WHERE chat_id=? ORDER BY points DESC LIMIT 10",
        c.chatId,
      );
      if (!rows.length) return "Ainda não há pontos neste chat.";
      const identities = await require("../core/privacy").publicGroupMembers(
        c,
        rows.map((row) => row.user_id),
      );
      const lines = rows.map(
        (x, i) => `${i + 1}. ${identities[i].label} — ${x.points} ponto(s)`,
      );
      const mentions = identities.map((x) => x.mention).filter(Boolean);
      if (c.message) {
        await c.message.reply("🏆 Ranking\n" + lines.join("\n"), undefined, {
          mentions,
        });
        return;
      }
      return "🏆 Ranking\n" + lines.join("\n");
    },
  });
  const { playGrid } = require("../systems/grid-games");
  for (const name of ["velha", "memoria"])
    add({
      name,
      usage: name === "velha" ? "[posição 1-9]" : "[duas posições 1-8]",
      description: "Joga com um tabuleiro individual neste chat",
      run: async (c) => {
        try {
          return playGrid(c.store, c.chatId, c.actor, name, c.args);
        } catch (e) {
          rethrowUnexpected(e);
          return `⚠️ ${e.message}.`;
        }
      },
    });
  const content = require("../content/prompts");
  const prompts = {
    verdade: content.truth,
    desafio: content.challenge,
    confissao: content.confession,
  };
  for (const [name, values] of Object.entries(prompts))
    add({
      name,
      description:
        name === "confissao"
          ? "Sorteia uma pergunta voluntária sem registrar respostas"
          : "Sorteia uma pergunta ou desafio leve",
      run: async (c) => {
        if (name === "confissao" && c.text?.trim())
          return `Use ${c.prefix}confissao sem texto para sortear uma pergunta.`;
        const title =
          name === "desafio"
            ? "DESAFIO"
            : name === "confissao"
              ? "CONFISSÃO VOLUNTÁRIA"
              : "PERGUNTA";
        return `🎭 ${title}\n${values[require("node:crypto").randomInt(values.length)]}\n${c.chat?.isGroup ? "Responda no grupo se quiser." : "Responda se quiser."}`;
      },
    });
};
