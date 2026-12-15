"use strict";
const { randomInt } = require("node:crypto");
const { singleMentionError } = require("../core/single-mention");
const { version } = require("../../package.json");
const pick = (values) => values[randomInt(values.length)];

module.exports = (reg) => {
  const add = (category, def) => reg.add({ category, ...def });
  const replies = {
    regrasbot:
      "⚔️ Respeite os participantes, a privacidade e as regras do grupo. Não envie spam.",
    termos:
      "O bot oferece entretenimento e utilidades. Lâminas, rankings e relacionamentos são fictícios.",
    privacidade:
      "O bot guarda identificadores e nomes de comandos sem seus argumentos, além de uma contagem de até cinco comandos para conquistas e dados de jogos, lembretes, configurações e textos enviados em relatos. Datas de aniversário cadastradas ficam por grupo; !aniversario off remove sua data no grupo, mas resgates de presente permanecem registrados. O contrato diário guarda por pessoa a data UTC, alternativa e acerto ou erro para impedir repetição. O extrato guarda até 100 alterações de saldo por pessoa; use !extrato ou !limparextrato no privado. A contagem de conquista permanece após limpeza do histórico. Proprietários podem consultar os relatos no privado. Você pode consultar e apagar seus relatos no privado com !meusrelatos e !apagarrelato; backups anteriores e a mensagem original no WhatsApp não são alterados. Consultas externas enviam o termo ao provedor.",
    suporte: "Use !reportar para enviar um relato à administração do bot.",
    creditos:
      "QUANXI BOT é um projeto de fãs. Quanxi é uma personagem de Chainsaw Man, de Tatsuki Fujimoto.",
    changelog:
      "Economia e RPG persistentes, jogos, moderação, pesquisas e ferramentas.",
  };
  for (const [name, value] of Object.entries(replies)) {
    add("Outros", {
      name,
      aliases: name === "changelog" ? ["atualizacoes"] : [],
      description: value,
      run: async (c) =>
        value.replace(
          /!(reportar|meusrelatos|apagarrelato|extrato|limparextrato|aniversario)/g,
          (_, name) => c.prefix + name,
        ),
    });
  }
  add("Outros", {
    name: "versao",
    description: "Mostra a versão instalada",
    run: async () => version,
  });
  add("Utilidades", {
    name: "meuprogresso",
    private: true,
    description: "Reúne suas estatísticas de economia, jogos e RPG no privado",
    run: async (c) => {
      if (c.args.length) return `Use ${c.prefix}meuprogresso sem argumentos.`;
      const achievementKeys = Object.keys(
        require("../systems/achievements").catalog,
      );
      const data = c.store.tx(() => {
        const money = c.store.get(
          "SELECT wallet,bank FROM users WHERE id=?",
          c.actor,
        ) || { wallet: 0, bank: 0 };
        const invested =
          c.store.get(
            "SELECT principal FROM investments WHERE user_id=?",
            c.actor,
          )?.principal || 0;
        const escrow = c.store.get(
          "SELECT COALESCE(SUM(price),0) AS n FROM market_listings WHERE highest_bidder=? AND state='open' AND kind='auction'",
          c.actor,
        ).n;
        const games = c.store.get(
          "SELECT COALESCE(SUM(points),0) AS points, COUNT(CASE WHEN points>0 THEN 1 END) AS chats FROM game_scores WHERE user_id=?",
          c.actor,
        );
        const player = c.store.get(
          "SELECT level,xp,wins FROM rpg_players WHERE user_id=?",
          c.actor,
        );
        const achievements = c.store.get(
          `SELECT COUNT(*) AS n FROM achievements WHERE user_id=? AND achievement IN (${achievementKeys.map(() => "?").join(",")})`,
          c.actor,
          ...achievementKeys,
        ).n;
        const commands = c.store.get(
          "SELECT COUNT(*) AS n FROM (SELECT 1 FROM command_history WHERE user_id=? LIMIT 10001)",
          c.actor,
        ).n;
        return {
          ...money,
          invested,
          escrow,
          games,
          player,
          achievements,
          commands,
        };
      });
      const total = data.wallet + data.bank + data.invested + data.escrow;
      const rpg = data.player
        ? `Nível ${data.player.level} · ${data.player.xp}/${data.player.level * 100} XP · ${data.player.wins} vitória(s)`
        : `Nenhuma classe escolhida; use ${c.prefix}classe.`;
      const commands = data.commands > 10000 ? "10000+" : String(data.commands);
      return `⚔️ SEU ARQUIVO DE PROGRESSO\n💰 Carteira: ${data.wallet} · Banco: ${data.bank} lâminas\nInvestido: ${data.invested} · Lances em custódia: ${data.escrow} · Total: ${total} lâminas\n🎲 Jogos: ${data.games.points} pontos em ${data.games.chats} conversas com pontuação.\n⚔️ RPG: ${rpg}\n🏅 Conquistas resgatadas: ${data.achievements}/${achievementKeys.length}.\n📜 Registros de comandos disponíveis: ${commands} (exibição limitada a 10000). Limpezas e restaurações podem reduzir essa contagem.`;
    },
  });
  add("Utilidades", {
    name: "owner",
    description: "Mostra como falar com a administração",
    run: async (c) =>
      `⚔️ Para contatar a administração, use ${c.prefix}reportar mensagem.`,
  });
  add("Utilidades", {
    name: "reportar",
    aliases: ["feedback"],
    usage: "mensagem",
    required: true,
    description: "Registra um relato para o dono",
    run: async (c) => {
      if (c.text.length > 500) return "Envie até 500 caracteres.";
      const id = require("../systems/reports").create(c.store, c.actor, c.text);
      return `⚔️ Relato #${id} registrado para consulta dos proprietários.${c.chat?.isGroup ? " A mensagem enviada no grupo continua visível aos participantes." : ""}`;
    },
  });
  add("Utilidades", {
    name: "meusrelatos",
    usage: "[página]",
    private: true,
    description: "Lista no privado os relatos enviados por você",
    run: async (c) => {
      const page = c.args[0] || "1";
      if (c.args.length > 1 || !/^[1-9]\d{0,2}$/.test(page))
        return "Escolha uma página de 1 a 999.";
      const rows = c.store.all(
        "SELECT id,body,created FROM reports WHERE user_id=? ORDER BY id DESC LIMIT 6 OFFSET ?",
        c.actor,
        (Number(page) - 1) * 5,
      );
      if (!rows.length) return "📬 Nenhum relato seu nesta página.";
      const lines = rows
        .slice(0, 5)
        .map(
          (row) =>
            `#${row.id} · ${new Date(row.created).toISOString().slice(0, 10)} UTC\n${row.body}`,
        );
      const next =
        rows.length > 5 && Number(page) < 999
          ? `\nPróxima: ${c.prefix}meusrelatos ${Number(page) + 1}`
          : "";
      return `📬 SEUS RELATOS · página ${page}\n${lines.join("\n\n")}${next}\nPara apagar um relato do banco atual: ${c.prefix}apagarrelato ID. Backups anteriores e a mensagem original no WhatsApp não são alterados.`;
    },
  });
  add("Utilidades", {
    name: "apagarrelato",
    usage: "ID",
    private: true,
    required: true,
    description: "Apaga do banco atual um relato enviado por você",
    run: async (c) => {
      if (c.args.length !== 1) return "Informe apenas o número do relato.";
      try {
        return require("../systems/reports").removeOwn(
          c.store,
          c.actor,
          c.args[0],
        )
          ? "📬 Relato apagado do banco atual. Backups anteriores e a mensagem original no WhatsApp não foram alterados."
          : "📬 Nenhum relato seu encontrado com esse número.";
      } catch (e) {
        if (e.message === "informe um número de relato válido")
          return `⚠️ ${e.message}.`;
        throw e;
      }
    },
  });
  add("Utilidades", {
    name: "afk",
    usage: "[motivo|off]",
    description: "Define seu aviso de ausência neste chat",
    run: async (c) => {
      const key = "afk:" + c.actor;
      if (c.text === "off") {
        c.store.run(
          "DELETE FROM settings WHERE scope=? AND key=?",
          c.chatId,
          key,
        );
        return "⚔️ Você voltou.";
      }
      c.store.setSetting(c.chatId, key, c.text.slice(0, 120) || "Ausente.");
      return `⚔️ Ausência registrada. Use ${c.prefix}afk off ao voltar.`;
    },
  });
  for (const [name, action] of Object.entries({
    beijar: "mandou um beijo",
    abracar: "enviou um abraço",
    cafune: "ofereceu um cafuné",
    namorar: "fez um convite fictício de namoro",
    crush: "declarou um crush fictício",
    date: "sugeriu um encontro fictício",
  })) {
    add("Amor", {
      name,
      usage: "@pessoa",
      permission: "grupo",
      description: "Envia uma interação fictícia, sem criar vínculo",
      run: async (c) => {
        const invalid = singleMentionError(c);
        if (invalid) return invalid;
        const target = await c.target(),
          raw = c.message.mentionedIds?.[0];
        if (!target || !raw) return "Marque uma pessoa verificável.";
        if (c.store.protected(target)) return "💍 QUANXI NÃO ESTÁ DISPONÍVEL.";
        if (!c.chat.participants.some((p) => p.id._serialized === raw))
          return "Marque uma pessoa deste grupo.";
        const identity = require("../core/privacy").publicResolvedIdentity(
          c,
          raw,
          target,
        );
        await c.message.reply(
          `💌 A pessoa que enviou este comando ${action} para ${identity.label}. Só uma brincadeira.`,
          undefined,
          { mentions: identity.mention ? [identity.mention] : [] },
        );
      },
    });
  }
  const fun = {
    personalidade: [
      "Estrategista",
      "Sonhador",
      "Explorador",
      "Estrategista do chá: planeja a missão e a pausa.",
      "Sonhador de mapas: encontra uma porta onde havia apenas névoa.",
      "Explorador de bibliotecas: sempre investiga a prateleira extra.",
      "Guardião das lanternas: confere se a equipe chegou inteira.",
      "Inventor de atalhos: testa ideias antes de dobrar o mapa.",
      "Cartógrafo curioso: anota até os caminhos que não escolheu.",
      "Piloto de improvisos: mantém uma rota reserva no bolso.",
      "Colecionador de histórias: encontra uma cena em cada parada.",
    ],
    roast: [
      "Seu plano tem mais voltas que uma missão secundária.",
      "Até o dado pediu uma segunda opinião.",
      "Seu mapa tem tantas setas que a bússola abriu uma reunião.",
      "Seu plano reserva tem um plano reserva que pediu férias.",
      "Você chamou isso de atalho e a névoa pediu um comprovante.",
      "A missão era curta, mas seu roteiro já ganhou dois intervalos.",
      "O dado caiu em pé só para não escolher um lado da discussão.",
      "Seu inventário parece uma gaveta que se formou em estratégia.",
    ],
    azar: [
      "Você abriu um baú e encontrou outro baú vazio.",
      "Seu dado caiu atrás do sofá.",
      "Você encontrou um mapa do tesouro. Era o verso de um cardápio.",
      "A poção de sorte sorteou uma folga para si mesma.",
      "O elevador chegou ao seu andar, cumprimentou e seguiu viagem.",
      "A chave certa estava no bolso errado da mochila fictícia.",
      "Sua capa dramática prendeu na maçaneta antes da entrada triunfal.",
      "A única nuvem da cena escolheu estacionar sobre seu guarda-chuva.",
    ],
    morte: [
      "Fim de jogo fictício: você escorregou numa casca de banana.",
      "Fim de jogo fictício: o chefe roubou o seu último coração.",
      "Fim de jogo fictício: a ponte cenográfica era só um desenho muito convincente.",
      "Fim de jogo fictício: você tentou negociar com uma porta automática sem pilhas.",
      "Fim de jogo fictício: o inventário estava cheio de mapas para outros lugares.",
      "Fim de jogo fictício: o dragão pediu intervalo antes de você encontrar a saída.",
      "Fim de jogo fictício: seu chapéu venceu a corrida até o botão de reinício.",
      "Fim de jogo fictício: a missão era ontem, segundo o calendário de papel.",
    ],
    fofoca: [
      "O demônio da névoa foi visto comprando um umidificador.",
      "As lâminas estão pedindo férias.",
      "No teatro fictício, a lanterna pediu um papel com menos exposição.",
      "A bússola imaginária foi vista consultando um mapa de papel.",
      "O sino cenográfico teria marcado um encontro com o despertador.",
      "A névoa da história abriu uma loja que só vende janelas limpas.",
      "O dragão de papelão anunciou que prefere chá ao tradicional efeito de fumaça.",
      "Uma poção fictícia pediu rótulo maior para explicar seus ingredientes.",
    ],
    ficha: [
      "Classe: Mestre dos Planos Improvisados. Kit: um dado e três ideias.",
      "Classe: Guardião do Café. Kit: caneca e determinação.",
      "Classe fictícia: Cartógrafo das Pausas. Kit: mapa dobrável e chá morno.",
      "Classe fictícia: Vigia das Janelas. Kit: lanterna e caderno de rotas.",
      "Classe fictícia: Diplomata dos Dados. Kit: moeda e duas propostas.",
      "Classe fictícia: Ferreiro de Ideias. Kit: lápis e martelo cenográfico.",
      "Classe fictícia: Mensageiro da Névoa. Kit: bicicleta e sino portátil.",
      "Classe fictícia: Arquivista do Amanhã. Kit: pasta e post-its coloridos.",
    ],
    meme: [
      "Quando você economiza lâminas por uma semana e entra na loja: “eu só vim olhar”.",
      "POV: você usou !curar e descobriu que vendeu a última poção.",
      "Quando a equipe diz 'só mais uma rodada' e o sino já marca a madrugada.",
      "A cara do mapa quando todos escolhem o caminho que ele não desenhou.",
      "Eu guardando um item raro para uma missão que nunca chega: protagonista estratégico.",
      "Quando o plano funciona exatamente como ninguém tinha previsto.",
      "A lanterna: bateria em 1%. A equipe: agora sim encontramos a entrada.",
      "O baú vazio: obrigado pela visita, volte quando trouxer expectativas menores.",
    ],
    amor: [
      "O melhor gesto costuma ser respeitar o tempo da outra pessoa.",
      "Carinho começa com uma conversa honesta.",
      "Ouvir um limite com atenção também é uma forma de cuidado.",
      "Uma boa companhia deixa cada pessoa escolher o próprio ritmo.",
      "Gestos pequenos podem dizer muito quando são bem-vindos.",
      "Conversas sinceras não precisam ter roteiro perfeito.",
      "Respeito e espaço podem caminhar junto com afeto.",
      "Perguntar antes de presumir é uma ótima habilidade de equipe.",
    ],
    alma: [
      "Par de aventura fictício: alguém que prefere uma missão tranquila.",
      "Par de aventura fictício: alguém que sempre leva uma poção extra.",
      "Par de aventura fictício: alguém que lê o mapa antes de dobrá-lo.",
      "Par de aventura fictício: alguém que reserva tempo para a pausa do chá.",
      "Par de aventura fictício: alguém que percebe pistas nas janelas.",
      "Par de aventura fictício: alguém que testa a ponte com cuidado.",
      "Par de aventura fictício: alguém que compartilha ideias e respeita um não.",
      "Par de aventura fictício: alguém que guarda uma lanterna de reserva.",
    ],
  };
  for (const [name, lines] of Object.entries(fun))
    add(name === "amor" || name === "alma" ? "Amor" : "Diversão", {
      name,
      aliases:
        name === "roast"
          ? ["zoar", "insultar"]
          : name === "fofoca"
            ? ["exposed"]
            : [],
      description: "Envia humor fictício sem expor ninguém",
      run: async (c) =>
        `🎭 ${name === "personalidade" ? "Perfil fictício sorteado: " : ""}${pick(lines).replace("!curar", c.prefix + "curar")}`,
    });
  for (const [name, field] of [
    ["rankgado", "Gado"],
    ["rankfofoqueiro", "Fofoca"],
  ])
    add("Diversão", {
      name,
      permission: "grupo",
      description: "Sorteia um ranking fictício entre participantes marcados",
      usage: "@pessoa @pessoa",
      run: async (c) => {
        const ids = [...new Set(c.message.mentionedIds || [])].slice(0, 10);
        if (ids.length < 2) return "Marque ao menos duas pessoas.";
        if (
          ids.some(
            (id) => !c.chat.participants.some((p) => p.id._serialized === id),
          )
        )
          return "Marque apenas participantes deste grupo.";
        const rows = ids
          .map((id) => [id, randomInt(101)])
          .sort((a, b) => b[1] - a[1]);
        const identities = await Promise.all(
          rows.map(([id], i) =>
            require("../core/privacy").publicIdentity(
              c,
              id,
              `Participante ${i + 1}`,
            ),
          ),
        );
        await c.message.reply(
          `🎭 ${field} (brincadeira)\n` +
            rows
              .map(([, n], i) => `${i + 1}. ${identities[i].label}: ${n}%`)
              .join("\n"),
          undefined,
          {
            mentions: identities
              .map((identity) => identity.mention)
              .filter(Boolean),
          },
        );
      },
    });
  for (const [name, transform] of Object.entries({
    fancy: (s) =>
      s.replace(/[A-Za-z0-9]/g, (x) =>
        String.fromCodePoint(x.charCodeAt() + 0xfee0),
      ),
    espelhar: (s) =>
      Array.from(s)
        .reverse()
        .map(
          (x) =>
            ({ "(": ")", ")": "(", "[": "]", "]": "[", "<": ">", ">": "<" })[
              x
            ] || x,
        )
        .join(""),
    letras: (s) => Array.from(s).join(" "),
    ascii: (s) =>
      Array.from(s)
        .map(
          (x) =>
            "U+" + x.codePointAt(0).toString(16).toUpperCase().padStart(4, "0"),
        )
        .join(" "),
    textart: (s) =>
      `╭${"─".repeat(Math.min(s.length, 60) + 2)}╮\n│ ${s.slice(0, 60)} │\n╰${"─".repeat(Math.min(s.length, 60) + 2)}╯`,
    emoji: (s) =>
      Array.from(s.toLowerCase())
        .map((x) =>
          /^[a-z]$/.test(x)
            ? String.fromCodePoint(0x1f1e6 + x.charCodeAt(0) - 97)
            : x,
        )
        .join(" "),
    quote: (s) =>
      s
        .split("\n")
        .map((x) => "> " + x)
        .join("\n"),
    copiar: (s) => s,
    numerar: (s) =>
      s
        .split(/\s*\|\s*|\n/)
        .map((v, i) => `${i + 1}. ${v}`)
        .join("\n"),
  }))
    add("Textos", {
      name,
      aliases: name === "fancy" ? ["font"] : [],
      usage: "texto",
      required: true,
      description: "Transforma o texto",
      run: async (c) => transform(c.text.slice(0, 300)),
    });
  add("VIP", {
    name: "vip",
    aliases: ["vipinfo"],
    description: "Mostra seu status VIP",
    run: async (c) =>
      c.store.user(c.actor).vip ? "💎 VIP ativo." : "💎 VIP inativo.",
  });
  add("VIP", {
    name: "vipbeneficios",
    description: "Explica os benefícios VIP",
    run: async () =>
      "💎 VIP tem intervalo menor entre comandos e acesso à personalização com !viptema.",
  });
  add("VIP", {
    name: "viplist",
    description: "Mostra o total de usuários VIP",
    run: async (c) =>
      `💎 ${c.store.get("SELECT COUNT(*) AS n FROM users WHERE vip=1").n} usuário(s) VIP.`,
  });
  add("VIP", {
    name: "viptema",
    vip: true,
    usage: "sombra|lua|rubi",
    description: "Personaliza seu perfil de economia",
    run: async (c) => {
      if (!c.store.user(c.actor).vip) return "💎 Este comando exige VIP.";
      if (!["sombra", "lua", "rubi"].includes(c.args[0]))
        return "Escolha sombra, lua ou rubi.";
      c.store.setSetting(c.actor, "theme", c.args[0]);
      return "💎 Tema salvo.";
    },
  });
};
