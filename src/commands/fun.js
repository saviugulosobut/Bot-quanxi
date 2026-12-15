"use strict";
const crypto = require("node:crypto");
const { phoneId } = require("../core/router");
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "Diversão" });
  add({
    name: "ship",
    aliases: ["shipar", "compatibilidade"],
    usage: "@pessoa [@pessoa]",
    description: "Compatibilidade fictícia entre pessoas",
    run: async (c) => {
      const ids = c.message.mentionedIds || [];
      if (!ids.length || ids.length > 2) return "Marque uma ou duas pessoas.";
      const people =
        ids.length === 1
          ? [c.actor, await phoneId(c.client, ids[0], { isActive: c.isActive })]
          : await Promise.all(
              ids.map((id) => phoneId(c.client, id, { isActive: c.isActive })),
            );
      if (c.isActive && !c.isActive()) return;
      if (people.some((id) => !id)) return "⚠️ Identidade não verificável.";
      if (people.some((id) => c.store.protected(id)))
        return "💍 QUANXI NÃO ESTÁ DISPONÍVEL.\nTente encontrar alguém que aceite participar da brincadeira.";
      if (people[0] === people[1]) return "Marque duas pessoas diferentes.";
      return require("../content/compatibility").formatCompatibility(
        crypto.randomInt(101),
        c.language,
      );
    },
  });
  const lines = {
    fato: [
      "Polvos têm três corações.",
      "A luz do Sol leva cerca de oito minutos para chegar à Terra.",
    ],
    conselho: [
      "Descanse antes de tomar uma decisão difícil.",
      "Um passo de cada vez também é progresso.",
      "Antes de correr para a próxima missão, confira se o caminho é seu.",
      "Uma pergunta bem feita pode economizar uma longa volta.",
      "Quando o plano ficar pesado, divida-o em tarefas menores.",
      "Peça ajuda quando precisar; carregar tudo não é uma regra do jogo.",
      "Deixe espaço para mudar de ideia quando surgirem informações novas.",
      "Nem toda mensagem precisa de resposta imediata. Respire e escolha o momento.",
    ],
    elogio: [
      "Sua presença faz diferença.",
      "Você tem coragem para seguir.",
      "Sua curiosidade sabe abrir portas interessantes.",
      "Seu jeito de procurar soluções merece uma boa trilha sonora.",
      "Há espaço na equipe para ideias como as suas.",
      "Você trouxe uma boa energia para esta cena.",
      "Sua disposição para tentar de novo tem valor.",
      "Você merece uma pausa tão caprichada quanto seus planos.",
    ],
    cantada: [
      "Você é uma estrela? Porque iluminou esta conversa.",
      "Se esta conversa fosse uma missão, eu guardaria um lugar para você na equipe.",
      "Você trouxe um mapa? Minha próxima boa ideia parece passar por esta conversa.",
      "Posso oferecer um café imaginário? A companhia já parece interessante.",
      "Até a névoa ficou curiosa para saber como esta conversa continua.",
      "Se simpatia fosse lanterna, a sala já estaria bem iluminada.",
      "Sua mensagem apareceu e a missão ficou um pouco mais divertida.",
      "Entre tantos caminhos no mapa, gostei de encontrar esta conversa.",
    ],
    piada: [
      "Por que o livro de matemática ficou triste? Porque tinha muitos problemas.",
      "A bússola pediu férias: estava cansada de ser sempre apontada.",
      "O sino chegou cedo ao ensaio. Disse que não queria perder a batida.",
      "A lanterna entrou para a equipe porque tinha boas ideias para iluminar a reunião.",
      "O mapa se perdeu no próprio rascunho e pediu uma segunda dobra.",
      "O dado abriu uma padaria. Seu produto favorito era o pão de seis lados.",
      "A armadura pediu um dia de folga: precisava tirar um peso dos ombros.",
      "O relógio foi chamado para a missão porque sabia trabalhar contra o tempo.",
    ],
    frase: [
      "A força não precisa fazer barulho.",
      "Silêncio também pode ser uma resposta.",
      "Uma lâmina afiada também sabe quando ficar na bainha.",
      "A calma não precisa pedir licença ao barulho.",
      "Escolher a próxima direção já é parte da viagem.",
      "Nenhum mapa precisa mostrar todos os caminhos de uma vez.",
      "Uma boa equipe deixa espaço para cada pessoa respirar.",
      "Até uma noite longa termina quando alguém acende a primeira lanterna.",
    ],
    motivacao: [
      "Continue. Seu próximo passo importa.",
      "O descanso faz parte da jornada.",
      "Não precisa vencer a semana inteira hoje. Escolha uma etapa possível.",
      "Recomeçar com mais informação também conta como avançar.",
      "Sua próxima tentativa pode ser menor, mais calma e ainda assim importante.",
      "Você não precisa correr para provar que está seguindo em frente.",
      "Celebre o que conseguiu fazer e deixe o restante para outro turno.",
      "A equipe também se fortalece quando alguém sabe pedir uma pausa.",
    ],
  };
  for (const [name, choices] of Object.entries(lines))
    add({
      name,
      description: "Envia uma mensagem de entretenimento",
      run: async () => choices[crypto.randomInt(choices.length)],
    });
};
