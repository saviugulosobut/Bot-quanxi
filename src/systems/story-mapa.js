"use strict";

// Original fiction; node identifiers are prefixed to preserve saved sessions.
module.exports = Object.freeze({
  mapa_inicio: {
    title: "O mapa das janelas apagadas",
    text: "Uma rua desapareceu dos mapas durante a noite. Quanxi entrega a você um desenho com oito janelas vazias: cada uma pertence a alguém que ainda espera voltar para casa. A biblioteca e o cais guardam pistas diferentes.",
    choices: [
      ["Procurar o primeiro mapa na biblioteca", "mapa_biblioteca"],
      ["Seguir a maré até o cais", "mapa_cais"],
    ],
  },
  mapa_biblioteca: {
    title: "A biblioteca das ruas móveis",
    text: "A bibliotecária encontrou páginas que mudam de lugar sempre que alguém tenta desenhar a rua de memória. Um mapa está preso no encadernamento; outro aparece no reflexo de uma ponte.",
    choices: [
      ["Abrir o encadernamento com cuidado", "mapa_papel"],
      ["Seguir o reflexo até a ponte", "mapa_ponte"],
    ],
  },
  mapa_cais: {
    title: "O cais sem endereço",
    text: "Uma barqueira recolhe cartas sem destino. A faroleira diz que as janelas apagaram para proteger seus moradores de uma luz que seguia nomes escritos em tinta azul.",
    choices: [
      ["Ajudar a faroleira a ajustar a luz", "mapa_faroleira"],
      ["Investigar as cartas com a barqueira", "mapa_cartas"],
    ],
  },
  mapa_papel: {
    title: "O mapa costurado",
    text: "Dentro do livro há um mapa de tecido com nomes bordados, não escritos. A bibliotecária oferece linha dourada para restaurá-lo ou uma tesoura para retirar os nomes antes de copiá-lo.",
    choices: [
      ["Restaurar o mapa junto às pessoas da rua", "mapa_fim_bordado"],
      ["Copiar o caminho sem os nomes", "mapa_fim_copia"],
    ],
  },
  mapa_ponte: {
    title: "A ponte de vidro fosco",
    text: "O reflexo aponta para uma rua escondida, mas a água vai baixar ao amanhecer. Uma moradora sugere marcar a rota com sinos; outra prefere esperar todos concordarem.",
    choices: [
      ["Pendurar sinos que só tocam ao vento", "mapa_fim_sinos"],
      ["Chamar os moradores para decidir", "mapa_fim_assembleia"],
    ],
  },
  mapa_faroleira: {
    title: "A lente que escutava nomes",
    text: "A lente do farol segue qualquer nome escrito em azul. A faroleira pode cobri-la com vidro âmbar ou desligá-la enquanto procura uma peça nova. Os barcos precisam de orientação.",
    choices: [
      ["Cobrir a lente e testar com a barqueira", "mapa_fim_ambar"],
      [
        "Desligar a lente e guiar os barcos por lanternas",
        "mapa_fim_lanternas",
      ],
    ],
  },
  mapa_cartas: {
    title: "Cartas para uma rua escondida",
    text: "As cartas descrevem cheiros de pão, janelas verdes e uma árvore inclinada. A barqueira oferece entregá-las uma a uma ou criar uma caixa postal onde ninguém precise revelar o endereço.",
    choices: [
      ["Entregar as cartas acompanhando seus autores", "mapa_fim_entrega"],
      ["Abrir uma caixa postal na praça", "mapa_fim_caixa"],
    ],
  },
  mapa_fim_bordado: {
    end: true,
    text: "Os moradores bordam o caminho novamente e guardam seus nomes no verso, onde só eles podem vê-los. As janelas acendem uma a uma. Quanxi devolve o mapa à bibliotecária com um ponto torto que ninguém quis desfazer.",
  },
  mapa_fim_copia: {
    end: true,
    text: "O novo mapa mostra curvas e esquinas sem registrar nomes. Quem procura a rua pode chegar à praça e pedir orientação. A bibliotecária arquiva o tecido original em uma caixa escolhida pelos moradores.",
  },
  mapa_fim_sinos: {
    end: true,
    text: "Os pequenos sinos indicam a ponte quando o vento sopra do mar. Moradores testam a rota antes de convidar visitantes. Ao amanhecer, Quanxi entrega o último sino a uma criança que conhece o caminho de cor.",
  },
  mapa_fim_assembleia: {
    end: true,
    text: "A reunião dura mais que a maré, mas encontra outro caminho pelo jardim. A rua escolhe quando aparecer e para quem entregar cópias do mapa. Na ponte vazia fica apenas um aviso: pergunte antes de desenhar.",
  },
  mapa_fim_ambar: {
    end: true,
    text: "O vidro âmbar deixa passar luz suficiente para os barcos, mas a lente já não persegue os nomes. A faroleira anota o teste em um caderno e pede à barqueira que confira a rota toda semana.",
  },
  mapa_fim_lanternas: {
    end: true,
    text: "Enquanto a lente descansa, lanternas de mão desenham uma passagem segura no cais. A faroleira encomenda uma peça nova. Quanxi leva uma das lanternas até a rua e devolve seu mapa sem escrever um nome sequer.",
  },
  mapa_fim_entrega: {
    end: true,
    text: "Cada remetente acompanha a barqueira até a praça, onde os destinatários escolhem se querem receber visitas. Algumas cartas são lidas ali mesmo; outras seguem dobradas no bolso até a hora certa.",
  },
  mapa_fim_caixa: {
    end: true,
    text: "A caixa postal recebe cartas sem pedir endereços. A barqueira combina entregas com cada destinatário, e a rua reaparece apenas nos mapas de quem mora nela. Quanxi deixa a primeira carta: um desenho de oito janelas acesas.",
  },
});
