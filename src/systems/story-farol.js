"use strict";
// A second original story; node names are prefixed to preserve existing sessions.
module.exports = Object.freeze({
  farol_inicio: {
    title: "A carta que chegou amanhã",
    text: "No balcão da estação há uma carta datada de amanhã. A remetente, uma guardiã do farol, pede ajuda antes que a maré cubra a passagem. Quanxi dobra o bilhete: ‘Temos uma noite. Escolha onde começar.’",
    choices: [
      ["Investigar os registros da estação", "farol_estacao"],
      ["Seguir para a vila junto ao farol", "farol_vila"],
    ],
  },
  farol_estacao: {
    title: "O balcão das chegadas",
    text: "O atendente Ícaro encontra dois registros para o mesmo trem: um foi cancelado; o outro traz passageiros que ninguém viu. Uma chave de cobre está presa entre as páginas.",
    choices: [
      ["Abrir o depósito com a chave", "farol_deposito"],
      ["Conversar com Ícaro sobre o trem", "farol_trilhos"],
    ],
  },
  farol_vila: {
    title: "As luzes da enseada",
    text: "A eletricista Nara tenta manter as lanternas acesas. Na água, uma pequena embarcação deriva sem tripulação; na colina, a guardiã observa o mar com uma luneta.",
    choices: [
      ["Ajudar Nara na oficina", "farol_oficina"],
      ["Subir até a guardiã", "farol_colina"],
    ],
  },
  farol_deposito: {
    title: "Um mapa de lugares ausentes",
    text: "O depósito guarda um mapa que muda quando alguém conta uma lembrança. Há uma rota desenhada para o farol e uma segunda linha que termina antes da ponte.",
    choices: [
      ["Usar o mapa para preparar a ponte", "farol_fim_ponte"],
      ["Levar o mapa à guardiã", "farol_fim_mapa"],
    ],
  },
  farol_trilhos: {
    title: "O passageiro que ficou",
    text: "Ícaro admite que registrou o trem duas vezes: queria reservar uma viagem para quem não conseguiu partir na véspera. Ele pede ajuda para explicar o engano sem apagar o registro.",
    choices: [
      ["Organizar uma nova partida", "farol_fim_trem"],
      ["Transformar o registro em memorial", "farol_fim_memorial"],
    ],
  },
  farol_oficina: {
    title: "A peça que falta",
    text: "Nara pode reparar a luz com uma bobina guardada para a estação ou improvisar uma lente usando as lanternas da vila. Nenhuma escolha precisa deixar alguém no escuro.",
    choices: [
      ["Pedir a bobina e depois repô-la", "farol_fim_bobina"],
      ["Montar a lente com a vila", "farol_fim_lente"],
    ],
  },
  farol_colina: {
    title: "A guardiã da maré",
    text: "A guardiã explica a carta: o relógio do farol corre um dia adiantado, e ela não sabia quando a ponte ficaria segura. Uma placa antiga marca o nível da água, mas a tinta quase sumiu.",
    choices: [
      ["Marcar novamente a altura da maré", "farol_fim_mare"],
      ["Criar sinais com a embarcação", "farol_fim_barco"],
    ],
  },
  farol_fim_ponte: {
    end: true,
    text: "Vocês reforçam a ponte antes da maré e marcam uma rota de volta. Ao amanhecer, o trem chega com ferramentas e gente para ajudar. Quanxi devolve a chave ao atendente: ‘Desta vez, a porta pode ficar aberta.’",
  },
  farol_fim_mapa: {
    end: true,
    text: "A guardiã acrescenta ao mapa o caminho que só aparece com a maré baixa. Ninguém precisa atravessar no escuro; o bilhete de amanhã vira um aviso para todas as noites seguintes.",
  },
  farol_fim_trem: {
    end: true,
    text: "Ícaro corrige o horário e organiza uma partida para quem ainda quer viajar. O trem sai mais tarde, com um lugar reservado para o atendente conhecer a cidade do outro lado.",
  },
  farol_fim_memorial: {
    end: true,
    text: "O registro antigo permanece na estação, acompanhado de uma nota que explica o engano e lembra os passageiros. Ícaro pendura um sino pequeno ao lado: cada chegada terá seu próprio som.",
  },
  farol_fim_bobina: {
    end: true,
    text: "A estação empresta a bobina e a luz do farol volta antes da cheia. Pela manhã, Nara e Quanxi entregam uma peça nova ao atendente, junto de um recibo que ele insiste em emoldurar.",
  },
  farol_fim_lente: {
    end: true,
    text: "A vila reúne lanternas diferentes e constrói uma lente irregular. O facho percorre a água em cores, suficiente para guiar a embarcação. Nara promete melhorar o mecanismo sem apagar nenhuma lanterna.",
  },
  farol_fim_mare: {
    end: true,
    text: "Vocês restauram as marcas da maré e ajustam o relógio do farol. A guardiã envia uma carta com a data correta. Quanxi sorri de lado: ‘Finalmente uma previsão que cabe no calendário.’",
  },
  farol_fim_barco: {
    end: true,
    text: "A embarcação recebe uma luz de sinalização e passa a avisar quando a travessia está livre. A guardiã cria uma escala com a vila; a próxima mensagem não precisará atravessar o tempo.",
  },
});
