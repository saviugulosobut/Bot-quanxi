"use strict";
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const sessions = require("./game-sessions");
const WORDS = [
  "espada",
  "caçador",
  "lâmina",
  "demônio",
  "sombra",
  "silêncio",
  "coragem",
  "aventura",
];
const QUIZ = [
  ["Quanto é 7 vezes 8?", "56"],
  ["Qual planeta é conhecido como planeta vermelho?", "marte"],
  ["Quantos lados tem um hexágono?", "6"],
  ["Qual é o maior oceano da Terra?", "pacífico"],
  ["Qual é a fórmula química da água?", "h2o"],
  ["Qual estrela está no centro do Sistema Solar?", "sol"],
  ["Quantos meses há em um ano?", "12"],
  ["Qual é a capital de Portugal?", "lisboa"],
  ["Quanto é 9 vezes 9?", "81"],
  ["Quantos lados tem um triângulo?", "3"],
  ["Qual é o maior planeta do Sistema Solar?", "júpiter"],
  ["Quantos dias há em uma semana?", "7"],
  ["Complete: 60 minutos formam uma ____.", "hora"],
  ["Qual instrumento mede temperatura?", "termômetro"],
];
const WORD_RIDDLES = [
  ["Sou uma arma de metal com fio.", "espada"],
  ["Apareço onde a luz é bloqueada.", "sombra"],
  ["Minha agulha aponta o norte magnético e ajuda na orientação.", "bússola"],
  ["Tenho teclas e sirvo para digitar no computador.", "teclado"],
  ["Meus ponteiros marcam horas e minutos.", "relógio"],
  ["Ilumino o caminho com uma lâmpada portátil.", "lanterna"],
  ["Sou carregada nas costas e guardo seus objetos.", "mochila"],
  ["Guardo páginas encadernadas que podem contar uma história.", "livro"],
  ["Sou o astro que ilumina a Terra durante o dia.", "sol"],
  ["Caio das nuvens em gotas e molho o chão.", "chuva"],
];
const DETECTIVE_CASES = [
  [
    "A porta só abre com a chave de Lia. Rui estava fora, e Lia emprestou a chave a Eva. Quem podia entrar sem estar com Lia?",
    "eva",
  ],
  [
    "O ladrão deixou pegadas molhadas. No depoimento, Bia disse que veio da piscina e Ivo disse que saiu da biblioteca. Quem é a suspeita mais provável?",
    "bia",
  ],
  [
    "No teatro fictício, apenas Nina tinha a chave azul que abriu o armário. Léo tinha uma chave vermelha. Quem podia abrir o armário com a chave azul?",
    "nina",
  ],
  [
    "A carta do cenário recebeu um carimbo de estrela. Entre os personagens, apenas Ravi tinha esse carimbo; Dora tinha o de lua. Quem carimbou a carta?",
    "ravi",
  ],
  [
    "A caixa de adereços saiu às oito. No relógio do palco, somente Cida estava de plantão nesse horário; Vítor chegou às nove. Quem estava de plantão?",
    "cida",
  ],
  [
    "Uma fita verde prende o mapa cenográfico. A jardineira Lia tinha fita amarela, e o cartógrafo Tom tinha a única fita verde. De quem era a fita?",
    "tom",
  ],
  [
    "Um personagem guardou a lanterna na gaveta número três. Ada usou a gaveta um, e Nuno foi o único que usou a três. Quem usou a gaveta da lanterna?",
    "nuno",
  ],
  [
    "Na oficina fictícia, a peça foi embrulhada em papel listrado. Fê usou papel liso; Hugo tinha o único papel listrado. Quem tinha o papel da peça?",
    "hugo",
  ],
];
const STOP_ROUNDS = [
  ["animal", "g", ["gato", "girafa", "ganso", "golfinho", "gorila"]],
  ["fruta", "m", ["maca", "manga", "mamao", "melancia", "melao", "morango"]],
  ["cor", "a", ["amarelo", "azul", "anil"]],
  ["animal", "c", ["cachorro", "cavalo", "coelho", "coruja", "capivara"]],
  ["fruta", "a", ["abacate", "abacaxi", "acerola", "ameixa", "amora"]],
  ["objeto", "l", ["lanterna", "lapis", "livro", "lupa"]],
  ["país", "p", ["portugal", "peru", "paraguai", "panama"]],
  ["profissão", "m", ["medico", "motorista", "musico", "mecanico"]],
];
const normalize = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
function start(
  store,
  chat,
  user,
  kind,
  random = crypto.randomInt,
  now = Date.now(),
) {
  return store.tx(() => {
    sessions.cleanup(store, now);
    if (sessions.read(store, chat, user, kind, now))
      throw new RuleError("já existe uma sessão deste jogo");
    sessions.clearResult(store, chat, user, kind);
    let state, prompt;
    if (kind === "forca") {
      const answer = WORDS[random(WORDS.length)];
      state = { answer, guesses: [], remaining: 6 };
      prompt = `Palavra: ${Array.from(answer)
        .map(() => "_")
        .join(" ")}. Você tem 6 erros.`;
    } else if (kind === "adivinhar") {
      state = { answer: String(random(1, 101)), remaining: 7 };
      prompt = "Adivinhe o número entre 1 e 100. Você tem 7 tentativas.";
    } else if (kind === "quiz") {
      const q = QUIZ[random(QUIZ.length)];
      state = { answer: q[1], remaining: 2 };
      prompt = q[0];
    } else if (kind === "palavra") {
      const q = WORD_RIDDLES[random(WORD_RIDDLES.length)];
      state = { answer: q[1], remaining: 3 };
      prompt = q[0];
    } else if (kind === "detetive") {
      const q = DETECTIVE_CASES[random(DETECTIVE_CASES.length)];
      state = { answer: q[1], remaining: 2 };
      prompt = q[0];
    } else if (kind === "stop") {
      const match = STOP_ROUNDS[random(STOP_ROUNDS.length)];
      state = { answer: match[2].join(", "), valid: match[2], remaining: 2 };
      prompt = `Categoria: ${match[0]}. Letra: ${match[1].toUpperCase()}. Esta rodada aceita uma lista limitada de palavras cadastradas.`;
    } else if (kind === "matematica") {
      const a = random(2, 20),
        b = random(2, 20);
      state = { answer: String(a + b), remaining: 2 };
      prompt = `Quanto é ${a} + ${b}?`;
    } else if (kind === "anagrama") {
      const answer = WORDS[random(WORDS.length)];
      const reversed = Array.from(answer).reverse().join("");
      state = { answer, remaining: 3 };
      prompt = `Reorganize as letras: ${reversed}`;
    } else throw new RuleError("jogo desconhecido");
    state.prompt = prompt;
    sessions.save(store, chat, user, kind, state, now);
    return prompt;
  });
}
function answer(store, chat, user, kind, guess, now = Date.now()) {
  if (typeof kind !== "string" || !kind)
    throw new RuleError("informe um jogo e um palpite");
  return store.tx(() => {
    const serialized = sessions.read(store, chat, user, kind, now);
    if (!serialized) throw new RuleError("não existe sessão deste jogo");
    const state = JSON.parse(serialized);
    if (!guess) throw new RuleError("informe um palpite");
    let won = false,
      hint = "";
    if (kind === "forca") {
      const letter = normalize(guess);
      if (!/^[a-z]$/.test(letter)) throw new RuleError("informe uma letra");
      if (state.guesses.includes(letter)) throw new RuleError("letra já usada");
      state.guesses.push(letter);
      const word = normalize(state.answer);
      if (!word.includes(letter)) state.remaining--;
      won = Array.from(word).every((c) => state.guesses.includes(c));
      hint = Array.from(state.answer)
        .map((c) => (state.guesses.includes(normalize(c)) ? c : "_"))
        .join(" ");
    } else {
      if (
        kind === "adivinhar" &&
        (!/^\d+$/.test(guess) || Number(guess) < 1 || Number(guess) > 100)
      )
        throw new RuleError("informe um número de 1 a 100");
      won =
        kind === "adivinhar"
          ? Number(guess) === Number(state.answer)
          : state.valid
            ? state.valid.includes(normalize(guess))
            : normalize(guess) === normalize(state.answer);
      if (!won) {
        state.remaining--;
        if (kind === "adivinhar") {
          hint = Number(guess) < Number(state.answer) ? "Maior." : "Menor.";
          state.lastHint = hint;
        }
      }
    }
    if (won || state.remaining <= 0) {
      sessions.remove(store, chat, user, kind);
      if (won)
        store.run(
          "INSERT INTO game_scores VALUES(?,?,1) ON CONFLICT(chat_id,user_id) DO UPDATE SET points=points+1",
          chat,
          user,
        );
      const result = won
        ? `🏆 Acertou! Resposta: ${state.answer}. +1 ponto.`
        : `💀 Fim de jogo. Resposta: ${state.answer}.`;
      sessions.saveResult(store, chat, user, kind, result, now);
      return result;
    }
    sessions.save(store, chat, user, kind, state, now);
    return `${hint}\nTentativas restantes: ${state.remaining}.`.trim();
  });
}
function status(store, chat, user, kind, now = Date.now()) {
  if (
    ![
      "forca",
      "adivinhar",
      "quiz",
      "palavra",
      "detetive",
      "stop",
      "matematica",
      "anagrama",
    ].includes(kind)
  )
    throw new RuleError("escolha um jogo individual com perguntas ou palpites");
  return store.tx(() => {
    const serialized = sessions.read(store, chat, user, kind, now);
    if (!serialized) throw new RuleError("não existe sessão deste jogo");
    const state = JSON.parse(serialized);
    let prompt = state.prompt;
    if (kind === "forca") {
      const guesses = Array.isArray(state.guesses) ? state.guesses : [];
      prompt = `Palavra: ${Array.from(state.answer)
        .map((c) => (guesses.includes(normalize(c)) ? c : "_"))
        .join(" ")}\nLetras usadas: ${guesses.join(", ") || "nenhuma"}.`;
    } else if (!prompt && kind === "adivinhar") {
      prompt = "Adivinhe o número entre 1 e 100.";
    } else if (!prompt && kind === "anagrama") {
      prompt = `Reorganize as letras: ${Array.from(state.answer).reverse().join("")}`;
    } else if (!prompt && ["quiz", "palavra", "detetive"].includes(kind)) {
      const entries =
        kind === "quiz"
          ? QUIZ
          : kind === "palavra"
            ? WORD_RIDDLES
            : DETECTIVE_CASES;
      prompt = entries.find(
        (entry) => normalize(entry[1]) === normalize(state.answer),
      )?.[0];
    } else if (!prompt && kind === "stop" && Array.isArray(state.valid)) {
      const round = STOP_ROUNDS.find(
        (entry) => entry[2].join(", ") === state.valid.join(", "),
      );
      if (round)
        prompt = `Categoria: ${round[0]}. Letra: ${round[1].toUpperCase()}. Esta rodada aceita uma lista limitada de palavras cadastradas.`;
    }
    sessions.save(store, chat, user, kind, state, now);
    return {
      prompt: prompt || null,
      remaining: state.remaining,
      lastHint: state.lastHint || "",
    };
  });
}
module.exports = { start, answer, status };
