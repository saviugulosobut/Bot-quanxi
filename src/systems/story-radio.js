"use strict";

// Original fiction. Prefixes keep saved pages distinct from the other books.
module.exports = Object.freeze({
  radio_inicio: {
    title: "A rádio que esperava a chuva",
    text: "Na primeira noite sem chuva, todos os rádios da cidade transmitem um minuto de silêncio. Quanxi encontra uma fita com a etiqueta ‘devolver antes do amanhecer’ e pede sua ajuda. Uma pista está na praça; outra, na estação de trem.",
    choices: [
      ["Levar a fita à praça", "radio_praca"],
      ["Investigar a estação", "radio_estacao"],
    ],
  },
  radio_praca: {
    title: "A praça sem música",
    text: "Uma vendedora conhece a fita, mas não a voz gravada nela. No alto, a operadora da antiga rádio tenta consertar uma antena. As duas acreditam que a transmissão pode ser restaurada de formas diferentes.",
    choices: [
      ["Conversar com a vendedora na feira", "radio_feira"],
      ["Subir ao telhado da rádio", "radio_telhado"],
    ],
  },
  radio_estacao: {
    title: "A plataforma de vozes",
    text: "O relógio da estação parou no mesmo minuto do silêncio. Uma relojoeira oferece ferramentas; o arquivo da estação guarda listas de transmissões antigas, sem identificar quem falou.",
    choices: [
      ["Visitar a oficina da relojoeira", "radio_oficina"],
      ["Examinar o arquivo da estação", "radio_arquivo"],
    ],
  },
  radio_feira: {
    title: "A banca de fitas",
    text: "A vendedora explica que o minuto silencioso era uma pausa para mensagens que as pessoas ainda não sabiam se queriam compartilhar. Ela tem fitas guardadas e um pequeno alto-falante desligado.",
    choices: [
      ["Revisar as fitas com seus autores", "radio_fitas"],
      ["Preparar uma nova transmissão na banca", "radio_banca"],
    ],
  },
  radio_telhado: {
    title: "Antena entre nuvens",
    text: "A operadora mostra uma antena quebrada e uma fileira de lanternas usadas quando o rádio falha. A cidade precisa saber que a pausa foi intencional, sem expor mensagens particulares.",
    choices: [
      ["Ajudar a reparar a antena", "radio_antena"],
      ["Usar as lanternas como sinal", "radio_luzes"],
    ],
  },
  radio_oficina: {
    title: "A engrenagem da pausa",
    text: "A relojoeira encontra uma engrenagem presa no gravador. Em uma gaveta há cartas nunca transmitidas, cada uma fechada por seu remetente. Quanxi segura a lanterna e espera sua decisão.",
    choices: [
      ["Trabalhar no mecanismo", "radio_mecanismo"],
      ["Cuidar das cartas fechadas", "radio_cartas"],
    ],
  },
  radio_arquivo: {
    title: "O arquivo sem nomes",
    text: "O livro de horários registra um minuto reservado a cada madrugada. A bibliotecária sabe onde estão as gravações; um mapa de frequências talvez explique por que o silêncio chegou a todas as casas.",
    choices: [
      ["Estudar o mapa de frequências", "radio_catalogo"],
      ["Conversar com a bibliotecária", "radio_biblioteca"],
    ],
  },
  radio_fitas: {
    title: "Fitas com donos",
    text: "Os autores chegam à banca e reconhecem suas próprias gravações. Alguns querem ouvir antes de decidir; outros preferem que as fitas sejam apagadas. A vendedora oferece dois planos para a noite.",
    choices: [
      ["Organizar audições individuais", "radio_fim_audicoes"],
      ["Preparar uma oficina de apagamento", "radio_fim_apagamento"],
    ],
  },
  radio_banca: {
    title: "Uma frequência emprestada",
    text: "O alto-falante pode anunciar a pausa ou abrir espaço para novas histórias. A vendedora sugere um horário combinado; Quanxi propõe começar com um recado curto e deixar a escolha para cada pessoa.",
    choices: [
      ["Publicar um horário para histórias voluntárias", "radio_fim_horario"],
      ["Transmitir somente o recado de Quanxi", "radio_fim_recado"],
    ],
  },
  radio_antena: {
    title: "A antena inclinada",
    text: "A antena volta a girar, mas o cabo antigo mistura a frequência da praça com a das casas. A operadora pode substituí-lo agora ou apontar a antena apenas para o alto-falante da praça.",
    choices: [
      ["Trocar o cabo com a operadora", "radio_fim_cabo"],
      ["Apontar a antena para a praça", "radio_fim_praca"],
    ],
  },
  radio_luzes: {
    title: "Linguagem de lanternas",
    text: "As lanternas alcançam a praça, mas não as casas mais distantes. Uma mensageira oferece levar cartões explicativos; outra ideia é esperar o amanhecer e reunir vizinhos para combinar um sinal.",
    choices: [
      ["Enviar cartões com a mensageira", "radio_fim_cartoes"],
      ["Criar um sinal junto aos vizinhos", "radio_fim_sinal"],
    ],
  },
  radio_mecanismo: {
    title: "Dentro do gravador",
    text: "A peça quebrada pode ser reparada com cobre, ou substituída por um mecanismo novo que mantenha o silêncio entre programas. A relojoeira pede que você escolha o próximo passo.",
    choices: [
      ["Reparar a peça original", "radio_fim_cobre"],
      ["Construir um mecanismo novo", "radio_fim_peca"],
    ],
  },
  radio_cartas: {
    title: "Envelopes lacrados",
    text: "As cartas têm apenas números de protocolo. A estação consegue contatar seus autores sem abrir os envelopes, ou pode guardá-los até que alguém peça sua devolução.",
    choices: [
      ["Pedir à estação que contate os autores", "radio_fim_contato"],
      ["Guardar os envelopes em segurança", "radio_fim_envelopes"],
    ],
  },
  radio_catalogo: {
    title: "O mapa das frequências",
    text: "O mapa revela um transmissor compartilhado entre a praça e o relógio. A bibliotecária pode decifrar as anotações antes do teste, ou vocês podem testar a frequência com um tom sem gravações.",
    choices: [
      ["Decifrar as anotações", "radio_fim_mapa"],
      ["Testar com um tom neutro", "radio_fim_tom"],
    ],
  },
  radio_biblioteca: {
    title: "Uma sala para escutar",
    text: "A bibliotecária preparou fones para que cada autor escute sua fita sem transmiti-la. Ela também pode deixar a sala silenciosa e reservar os equipamentos para outro dia.",
    choices: [
      ["Abrir a sala para audições individuais", "radio_fim_fones"],
      ["Reservar a sala para outro dia", "radio_fim_sala"],
    ],
  },
  radio_fim_audicoes: {
    end: true,
    text: "Cada autor escuta sua fita em particular e decide o destino dela. Algumas voltam para casa; outras são autorizadas para o próximo programa. Quanxi anota apenas os horários e deixa os nomes fora da lista.",
  },
  radio_fim_apagamento: {
    end: true,
    text: "A oficina ensina cada pessoa a apagar a própria fita. Quem prefere guardá-la recebe uma caixa identificada somente por um símbolo escolhido por ela. O minuto silencioso permanece no rádio como uma pausa, não como uma perda.",
  },
  radio_fim_horario: {
    end: true,
    text: "A banca publica um horário para histórias oferecidas voluntariamente. Na primeira noite, uma criança conta como aprendeu a reconhecer a chuva pelo cheiro. A cidade escuta; ninguém precisa preencher o silêncio seguinte.",
  },
  radio_fim_recado: {
    end: true,
    text: "Quanxi aperta o botão e diz: ‘A pausa é de vocês. Falem quando quiserem.’ O recado dura menos de dez segundos. A vendedora desliga o alto-falante e serve chá enquanto a praça decide o que fazer amanhã.",
  },
  radio_fim_cabo: {
    end: true,
    text: "O cabo novo separa a praça das frequências das casas. A operadora testa a ligação com uma nota de piano e registra a mudança no caderno. O minuto de silêncio continua disponível para quem desejar usá-lo.",
  },
  radio_fim_praca: {
    end: true,
    text: "A antena aponta somente para o alto-falante da praça. A operadora explica a pausa sem reproduzir as fitas. Antes de descer, Quanxi prende o cabo antigo para que ele não volte a tocar nos outros fios.",
  },
  radio_fim_cartoes: {
    end: true,
    text: "A mensageira distribui cartões explicando que o minuto silencioso é uma escolha da rádio. Os cartões convidam os moradores a visitar a praça se quiserem participar. Ao amanhecer, as lanternas voltam para suas caixas.",
  },
  radio_fim_sinal: {
    end: true,
    text: "Os vizinhos escolhem duas luzes curtas para avisar que a rádio está em pausa. A operadora desenha o sinal num cartaz e promete testar se todos conseguem vê-lo. A primeira transmissão recomeça somente depois da reunião.",
  },
  radio_fim_cobre: {
    end: true,
    text: "A relojoeira recoloca a peça de cobre no gravador. O relógio volta a andar e a pausa retorna ao horário escolhido. Quanxi devolve a fita ao estojo sem apertar o botão de reprodução.",
  },
  radio_fim_peca: {
    end: true,
    text: "Vocês constroem uma peça que deixa a operadora ajustar a duração da pausa. O primeiro teste dura um minuto; o segundo, apenas uma respiração. A peça antiga fica na oficina, com uma etiqueta contando sua história.",
  },
  radio_fim_contato: {
    end: true,
    text: "A estação envia avisos usando os números de protocolo. Cada autor escolhe buscar sua carta, deixá-la guardada ou pedir sua destruição. A relojoeira fecha a gaveta e não abre nenhum envelope.",
  },
  radio_fim_envelopes: {
    end: true,
    text: "Os envelopes recebem uma caixa resistente à água e um livro de retirada sem cópias do conteúdo. A estação anuncia como recuperá-los. Quanxi deixa a caixa na prateleira mais alta, longe da janela aberta.",
  },
  radio_fim_mapa: {
    end: true,
    text: "As anotações mostram que o relógio enviava um sinal de teste à rádio toda madrugada. A bibliotecária ajusta o horário e o silêncio deixa de interromper outros programas. O mapa recebe uma legenda para a próxima equipe.",
  },
  radio_fim_tom: {
    end: true,
    text: "Um tom breve percorre a frequência sem carregar nenhuma voz. A equipe identifica o fio cruzado e separa o relógio da transmissão. Quando a chuva volta, a cidade ouve apenas o som das gotas na janela.",
  },
  radio_fim_fones: {
    end: true,
    text: "A sala abre com fones, cadeiras e uma porta que pode ser fechada. Cada autor escuta apenas a própria gravação e escolhe se deseja compartilhá-la. A bibliotecária guarda os equipamentos quando a última pessoa sai.",
  },
  radio_fim_sala: {
    end: true,
    text: "A sala permanece quieta até que alguém queira usá-la. A bibliotecária coloca um aviso com os horários e deixa papel para pedidos. Quanxi apaga a luz; do lado de fora, a primeira gota da manhã cai no corrimão.",
  },
});
