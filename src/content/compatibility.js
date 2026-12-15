"use strict";
const crypto = require("node:crypto");

const bands = Object.freeze([
  {
    pt: [
      "Rotas distantes",
      [
        "Nesta cena, até os mapas discordaram sobre o caminho. A aventura ainda pode render boas histórias.",
        "Um escolheu a trilha da montanha; o outro encontrou um café. Ninguém precisa mudar de destino.",
        "O dado imaginário pediu mais uma rodada antes de escrever qualquer roteiro.",
        "As bússolas fictícias apontam para lados diferentes. Respeitar o espaço também é uma escolha.",
      ],
    ],
    en: [
      "Distant routes",
      [
        "In this scene, even the maps disagree on the route. There is still a story to tell.",
        "One chose the mountain path; the other found a café. Neither needs to change course.",
        "The imaginary die asked for another roll before writing a script.",
        "The fictional compasses point apart. Giving each other space is a choice too.",
      ],
    ],
  },
  {
    pt: [
      "Bússolas em ajuste",
      [
        "A equipe imaginária ainda está escolhendo por qual porta entrar.",
        "Um pouco de conversa e talvez o mapa pare de ficar de cabeça para baixo.",
        "Há duas ideias na mesa e uma terceira xícara de chá esperando a negociação.",
        "A primeira missão da dupla é concordar sobre quem segura a lanterna.",
      ],
    ],
    en: [
      "Compasses adjusting",
      [
        "The imaginary team is still choosing which door to enter.",
        "A little conversation might turn the map the right way up.",
        "There are two ideas on the table and a third cup of tea waiting for negotiations.",
        "The pair's first mission is agreeing who carries the lantern.",
      ],
    ],
  },
  {
    pt: [
      "Parceria curiosa",
      [
        "Na versão sorteada da história, uma ideia completa a outra de um jeito inesperado.",
        "A missão parece equilibrada: metade planejamento, metade improviso.",
        "As lanternas acenderam juntas, embora ninguém tenha encontrado o interruptor.",
        "Há espaço para uma boa conversa e uma rota alternativa no mapa.",
      ],
    ],
    en: [
      "Curious partnership",
      [
        "In this random story, one idea complements the other in an unexpected way.",
        "The mission looks balanced: half planning, half improvisation.",
        "The lanterns lit together, though nobody found the switch.",
        "There is room for a good conversation and an alternate route on the map.",
      ],
    ],
  },
  {
    pt: [
      "Equipe afinada",
      [
        "A dupla fictícia passou pelo primeiro obstáculo sem derrubar o café.",
        "Um segura o mapa; o outro percebe a ponte que não estava desenhada.",
        "O plano improvisado ganhou uma trilha sonora e, surpreendentemente, funcionou.",
        "As duas lanternas iluminam bem o caminho. Quanxi aprova sem fazer discurso.",
      ],
    ],
    en: [
      "In sync",
      [
        "The fictional pair passed the first obstacle without spilling the coffee.",
        "One holds the map; the other notices a bridge that was not drawn.",
        "The improvised plan acquired a soundtrack and, surprisingly, worked.",
        "Both lanterns light the way. Quanxi approves without a speech.",
      ],
    ],
  },
  {
    pt: [
      "Dupla de lenda",
      [
        "O sorteio imaginou uma entrada cinematográfica. Até a névoa abriu passagem.",
        "A dupla termina a missão e ainda devolve as ferramentas à oficina.",
        "Dois passos, uma estratégia e nenhuma cadeira quebrada. Um recorde do grupo fictício.",
        "Quanxi olha o resultado, guarda a lâmina e diz: “Bom trabalho. Agora descansem.”",
      ],
    ],
    en: [
      "Legendary duo",
      [
        "The draw imagined a cinematic entrance. Even the fog cleared a path.",
        "The pair completes the mission and returns the tools to the workshop.",
        "Two steps, one plan and no broken chairs. A record for this fictional team.",
        "Quanxi sees the result, puts away her blade and says: “Good work. Now rest.”",
      ],
    ],
  },
]);

function formatCompatibility(
  score,
  language = "pt",
  random = crypto.randomInt,
) {
  if (!Number.isInteger(score) || score < 0 || score > 100)
    throw new RangeError("invalid compatibility score");
  const [title, lines] =
    bands[Math.floor(score / 21)][language === "en" ? "en" : "pt"];
  const scene = lines[random(lines.length)];
  return language === "en"
    ? `💞 Fictional compatibility: ${score}%.\n${title} — ${scene}\nJust a random game; no relationship was created.`
    : `💞 Compatibilidade fictícia: ${score}%.\n${title} — ${scene}\nApenas uma brincadeira aleatória; nenhum relacionamento foi criado.`;
}
module.exports = { formatCompatibility };
