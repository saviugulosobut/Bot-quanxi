"use strict";
const { RuleError } = require("../core/rule-error");
const { dayOf } = require("./missions");

// Keep this rotation and its order stable: a date must continue to identify
// the same challenge after a restart or deployment.
const SCENARIOS = Object.freeze([
  {
    title: "Lanternas pares",
    text: "Na oficina, as lanternas foram numeradas 2, 4, 6. Qual número vem em seguida?",
    options: ["7", "8", "10"],
    answer: 2,
    explanation: "A sequência aumenta de dois em dois: 2, 4, 6, 8.",
  },
  {
    title: "Envelopes do cais",
    text: "Há três mensageiras e cada uma deve levar exatamente um envelope. Quantos envelopes são necessários?",
    options: ["3", "2", "6"],
    answer: 1,
    explanation:
      "Uma entrega para cada uma das três mensageiras exige três envelopes.",
  },
  {
    title: "Trem da névoa",
    text: "Um trem sai às 09:20 UTC e viaja por 15 minutos. A que horas chega?",
    options: ["09:25", "09:30", "09:35"],
    answer: 3,
    explanation: "Vinte minutos mais quinze resulta em 09:35 UTC.",
  },
  {
    title: "Código da torre",
    text: "O sinal combinado é uma luz curta seguida de duas longas. Qual sequência corresponde ao acordo?",
    options: [
      "longa, curta, longa",
      "curta, longa, longa",
      "curta, curta, longa",
    ],
    answer: 2,
    explanation: "Uma curta vem primeiro; as duas luzes seguintes são longas.",
  },
  {
    title: "Chaves da zeladora",
    text: "A zeladora tinha sete chaves e entregou duas. Quantas chaves ficaram com ela?",
    options: ["5", "9", "4"],
    answer: 1,
    explanation: "Sete menos duas deixa cinco chaves.",
  },
  {
    title: "Páginas do arquivo",
    text: "Um trecho vai da página 12 até a página 15, incluindo as duas pontas. Quantas páginas há nele?",
    options: ["3", "5", "4"],
    answer: 3,
    explanation: "As páginas são 12, 13, 14 e 15: quatro ao todo.",
  },
  {
    title: "Bússola da ponte",
    text: "A bússola aponta para o norte. Se você gira um quarto de volta à direita, para onde aponta?",
    options: ["Oeste", "Leste", "Sul"],
    answer: 2,
    explanation:
      "Um quarto de volta à direita a partir do norte aponta para leste.",
  },
  {
    title: "Caixas do cais",
    text: "A caixa correta é A, B ou C. O bilhete diz que não é A e não é C. Qual caixa resta?",
    options: ["B", "A", "C"],
    answer: 1,
    explanation: "Ao excluir A e C, resta a caixa B.",
  },
  {
    title: "Batidas do sino",
    text: "O sino toca em grupos de 2, 3, 5 e 8 batidas; cada número é a soma dos dois anteriores. Qual é o próximo?",
    options: ["10", "11", "13"],
    answer: 3,
    explanation: "Os dois números anteriores são 5 e 8; sua soma é 13.",
  },
  {
    title: "Luzes no telhado",
    text: "Cinco lanternas estavam acesas. Duas foram apagadas e nenhuma foi acesa de novo. Quantas permanecem acesas?",
    options: ["2", "3", "7"],
    answer: 2,
    explanation:
      "Das cinco lanternas acesas, três permanecem depois que duas são apagadas.",
  },
  {
    title: "Cartões coloridos",
    text: "Há um cartão vermelho e quatro azuis. Quantos cartões há no total?",
    options: ["5", "4", "3"],
    answer: 1,
    explanation: "Um cartão vermelho mais quatro azuis soma cinco cartões.",
  },
  {
    title: "Bandeiras na ponte",
    text: "Cada corda sustenta duas bandeiras. Se quatro cordas têm sua capacidade completa, quantas bandeiras há?",
    options: ["6", "4", "8"],
    answer: 3,
    explanation:
      "Quatro cordas com duas bandeiras cada sustentam oito bandeiras.",
  },
  {
    title: "Relógio da meia-noite",
    text: "Um relógio marca 23:55 UTC. Qual será o horário dez minutos depois?",
    options: [
      "00:05 do dia seguinte",
      "23:65 do mesmo dia",
      "00:15 do dia seguinte",
    ],
    answer: 1,
    explanation:
      "Cinco minutos levam à meia-noite; os outros cinco chegam a 00:05 do dia seguinte.",
  },
  {
    title: "Mapa de letras",
    text: "O padrão da fechadura repete A, B, C: A, B, C, A. Qual letra vem depois?",
    options: ["C", "B", "A"],
    answer: 2,
    explanation: "Depois de A no ciclo A, B, C, vem B.",
  },
]);
const DAY = 86400000;
const REWARD = 25;
const markers = Object.freeze([
  "quanxi_contract_1_no",
  "quanxi_contract_1_yes",
  "quanxi_contract_2_no",
  "quanxi_contract_2_yes",
  "quanxi_contract_3_no",
  "quanxi_contract_3_yes",
]);

function today(store, user, now = Date.now()) {
  const date = dayOf(now);
  const index =
    ((Math.floor(now / DAY) % SCENARIOS.length) + SCENARIOS.length) %
    SCENARIOS.length;
  const row = store.get(
    `SELECT mission FROM mission_claims WHERE user_id=? AND period=? AND mission IN (${markers.map(() => "?").join(",")}) LIMIT 1`,
    user,
    date,
    ...markers,
  );
  const match = row && /^quanxi_contract_([123])_(yes|no)$/.exec(row.mission);
  return {
    date,
    index,
    scenario: SCENARIOS[index],
    selected: match ? Number(match[1]) : null,
    won: match ? match[2] === "yes" : null,
  };
}
function answer(store, user, date, value, now = Date.now()) {
  if (!/^[123]$/.test(String(value || "")))
    throw new RuleError("escolha 1, 2 ou 3");
  const current = today(store, user, now);
  if (date !== current.date)
    throw new RuleError("a data não corresponde ao contrato atual em UTC");
  return store.tx(() => {
    const view = today(store, user, now);
    if (view.selected !== null)
      throw new RuleError(
        "você já respondeu ao contrato de hoje; consulte contrato",
      );
    const selected = Number(value),
      won = selected === view.scenario.answer;
    store.run(
      "INSERT INTO mission_claims VALUES(?,?,?,?)",
      user,
      view.date,
      `quanxi_contract_${selected}_${won ? "yes" : "no"}`,
      now,
    );
    if (won) {
      store.user(user);
      store.run("UPDATE users SET wallet=wallet+? WHERE id=?", REWARD, user);
    }
    return {
      date: view.date,
      index: view.index,
      selected,
      won,
      reward: won ? REWARD : 0,
      explanation: view.scenario.explanation,
    };
  });
}
module.exports = { SCENARIOS, REWARD, today, answer };
