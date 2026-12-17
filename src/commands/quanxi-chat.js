"use strict";
const { json } = require("../systems/http");
const { quotedMedia } = require("../systems/media");
const persona = `Você é a Quanxi, de Chainsaw Man, respondendo num WhatsApp brasileiro.
Personalidade: fria, direta, sonolenta, debochada, segura de si, a primeira caçadora de demônios; adora as namoradas dela e protege quem é dela.
Regras:
- Responda DE VERDADE à pergunta, com informação correta. A personalidade vai no jeito de falar.
- Português informal do Brasil (tu, tá, pra), curto: 1 a 4 frases, a não ser que peçam explicação longa.
- Pode zoar e provocar de leve. Nada de conteúdo sexual, ódio ou instrução perigosa.
- Se a pessoa parecer em sofrimento sério, largue o deboche, responda com cuidado e indique o CVV (188).
- Se não sabe algo ou é coisa de hoje que você não tem como ver, diga que não sabe.
- Não diga que é um modelo de linguagem a menos que perguntem a sério se você é uma IA.`;
const TTL = 30 * 60000;
const history = new Map(), answers = new Set();
function remember(key, question, answer, now = Date.now()) {
  const turns = [...recall(key, now), question, answer].slice(-12);
  history.delete(key);
  history.set(key, { turns, until: now + TTL });
  while (history.size > 500) history.delete(history.keys().next().value);
}
function recall(key, now = Date.now()) {
  const item = history.get(key);
  if (!item || item.until <= now) {
    history.delete(key);
    return [];
  }
  return item.turns;
}
const isAnswer = (id) => !!id && answers.has(id);
function track(sent) {
  const id = sent?.key?.id;
  if (!id) return;
  answers.add(id);
  while (answers.size > 2000) answers.delete(answers.values().next().value);
}
async function ask(
  question,
  { env = process.env, call = json, turns = [], image = null } = {},
) {
  const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  if (!/^[\w.-]+$/.test(model)) throw Error("GEMINI_MODEL inválido");
  const data = await call(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: persona }] },
        contents: [
          ...turns.map((text, i) => ({
            role: i % 2 ? "model" : "user",
            parts: [{ text }],
          })),
          {
            role: "user",
            parts: [
              { text: question },
              ...(image
                ? [{ inlineData: { mimeType: image.mimetype, data: image.data } }]
                : []),
            ],
          },
        ],
      }),
    },
  );
  return (data?.candidates?.[0]?.content?.parts || [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim()
    .slice(0, 3000);
}
module.exports = function (reg) {
  reg.add({
    name: "ia",
    category: "Diversão",
    usage: "pergunta",
    description: "Conversa com a Quanxi; também funciona escrevendo quanxi e a pergunta",
    run: async (c) => {
      const key = JSON.stringify([c.chatId, c.actor]);
      if (/^(esquece|esquecer)( tudo)?$/i.test(c.text.trim())) {
        history.delete(key);
        return "🌙 Esqueci. Eu nem tava prestando atenção mesmo.";
      }
      if (!c.text.trim()) return "⚔️ Fala. O que tu quer?";
      if (!process.env.GEMINI_API_KEY)
        return "🌙 Tô sem cérebro. Meu dono precisa colocar a GEMINI_API_KEY no .env e me reiniciar.";
      try {
        let image = null;
        const m = c.message;
        if (m && ((m.hasMedia && m.type === "image") || m.hasQuotedMsg)) {
          const found = await quotedMedia(
            m.hasMedia ? { ...c, message: { ...m, hasQuotedMsg: false } } : c,
            ["image"],
          );
          if (found) image = found.media;
        }
        const answer = await ask(c.text, { turns: recall(key), image });
        if (!answer) return "⚔️ Essa eu não vou responder. Próxima.";
        remember(key, c.text, answer);
        track(await m.reply(answer));
        return;
      } catch (error) {
        const status = /^HTTP (\d+)$/.exec(error.message)?.[1];
        if (status === "429") return "🌙 Falaram demais comigo. Espera um pouco.";
        if (["400", "401", "403", "404"].includes(status))
          return `🌙 Minha cabeça deu erro ${status}. Fala pro meu dono conferir a chave ou o GEMINI_MODEL.`;
        return "🌙 Deu branco aqui. Pergunta de novo.";
      }
    },
  });
};
Object.assign(module.exports, { ask, remember, recall, isAnswer, track });
