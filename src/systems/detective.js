"use strict";
const { freshRoomCode } = require("./room-code");
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const { prepareOpen } = require("./party-cleanup");
const {
  TIMEOUT,
  WAIT: TURN_WAIT,
  takeHost: transferHost,
} = require("./room-host");
const LIMIT = 8,
  KIND = "detetivegrupo";
// These are closed fictional puzzles: names are characters, not group members.
const CASES = Object.freeze([
  {
    title: "O mapa da estação",
    scene:
      "Um mapa de papel desapareceu da mesa da estação cenográfica. Apenas Lia, Mara e Teo entraram na sala.",
    suspects: ["Lia", "Mara", "Teo"],
    clues: [
      "Quem guardou o mapa usava luvas azuis.",
      "Lia usava luvas vermelhas e Teo, amarelas.",
      "Mara era a única pessoa com luvas azuis.",
    ],
    solution: "Mara",
    ending:
      "Mara guardou o mapa para que a chuva não apagasse as rotas. Ela o devolve à mesa.",
  },
  {
    title: "A lanterna da biblioteca",
    scene:
      "Uma lanterna de teatro foi retirada da biblioteca. Ivo, Noa e Yara tinham uma ficha cada.",
    suspects: ["Ivo", "Noa", "Yara"],
    clues: [
      "A ficha de quem levou a lanterna era triangular.",
      "A ficha de Ivo era redonda; a de Noa, quadrada.",
      "A única ficha triangular pertencia a Yara.",
    ],
    solution: "Yara",
    ending:
      "Yara levou a lanterna para iluminar o ensaio e a entrega de volta antes de fechar a biblioteca.",
  },
  {
    title: "O sino de brinquedo",
    scene:
      "O sino de brinquedo sumiu do palco. Duda, Rui e Sol tinham cada um uma mochila diferente.",
    suspects: ["Duda", "Rui", "Sol"],
    clues: [
      "O sino foi guardado na mochila verde.",
      "Duda carregava a mochila preta; Sol, a branca.",
      "Rui era a única pessoa com mochila verde.",
    ],
    solution: "Rui",
    ending:
      "Rui queria consertar o badalo. O sino volta ao palco com um som bem menos desafinado.",
  },
  {
    title: "A caixa de sementes",
    scene:
      "Uma caixa de sementes mudou de lugar no jardim cenográfico. Bela, Caio e Nara cuidaram do canteiro.",
    suspects: ["Bela", "Caio", "Nara"],
    clues: [
      "A pessoa que moveu a caixa deixou uma marca de bota com estrela.",
      "As botas de Caio tinham círculos e as de Nara, folhas.",
      "Somente as botas de Bela tinham estrelas.",
    ],
    solution: "Bela",
    ending:
      "Bela mudou a caixa para a sombra. As sementes estão secas e prontas para o plantio.",
  },
  {
    title: "O bilhete dobrado",
    scene:
      "Um bilhete para a peça apareceu dobrado no cofre de papel. Ari, Beto e Cora tinham carimbos distintos.",
    suspects: ["Ari", "Beto", "Cora"],
    clues: [
      "O bilhete foi fechado com o carimbo de lua.",
      "O carimbo de Ari era um sol e o de Beto era uma nuvem.",
      "Cora tinha o único carimbo de lua.",
    ],
    solution: "Cora",
    ending:
      "Cora guardou o bilhete para uma surpresa do elenco. A surpresa agora precisa de outro esconderijo.",
  },
  {
    title: "O relógio de papel",
    scene:
      "O relógio cenográfico parou e sua chave foi movida. Lino, Maia e Zeca trabalham nos acessórios.",
    suspects: ["Lino", "Maia", "Zeca"],
    clues: [
      "A chave estava com a pessoa que usava avental listrado.",
      "Maia usava avental liso e Zeca, estampado de pontos.",
      "O avental de Lino era o único listrado.",
    ],
    solution: "Lino",
    ending:
      "Lino procurava uma mola de papel. Com a chave devolvida, o relógio marca a hora do ensaio.",
  },
  {
    title: "A fita do bonde",
    scene:
      "Uma fita cenográfica desapareceu do bonde de madeira. Alva, Bruno e Deni arrumaram os assentos antes do ensaio.",
    suspects: ["Alva", "Bruno", "Deni"],
    clues: [
      "A pessoa que guardou a fita usava um crachá com desenho de estrela.",
      "Alva usava um crachá de folha e Deni, um de nuvem.",
      "Bruno usava o único crachá com estrela.",
    ],
    solution: "Bruno",
    ending:
      "Bruno guardou a fita para secá-la depois da chuva. O bonde ganha uma decoração nova para o ensaio.",
  },
  {
    title: "O envelope da torre",
    scene:
      "Um envelope sem endereço foi colocado na torre de papel. Cora, Íris e Milo tinham selos diferentes.",
    suspects: ["Cora", "Íris", "Milo"],
    clues: [
      "O envelope estava fechado com um selo de peixe.",
      "Cora tinha selos de flor e Milo, selos de pássaro.",
      "Íris era a única pessoa com selos de peixe.",
    ],
    solution: "Íris",
    ending:
      "Íris preparava um convite para a apresentação. O elenco encontra o destinatário e combina outra surpresa.",
  },
  {
    title: "A bússola do jardim",
    scene:
      "A bússola de brinquedo mudou de lugar no jardim cenográfico. Davi, Nara e Paulo levaram ferramentas distintas.",
    suspects: ["Davi", "Nara", "Paulo"],
    clues: [
      "Quem moveu a bússola estava com uma lanterna acesa.",
      "Nara carregava uma régua e Paulo, uma pá pequena.",
      "Davi era a única pessoa com lanterna.",
    ],
    solution: "Davi",
    ending:
      "Davi colocou a bússola na luz para conferir seu ponteiro. Depois do teste, ela retorna ao jardim.",
  },
  {
    title: "A cortina azul",
    scene:
      "Uma cortina azul foi recolhida antes do encerramento da peça. Elisa, Fábio e Gabi tinham horários de saída diferentes.",
    suspects: ["Elisa", "Fábio", "Gabi"],
    clues: [
      "A cortina foi recolhida às oito, pela única pessoa que estava no palco nesse horário.",
      "Elisa saiu às sete e Fábio chegou apenas às nove.",
      "Gabi estava no palco às oito.",
    ],
    solution: "Gabi",
    ending:
      "Gabi recolheu a cortina para proteger a tinta fresca. A equipe a pendura novamente depois que seca.",
  },
  {
    title: "A chave do armário de música",
    scene:
      "A chave do armário de música foi presa a um chaveiro novo. Hugo, Iara e Joel escolheram formas diferentes.",
    suspects: ["Hugo", "Iara", "Joel"],
    clues: [
      "O chaveiro encontrado tinha formato de sino.",
      "Hugo escolheu uma lua e Iara escolheu um sol.",
      "Joel escolheu o único chaveiro em forma de sino.",
    ],
    solution: "Joel",
    ending:
      "Joel trocou o chaveiro para que a chave fosse mais fácil de achar. A orquestra encontra as partituras a tempo.",
  },
  {
    title: "A caixa do telhado",
    scene:
      "Uma caixa de sementes apareceu no telhado da estufa cenográfica. Kiko, Luna e Mário subiram por escadas diferentes.",
    suspects: ["Kiko", "Luna", "Mário"],
    clues: [
      "A caixa subiu pela escada de corda, que apenas uma pessoa usou.",
      "Kiko usou a escada de madeira e Mário, a escada de metal.",
      "Luna foi a única pessoa a usar a escada de corda.",
    ],
    solution: "Luna",
    ending:
      "Luna levou as sementes ao telhado para secar a embalagem. A caixa volta à estufa antes da próxima chuva.",
  },
  {
    title: "A placa da estufa",
    scene:
      "Uma placa foi colocada na estufa cenográfica. Cida, Nilo e Sol chegaram em horários diferentes: sete, oito e nove horas.",
    suspects: ["Cida", "Nilo", "Sol"],
    clues: [
      "Quem chegou às nove colocou a placa.",
      "Cida chegou às sete; Nilo chegou antes das nove.",
      "Sol não chegou às sete nem às oito.",
    ],
    solution: "Sol",
    ending:
      "Sol colocou a placa para avisar que a tinta do canteiro ainda estava fresca. A equipe pode retirá-la quando secar.",
  },
  {
    title: "A pasta iluminada",
    scene:
      "Uma pasta de ensaio mudou de mesa. Ari, Bia e Caio trouxeram uma lanterna verde, uma amarela e uma azul, sem repetir cores.",
    suspects: ["Ari", "Bia", "Caio"],
    clues: [
      "Quem trouxe a lanterna azul mudou a pasta.",
      "Ari trouxe a verde e Bia trouxe a amarela.",
      "Caio não trouxe a verde nem a amarela.",
    ],
    solution: "Caio",
    ending:
      "Caio levou a pasta para perto da luz azul enquanto procurava uma partitura. Ela volta à mesa antes do ensaio.",
  },
  {
    title: "A janela do depósito",
    scene:
      "Uma janela foi aberta no depósito. Lina, Miro e Nara saíram em horários diferentes; a última pessoa abriu a janela.",
    suspects: ["Lina", "Miro", "Nara"],
    clues: [
      "Quem saiu por último abriu a janela.",
      "Nara saiu antes de Miro.",
      "Lina não saiu antes de Miro.",
    ],
    solution: "Lina",
    ending:
      "Lina abriu a janela para ventilar o depósito depois da pintura. O cenário está seco para a próxima cena.",
  },
  {
    title: "O registro de tinta",
    scene:
      "Um registro foi assinado por Dora, Ivo ou Rui. Cada personagem usou uma caneta de cor diferente: vermelha, azul ou verde.",
    suspects: ["Dora", "Ivo", "Rui"],
    clues: [
      "O registro foi assinado com a caneta vermelha.",
      "Dora não usava a vermelha nem a azul; Rui usava a azul.",
      "Ivo não usava a azul nem a verde.",
    ],
    solution: "Ivo",
    ending:
      "Ivo registrou a troca de tinta no livro da oficina. A equipe encontra o pote certo na prateleira.",
  },
  {
    title: "O crachá do jardim",
    scene:
      "Bela, Téo e Yara usaram crachás diferentes com os números 6, 9 e 11. Uma pessoa moveu o vaso cenográfico.",
    suspects: ["Bela", "Téo", "Yara"],
    clues: [
      "Quem moveu o vaso usava o único crachá com número primo.",
      "Bela usou o número 6 e Téo usou o 9.",
      "Yara não usou o 6 nem o 9.",
    ],
    solution: "Yara",
    ending:
      "Yara moveu o vaso para que recebesse a luz da manhã. O jardineiro prepara um lugar fixo para ele.",
  },
  {
    title: "A primeira chegada",
    scene:
      "Eva, Hugo e Mila chegaram ao palco em horários diferentes. A primeira pessoa abriu a janela do cenário.",
    suspects: ["Eva", "Hugo", "Mila"],
    clues: [
      "Quem chegou primeiro abriu a janela.",
      "Eva chegou depois de Mila.",
      "Hugo chegou antes de Eva; Mila não foi a primeira.",
    ],
    solution: "Hugo",
    ending:
      "Hugo abriu a janela para arejar o palco antes do ensaio. A cortina de papel ficou presa para não voar.",
  },
]);
const fold = (v) =>
  String(v || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase();
function read(store, group, now) {
  const row = store.get(
    "SELECT state FROM party_sessions WHERE group_id=? AND kind=? AND expires>?",
    group,
    KIND,
    now,
  );
  return row ? JSON.parse(row.state) : null;
}
function save(store, group, game, now) {
  store.run(
    "UPDATE party_sessions SET state=?,expires=? WHERE group_id=? AND kind=?",
    JSON.stringify(game),
    now + TIMEOUT,
    group,
    KIND,
  );
}
function view(game) {
  if (game.phase === "joining")
    return { joining: true, players: game.players.length };
  if (game.phase === "finished") return { done: true, ...game.result };
  const current = CASES[game.caseIndex];
  if (!current) throw new RuleError("caso indisponível");
  return {
    joining: false,
    title: current.title,
    scene: current.scene,
    suspects: current.suspects,
    clues: current.clues.slice(0, game.revealed),
    player: game.players[game.turn],
    failures: game.failures,
  };
}
function open(store, group, host, now = Date.now()) {
  return store.tx(() => {
    prepareOpen(store, group, KIND, now);
    const cutoff = new Date(now - 31 * 86400000).toISOString().slice(0, 10);
    store.run(
      "DELETE FROM detective_rewards WHERE rowid IN (SELECT rowid FROM detective_rewards WHERE day<? ORDER BY day LIMIT 100)",
      cutoff,
    );
    const previous = read(store, group, now);
    if (previous && previous.phase !== "finished")
      throw new RuleError("já há uma investigação aberta");
    if (previous)
      store.run(
        "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
        group,
        KIND,
      );
    store.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      KIND,
      freshRoomCode(store),
      JSON.stringify({ host, players: [host], phase: "joining" }),
      now + TIMEOUT,
    );
  });
}
function join(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "joining")
      throw new RuleError("não há investigação recebendo participantes");
    if (game.players.includes(user))
      throw new RuleError("você já está na investigação");
    if (game.players.length >= LIMIT)
      throw new RuleError("a equipe está cheia");
    game.players.push(user);
    save(store, group, game, now);
    return game.players.length;
  });
}
function start(
  store,
  group,
  host,
  now = Date.now(),
  random = crypto.randomInt,
) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "joining")
      throw new RuleError("não há investigação aguardando");
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode iniciar",
      );
    if (game.players.length < 2)
      throw new RuleError("a investigação precisa de ao menos duas pessoas");
    game.phase = "playing";
    game.caseIndex = random(CASES.length);
    game.turn = 0;
    game.revealed = 0;
    game.failures = 0;
    game.turnStarted = now;
    game.acted = [];
    const state = view(game);
    save(store, group, game, now);
    return state;
  });
}
function status(store, group, now = Date.now()) {
  const game = read(store, group, now);
  if (!game) throw new RuleError("não há investigação ativa");
  return view(game);
}
function takeHost(store, group, user, now = Date.now()) {
  return transferHost(store, group, user, KIND, now);
}
function clue(store, group, user, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há investigação em andamento");
    if (game.players[game.turn] !== user)
      throw new RuleError("aguarde seu turno");
    const selected = CASES[game.caseIndex];
    if (game.revealed >= selected.clues.length)
      throw new RuleError(
        "todas as pistas já foram reveladas; escolha um personagem",
      );
    const text = selected.clues[game.revealed++];
    if (!game.acted?.includes(user)) (game.acted ||= []).push(user);
    game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    const next = view(game);
    save(store, group, game, now);
    return { text, next };
  });
}
function accuse(store, group, user, guess, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há investigação em andamento");
    if (game.players[game.turn] !== user)
      throw new RuleError("aguarde seu turno");
    if (!game.revealed)
      throw new RuleError("revele ao menos uma pista antes de escolher");
    const selected = CASES[game.caseIndex];
    const suspect = selected.suspects.find(
      (name) => fold(name) === fold(guess),
    );
    if (!suspect) throw new RuleError("escolha um dos personagens listados");
    if (!game.acted?.includes(user)) (game.acted ||= []).push(user);
    if (suspect === selected.solution) {
      const day = new Date(now).toISOString().slice(0, 10);
      let rewarded = 0;
      for (const player of game.players) {
        if (!game.acted.includes(player)) continue;
        const claimed = store.run(
          "INSERT OR IGNORE INTO detective_rewards VALUES(?,?,?)",
          group,
          player,
          day,
        );
        if (claimed.changes) {
          store.run(
            "INSERT INTO game_scores VALUES(?,?,1) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+1",
            group,
            player,
          );
          rewarded++;
        }
      }
      const result = {
        won: true,
        answer: selected.solution,
        ending: selected.ending,
        rewarded,
        players: game.players.length,
      };
      save(store, group, { host: game.host, phase: "finished", result }, now);
      return result;
    }
    game.failures++;
    if (game.failures >= 3) {
      const result = {
        lost: true,
        answer: selected.solution,
        ending: selected.ending,
      };
      save(store, group, { host: game.host, phase: "finished", result }, now);
      return result;
    }
    game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    const next = view(game);
    save(store, group, game, now);
    return { wrong: true, next };
  });
}
function skip(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há investigação em andamento");
    if (game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode passar um turno parado",
      );
    const started = Number.isFinite(game.turnStarted)
      ? game.turnStarted
      : store.get(
          "SELECT expires FROM party_sessions WHERE group_id=? AND kind=?",
          group,
          KIND,
        ).expires - TIMEOUT;
    if (now - started < TURN_WAIT)
      throw new RuleError("aguarde dois minutos desde o início deste turno");
    game.turn = (game.turn + 1) % game.players.length;
    game.turnStarted = now;
    const next = view(game);
    save(store, group, game, now);
    return next;
  });
}
function close(store, group, host, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, group, now);
    if (!game || game.host !== host)
      throw new RuleError(
        "apenas o responsável atual, inicialmente quem abriu, pode encerrar",
      );
    store.run(
      "DELETE FROM party_sessions WHERE group_id=? AND kind=?",
      group,
      KIND,
    );
    return game.phase === "finished";
  });
}
module.exports = {
  CASES,
  TIMEOUT,
  TURN_WAIT,
  open,
  join,
  start,
  status,
  takeHost,
  clue,
  accuse,
  skip,
  close,
};
