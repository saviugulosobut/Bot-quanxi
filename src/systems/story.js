"use strict";
const { RuleError } = require("../core/rule-error");
const DURATION = 30 * 60000;
// Original fiction. The session holds only the reader's current branch.
const originalNodes = Object.freeze({
  inicio: {
    title: "O sino que esqueceu seu nome",
    text: "Às 02:13, o sino da cidade parou. Quanxi entrega a você um bilhete molhado: “Encontre o som antes da manhã. Sem quebrar o que ainda funciona.” A névoa cobre duas pistas.",
    choices: [
      ["Seguir os trilhos até a estação vazia", "estacao"],
      ["Perguntar no mercado das lanternas", "mercado"],
    ],
  },
  estacao: {
    title: "A plataforma sem anúncios",
    text: "Um trem sem passageiros espera com as portas abertas. A zeladora desenha notas musicais no chão e guarda a chave de uma sala de arquivos.",
    choices: [
      ["Examinar o arquivo da estação", "arquivo"],
      ["Conversar com a zeladora na plataforma", "plataforma"],
    ],
  },
  mercado: {
    title: "O mercado das lanternas",
    text: "As barracas estão fechadas, mas uma oficina continua iluminada. No telhado, uma mensageira observa a torre com um binóculo quebrado.",
    choices: [
      ["Entrar na oficina acesa", "oficina"],
      ["Subir até a mensageira", "cobertura"],
    ],
  },
  arquivo: {
    title: "Partituras esquecidas",
    text: "Entre papéis antigos há duas partituras: uma leva a marca do sino; a outra, o desenho de uma pequena porta. Atrás de você, Quanxi segura a lanterna em silêncio.",
    choices: [
      ["Tocar a partitura do sino", "fim_partitura"],
      ["Abrir a porta desenhada no papel", "fim_porta"],
    ],
  },
  plataforma: {
    title: "A guardiã do último trem",
    text: "A zeladora conta que guardou o som para proteger a cidade de um eco que fazia todos repetirem suas palavras. Ela oferece duas maneiras de devolvê-lo.",
    choices: [
      ["Esperar a cidade escolher uma nova melodia", "fim_escolha"],
      ["Levar o eco para bem longe nos trilhos", "fim_trilho"],
    ],
  },
  oficina: {
    title: "A relojoeira e o silêncio",
    text: "Uma relojoeira mostra um mecanismo delicado: o sino não foi roubado, mas parou para ouvir a cidade. Ele pode despertar com uma conversa ou com uma nova peça.",
    choices: [
      ["Convidar as pessoas a contar suas histórias", "fim_historia"],
      ["Construir uma peça junto da relojoeira", "fim_peca"],
    ],
  },
  cobertura: {
    title: "A mensageira no telhado",
    text: "Do alto, a mensageira vê luzes acendendo em cada rua. Ela encontrou o som preso numa garrafa e pergunta se deve abri-la na torre ou entregá-la à praça.",
    choices: [
      ["Abrir a garrafa no alto da torre", "fim_torre"],
      ["Deixar a praça decidir quando abri-la", "fim_praca"],
    ],
  },
  fim_partitura: {
    end: true,
    text: "As notas atravessam a estação e sobem pela torre. O sino responde com uma melodia imperfeita e nova. Quanxi guarda a partitura: “Melhor assim. Uma cópia não teria graça.”",
  },
  fim_porta: {
    end: true,
    text: "A porta desenhada abre para um corredor de ecos esquecidos. Você encontra o som enrolado num cachecol e o acompanha até a torre. Pela manhã, cada badalada soa um pouco diferente.",
  },
  fim_escolha: {
    end: true,
    text: "A praça escolhe uma melodia feita de assobios e risadas. A zeladora devolve o som ao sino, agora sem o eco antigo. Ninguém precisa repetir a fala de outra pessoa.",
  },
  fim_trilho: {
    end: true,
    text: "O último trem leva o eco para além da cidade. A zeladora devolve o som original ao sino; Quanxi observa os trilhos vazios e deixa um bilhete de agradecimento na estação.",
  },
  fim_historia: {
    end: true,
    text: "As janelas se abrem e histórias atravessam a madrugada. O sino acorda devagar, acompanhando cada voz. A relojoeira declara que esta foi a primeira manutenção feita com chá e conversa.",
  },
  fim_peca: {
    end: true,
    text: "Vocês ajustam uma pequena engrenagem de cobre. O sino volta a tocar sem encobrir as vozes da rua. A relojoeira grava suas iniciais na peça; Quanxi aprova com um aceno.",
  },
  fim_torre: {
    end: true,
    text: "A garrafa se abre no alto da torre e o som escapa como um bando de pássaros. A cidade escuta o sino ao amanhecer. A mensageira promete trocar o binóculo antes da próxima missão.",
  },
  fim_praca: {
    end: true,
    text: "A praça espera o amanhecer e abre a garrafa em conjunto. O sino toca uma vez, seguido por centenas de palmas. Quanxi recolhe a garrafa vazia para guardar a memória da noite.",
  },
});
const nodes = Object.freeze({
  ...originalNodes,
  ...require("./story-farol"),
  ...require("./story-mapa"),
  ...require("./story-radio"),
});
function bookTitle(nodeName) {
  if (nodeName.startsWith("radio_")) return "A rádio que esperava a chuva";
  if (nodeName.startsWith("mapa_")) return "O mapa das janelas apagadas";
  return nodeName.startsWith("farol_")
    ? "A carta que chegou amanhã"
    : "O sino que esqueceu seu nome";
}
function read(store, chat, user, now) {
  const row = store.get(
    "SELECT node,expires FROM story_sessions WHERE chat_id=? AND user_id=?",
    chat,
    user,
  );
  return row && row.expires > now ? row : null;
}
function recentEnding(store, chat, user, now = Date.now()) {
  const row = store.get(
    "SELECT node FROM story_endings WHERE chat_id=? AND user_id=? AND expires>?",
    chat,
    user,
    now,
  );
  if (!row) return null;
  const node = nodes[row.node];
  if (!node?.end) throw new RuleError("final indisponível");
  return { node, book: bookTitle(row.node) };
}
function clearEnding(store, chat, user) {
  return store.run(
    "DELETE FROM story_endings WHERE chat_id=? AND user_id=?",
    chat,
    user,
  ).changes;
}
function advance(store, chat, user, choice = "", now = Date.now()) {
  if (!["", "1", "2", "sair", "farol", "mapa", "radio"].includes(choice))
    throw new RuleError("escolha 1, 2, farol, mapa, radio ou sair");
  return store.tx(() => {
    store.run(
      "DELETE FROM story_sessions WHERE rowid IN (SELECT rowid FROM story_sessions WHERE expires<=? LIMIT 100)",
      now,
    );
    store.run(
      "DELETE FROM story_endings WHERE rowid IN (SELECT rowid FROM story_endings WHERE expires<=? ORDER BY expires LIMIT 100)",
      now,
    );
    const row = read(store, chat, user, now);
    if (choice === "sair") {
      store.run(
        "DELETE FROM story_sessions WHERE chat_id=? AND user_id=?",
        chat,
        user,
      );
      return { closed: true, existed: !!row };
    }
    if (row && ["farol", "mapa", "radio"].includes(choice))
      throw new RuleError(
        "já há uma história ativa; use historia sair antes de trocar",
      );
    if (!row && choice && !["farol", "mapa", "radio"].includes(choice))
      throw new RuleError("não há história ativa; comece com historia");
    if (!row) {
      const first =
        choice === "farol"
          ? "farol_inicio"
          : choice === "mapa"
            ? "mapa_inicio"
            : choice === "radio"
              ? "radio_inicio"
              : "inicio";
      clearEnding(store, chat, user);
      store.run(
        "INSERT INTO story_sessions VALUES(?,?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET node=excluded.node,expires=excluded.expires",
        chat,
        user,
        first,
        now + DURATION,
      );
      return { node: nodes[first], book: bookTitle(first), started: true };
    }
    const current = nodes[row.node];
    if (!current?.choices)
      throw new RuleError("história indisponível; use sair para recomeçar");
    if (!choice) return { node: current, book: bookTitle(row.node) };
    const nextName = current.choices[Number(choice) - 1][1],
      next = nodes[nextName];
    if (!next) throw new RuleError("próxima cena indisponível");
    if (next.end) {
      store.run(
        "INSERT INTO story_endings VALUES(?,?,?,?) ON CONFLICT(chat_id,user_id) DO UPDATE SET node=excluded.node,expires=excluded.expires",
        chat,
        user,
        nextName,
        now + DURATION,
      );
      store.run(
        "DELETE FROM story_sessions WHERE chat_id=? AND user_id=?",
        chat,
        user,
      );
      return { node: next, book: bookTitle(nextName), ended: true };
    }
    store.run(
      "UPDATE story_sessions SET node=?,expires=? WHERE chat_id=? AND user_id=?",
      nextName,
      now + DURATION,
      chat,
      user,
    );
    return { node: next, book: bookTitle(nextName) };
  });
}
module.exports = { nodes, advance, recentEnding, clearEnding, DURATION };
