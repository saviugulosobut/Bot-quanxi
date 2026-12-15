"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { randomInt } = require("node:crypto");
const meters = new Map();
let category;
for (const line of fs
  .readFileSync(path.join(__dirname, "../content/meters.txt"), "utf8")
  .trim()
  .split(/\r?\n/)) {
  if (line.startsWith("# ")) {
    category = line.slice(2);
    continue;
  }
  const [name, label, scene] = line.split("|");
  if (!/^[a-z]+$/.test(name) || !label || !scene || meters.has(name))
    throw Error("Medidor inválido: " + name);
  meters.set(name, { name, label, scene, category });
}
for (const line of fs
  .readFileSync(path.join(__dirname, "../content/meter-dialogue.txt"), "utf8")
  .trim()
  .split(/\r?\n/)) {
  const parts = line.split("|");
  const metric = meters.get(parts[0]);
  if (
    parts.length !== 3 ||
    !metric ||
    metric.dialogue ||
    !parts[1] ||
    !parts[2]
  )
    throw Error("Falas de medidor inválidas: " + parts[0]);
  metric.dialogue = Object.freeze(parts.slice(1));
}
if ([...meters.values()].some((metric) => !metric.dialogue))
  throw Error("Há medidores sem falas próprias.");
const tiers = [
  [
    "Sinal discreto",
    "O narrador ainda ajeita as páginas.",
    "A cortina quase não se moveu.",
    "O primeiro sino tocou baixinho.",
    "A lâmina continua embainhada.",
    "A plateia nem largou o café.",
    "A névoa guardou esta cena.",
    "Ninguém precisou levantar da cadeira.",
    "A história ainda é um sussurro.",
    "Um risco de giz apareceu no mapa.",
    "A primeira página ainda está limpa.",
    "O holofote piscou e voltou ao descanso.",
    "Uma peça se moveu, sem alarde.",
    "O relógio da torre segue tranquilo.",
    "O bilhete chegou dobrado em quatro.",
    "A arena ainda escuta o vento.",
    "Só o porteiro percebeu a entrada.",
    "Uma nota suave passou pela trilha.",
    "O cenário reserva espaço para surpresas.",
    "Um detalhe escapou do roteiro.",
    "A janela abriu só uma fresta.",
    "A mesa continua posta para o próximo ato.",
    "O capítulo começou sem pressa.",
    "A bússola deu um pequeno giro.",
    "Nada de aplausos antes da hora.",
  ],
  [
    "Em aquecimento",
    "O primeiro ato já ganhou uma pista.",
    "A cena começou; a trilha ainda está baixa.",
    "O relógio marcou o primeiro minuto.",
    "Uma silhueta surgiu na janela.",
    "O corredor já tem passos.",
    "As lanternas começaram a acender.",
    "Um bilhete apareceu sob a porta.",
    "O roteiro separou uma página.",
    "A porta abriu com um estalo.",
    "Um mapa novo chegou à mesa.",
    "A equipe parou para conferir a pista.",
    "A primeira aposta do narrador foi anotada.",
    "O cenário ganhou mais uma luz.",
    "Uma ideia bateu à porta.",
    "O velho rádio voltou a funcionar.",
    "A placa de entrada ganhou uma seta.",
    "O segundo copo de chá já foi servido.",
    "Uma pegada surgiu perto da janela.",
    "O tabuleiro recebeu a primeira peça.",
    "A plateia cochichou alguma coisa.",
    "Alguém levantou a sobrancelha.",
    "O mensageiro voltou com novidades.",
    "O vento virou uma página do livro.",
    "A cidade ouviu um sinal distante.",
  ],
  [
    "Presença notável",
    "Já dá para ouvir a trilha mudando.",
    "O elenco começou a prestar atenção.",
    "Uma espada riscou o ar.",
    "O cartaz agora tem seu lugar.",
    "A plateia pediu silêncio.",
    "O mapa ganhou uma marca vermelha.",
    "A próxima cena promete movimento.",
    "O sino soou no meio da praça.",
    "O mapa já tem mais perguntas do que respostas.",
    "O capitão pediu que repetissem a jogada.",
    "A arena registrou o momento.",
    "Um detalhe mudou o rumo da conversa.",
    "A cadeira da primeira fila foi ocupada.",
    "O relógio acelerou por um instante.",
    "A próxima página veio com uma dobra.",
    "O narrador marcou a cena com tinta vermelha.",
    "Até a chuva entrou no ritmo.",
    "Um convite inesperado apareceu na mesa.",
    "O capítulo acaba de encontrar seu ritmo.",
    "A bússola insiste em apontar para o palco.",
    "O público já escolheu sua teoria.",
    "Alguém pediu uma câmera mais próxima.",
    "As lanternas não estão acesas por acaso.",
    "A cidade ganhou assunto para o intervalo.",
  ],
  [
    "Conquista de temporada",
    "A plateia já pediu um episódio extra.",
    "Até o narrador largou o café.",
    "A cortina abriu antes da hora.",
    "As luzes da arena ficaram acesas.",
    "A guilda reservou a melhor mesa.",
    "Uma nova lenda ganhou capítulo.",
    "O placar não coube no quadro.",
    "Até a névoa parou para olhar.",
    "As portas do salão abriram de uma vez.",
    "O narrador sublinhou esta passagem.",
    "A arena inteira aguardou a próxima jogada.",
    "Um cartaz apareceu antes do fim do ato.",
    "Até a torre respondeu com outro sino.",
    "A trilha sonora decidiu aumentar o volume.",
    "A mesa da guilda ficou pequena para a história.",
    "O mapa precisou de uma legenda especial.",
    "O vento levou a notícia até as docas.",
    "A equipe exigiu uma reprise imediata.",
    "O velho rádio pediu mais alguns minutos.",
    "O capítulo ganhou uma ilustração própria.",
    "Nenhum figurante ficou olhando o relógio.",
    "A última peça encontrou seu lugar.",
    "A cortina hesitou antes de fechar.",
    "A cidade reservou lugar na primeira fila.",
  ],
  [
    "Cena lendária",
    "O episódio acaba aqui. Os créditos que esperem.",
    "A névoa se abriu só para deixar a cena passar.",
    "O sino final tocou duas vezes.",
    "A cidade inteira ouviu a trilha.",
    "Essa cena pediu uma segunda temporada.",
    "Até o chefe final fez silêncio.",
    "O telhado virou palco por uma noite.",
    "A espada nem precisou sair da bainha.",
    "O relógio parou para não perder a cena.",
    "A lenda chegou antes do mensageiro.",
    "O roteiro precisou de uma página maior.",
    "Até a torre pediu uma foto do placar.",
    "As estrelas trocaram de lugar para assistir.",
    "O último sino guardou o eco para amanhã.",
    "A arena incluiu esta noite no calendário.",
    "O capítulo virou assunto em todas as mesas.",
    "A névoa devolveu o caminho com aplausos.",
    "A equipe pediu para contar essa história outra vez.",
    "O telhado ganhou vista para uma nova lenda.",
    "O narrador fechou o livro e sorriu.",
    "Até o mapa quis participar da comemoração.",
    "A cortina abriu uma vez mais, por insistência geral.",
    "O placar precisou de uma moldura.",
    "Quanxi deixou o chá esfriar para ver o final.",
  ],
];
const voice = {
  Personalidade: [
    "Ensaio silencioso",
    "Primeira impressão",
    "Voz própria",
    "Cena marcante",
    "Comando do palco",
  ],
  Comédia: [
    "Sem plateia",
    "Risada contida",
    "Riso no salão",
    "Cortina em chamas",
    "Cômico lendário",
  ],
  "Vilania fictícia": [
    "Sombra distante",
    "Entrada no covil",
    "Antagonista em cena",
    "Senhor do último ato",
    "CHEFE FINAL",
  ],
  Sobrevivência: [
    "Abrigo distante",
    "Primeira trilha",
    "Rota encontrada",
    "Luz no horizonte",
    "Última lanterna acesa",
  ],
  "Cenários absurdos": [
    "Um detalhe estranho",
    "Momento de confusão",
    "Roteiro descarrilado",
    "Notícia no multiverso",
    "Fim das leis da barraca",
  ],
  "Lâminas e aventura": [
    "Treino",
    "Primeira lâmina",
    "Caçador de campo",
    "Mestre da arena",
    "Guardião da névoa",
  ],
  Convivência: [
    "Chegada discreta",
    "Primeiro aceno",
    "Presença na mesa",
    "Conselho da guilda",
    "Casa cheia",
  ],
  "Talento e ofício": [
    "Rascunho",
    "Aprendizado",
    "Trabalho limpo",
    "Obra de mestre",
    "Feito de museu",
  ],
  "Estilo e cena": [
    "Luz baixa",
    "Entrada discreta",
    "No foco",
    "Estreia de gala",
    "Última cena do filme",
  ],
  "Acasos e futuro": [
    "Sinal fraco",
    "Mapa em aberto",
    "Pista encontrada",
    "Virada das estrelas",
    "Destino reescrito",
  ],
};
function result(metric, points, random = randomInt) {
  const band = Math.min(4, Math.floor(points / 21));
  const [fallback, ...lines] = tiers[band];
  const tier = voice[metric.category]?.[band] || fallback;
  const openers = [
    `Missão da cena: ${metric.scene}.`,
    `Nesta rodada, o roteiro pediu para ${metric.scene}.`,
    `A névoa propôs uma tarefa: ${metric.scene}.`,
    `No palco de hoje, a missão é ${metric.scene}.`,
  ];
  const opening = random(openers.length);
  return `${metric.label}: *${points}%* — ${tier}\n${"█".repeat(Math.floor(points / 10))}${"░".repeat(10 - Math.floor(points / 10))}\n${openers[opening]}\n${metric.dialogue[opening % metric.dialogue.length]}\n_${lines[random(lines.length)]}_`;
}
function participants(c, self = true) {
  const ids = [...new Set(c.message?.mentionedIds || [])];
  if (!ids.length) return self ? [] : null;
  const allowed = new Set(
    (c.chat?.participants || []).map((p) => p.id._serialized),
  );
  if (ids.some((id) => !allowed.has(id))) return null;
  return ids.length ? ids : self ? [] : null;
}
async function single(c, metric) {
  const ids = participants(c);
  if (!ids || ids.length > 1)
    return "Escolha uma pessoa deste grupo ou jogue sem menção para usar a sua própria ficha.";
  const identity = ids.length
    ? await require("../core/privacy").publicIdentity(c, ids[0])
    : null;
  const who = identity?.label || "Você";
  const text = `╭━━〔 ⚔️ QUANXI ANALYSIS 〕━━╮\n🎭 ${metric.category} · ${who}\n${result(metric, randomInt(101))}\n╰── Sorteio fictício. Não descreve ninguém.`;
  if (ids.length) {
    await c.message.reply(text, undefined, {
      mentions: identity.mention ? [identity.mention] : [],
    });
    return;
  }
  return text;
}
module.exports = (reg) => {
  for (const metric of meters.values()) {
    if (metric.name === "forca") continue;
    reg.add({
      name: metric.name,
      category: "Medidores",
      meter: true,
      usage: "[@pessoa]",
      description: "Cena fictícia: " + metric.scene,
      run: (c) => single(c, metric),
    });
  }
  reg.add({
    name: "medir",
    category: "Medidores",
    meter: true,
    usage: "medidor [@pessoa]",
    description: "Joga com um medidor do catálogo",
    run: (c) => {
      const metric = meters.get(c.args[0]?.toLowerCase());
      return metric
        ? single(c, metric)
        : `Escolha o medidor. Ex.: ${c.prefix}medir vilao. Veja ${c.prefix}medidores.`;
    },
  });
  reg.add({
    name: "medidores",
    category: "Medidores",
    usage: "[categoria ou termo] [página]",
    description: "Pesquisa no catálogo de medidores",
    run: async (c) => {
      const normalize = (s) =>
        s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      const list = [...meters.values()];
      const input = c.text.trim();
      if (!input)
        return `⚔️ ${list.length} medidores fictícios\n${[...new Set(list.map((x) => x.category))].join(" · ")}\nUse ${c.prefix}medidores vilania, ${c.prefix}medidores pagina 1 ou ${c.prefix}medir vilao.`;
      const suffix = /^(.*?)\s+(\d+)$/.exec(input);
      let term = suffix ? suffix[1].trim() : input;
      const page = suffix ? Number(suffix[2]) : 1;
      if (normalize(term) === "pagina") term = "";
      if (!Number.isSafeInteger(page) || page < 1 || term.length > 80)
        return `Escolha um termo curto e uma página positiva. Ex.: ${c.prefix}medidores pagina 1.`;
      const matches = list.filter((m) =>
        normalize(m.category + " " + m.name + " " + m.label).includes(
          normalize(term),
        ),
      );
      if (!matches.length) return "Não encontrei cenas com esse termo.";
      const total = Math.ceil(matches.length / 18);
      if (page > total) return `Página indisponível. Escolha de 1 a ${total}.`;
      const rows = matches
        .slice((page - 1) * 18, page * 18)
        .map((m) => `${c.prefix}medir ${m.name} — ${m.label}`);
      const next =
        page < total
          ? `\nPróxima: ${c.prefix}medidores ${term || "pagina"} ${page + 1}`
          : "";
      return `⚔️ MEDIDORES · página ${page}/${total} · ${matches.length} cena(s)\n${rows.join("\n")}${next}`;
    },
  });
  for (const name of ["rankmedidor", "disputamedidor"])
    reg.add({
      name,
      category: "Medidores",
      meter: true,
      permission: "grupo",
      usage: "medidor @pessoa @pessoa",
      description:
        "Sorteia pontuações para participantes deste grupo, sem manter histórico",
      run: async (c) => {
        const metric = meters.get(c.args[0]?.toLowerCase()),
          ids = participants(c, false);
        if (
          !metric ||
          !ids ||
          ids.length < 2 ||
          ids.length > (name === "rankmedidor" ? 8 : 2)
        )
          return "Escolha um medidor e marque duas pessoas deste grupo (até oito no ranking).";
        const ranked = ids
          .map((id) => [id, randomInt(101)])
          .sort((a, b) => b[1] - a[1]);
        const identities = await Promise.all(
          ranked.map(([id], i) =>
            require("../core/privacy").publicIdentity(
              c,
              id,
              `Participante ${i + 1}`,
            ),
          ),
        );
        const lines = ranked.map(
          ([, score], i) => `${i + 1}. ${identities[i].label} — ${score}%`,
        );
        const ending =
          ranked[0][1] === ranked[1][1]
            ? "Empate no topo. A névoa pediu revanche."
            : "A cidade vai comentar esta cena até amanhã.";
        await c.message.reply(
          `⚔️ ${metric.label} · rodada fictícia\n${lines.join("\n")}\n${ending}`,
          undefined,
          {
            mentions: identities
              .map((identity) => identity.mention)
              .filter(Boolean),
          },
        );
      },
    });
};
module.exports.meters = meters;
module.exports.single = single;
module.exports.result = result;
