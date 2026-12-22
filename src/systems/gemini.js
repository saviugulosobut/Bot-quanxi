"use strict";
// Cliente mínimo da API Gemini (REST). Usa apenas fetch nativo, tem prazo,
// limite de concorrência e nunca inclui chave ou corpo de resposta em erros.
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/";
// O gemini-2.5-flash foi descontinuado pelo Google (a documentação o marca como
// desligado a partir de 16/10/2026). Por isso o padrão agora é a família 3.x e,
// se um modelo responder 404, o cliente tenta o próximo da lista.
const DEFAULT_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
];
let preferred = null; // último modelo que respondeu com sucesso
const MAX_ACTIVE = 2;
const MAX_WAITING = 6;
const MAX_BODY = 1_000_000;

class GeminiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = "GeminiError";
    this.code = code;
    if (status !== undefined) this.status = status;
  }
}

function modelList(env) {
  const configured = env.GEMINI_MODEL || "";
  const valid = /^[A-Za-z0-9._-]{3,64}$/.test(configured);
  const list = valid
    ? [configured, ...DEFAULT_MODELS.filter((m) => m !== configured)]
    : [...DEFAULT_MODELS];
  if (!valid && preferred && list.includes(preferred))
    return [preferred, ...list.filter((m) => m !== preferred)];
  return list;
}

// O Gemini 3 troca thinkingBudget por thinkingLevel; o 2.5 ainda usa o orçamento.
function thinkingFor(model, budget) {
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: budget };
  if (/^gemini-3(?:\.[156])?-flash/.test(model))
    return { thinkingLevel: "minimal" };
  if (/^gemini-3\.[78]-/.test(model)) return { thinkingLevel: "low" };
  return null;
}

const slots = { active: 0, waiting: [] };
function acquire() {
  if (slots.active < MAX_ACTIVE) {
    slots.active++;
    return Promise.resolve();
  }
  if (slots.waiting.length >= MAX_WAITING)
    return Promise.reject(new GeminiError("BUSY", "fila do juiz cheia"));
  return new Promise((resolve) => slots.waiting.push(resolve));
}
function release() {
  const next = slots.waiting.shift();
  if (next) next();
  else slots.active--;
}

function available(env = process.env) {
  return typeof env.GEMINI_API_KEY === "string" && env.GEMINI_API_KEY.length > 0;
}

function parseJsonText(text) {
  const body = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(body);
  } catch {
    throw new GeminiError("BAD_RESPONSE", "resposta não é JSON");
  }
}

// Chamada comum: devolve o texto da primeira candidata.
async function request({
  system,
  contents,
  generationConfig,
  timeoutMs = 25000,
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  if (!available(env)) throw new GeminiError("NO_KEY", "GEMINI_API_KEY ausente");
  const { thinkingBudget, ...base } = { ...generationConfig };

  async function call(model, config) {
    const response = await fetchImpl(`${ENDPOINT}${model}:generateContent`, {
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: config,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await response.text();
    if (raw.length > MAX_BODY)
      throw new GeminiError("BAD_RESPONSE", "resposta grande demais");
    if (!response.ok)
      throw new GeminiError(
        "HTTP",
        `Gemini respondeu ${response.status}`,
        response.status,
      );
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new GeminiError("BAD_RESPONSE", "corpo inválido");
    }
    const text = (data.candidates?.[0]?.content?.parts || [])
      .filter((part) => part && part.thought !== true)
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("");
    if (!text) throw new GeminiError("BLOCKED", "resposta bloqueada ou vazia");
    return text;
  }

  await acquire();
  try {
    let last;
    for (const model of modelList(env)) {
      const thinking =
        thinkingBudget !== undefined ? thinkingFor(model, thinkingBudget) : null;
      const full = thinking ? { ...base, thinkingConfig: thinking } : base;
      try {
        let text;
        try {
          text = await call(model, full);
        } catch (error) {
          // Parâmetros recusados por modelos novos (400): tenta de novo sem
          // temperatura e sem configuração de raciocínio.
          if (error?.status !== 400) throw error;
          const { temperature, thinkingConfig, ...lean } = full;
          void temperature;
          void thinkingConfig;
          text = await call(model, lean);
        }
        preferred = model;
        return text;
      } catch (error) {
        last = error;
        // Modelo desligado ou inexistente: passa para o próximo candidato.
        if (error instanceof GeminiError && error.status === 404) continue;
        throw error;
      }
    }
    throw last;
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    if (error?.name === "TimeoutError" || error?.name === "AbortError")
      throw new GeminiError("TIMEOUT", "tempo esgotado");
    throw new GeminiError("NETWORK", "falha de rede");
  } finally {
    release();
  }
}

async function generateJson({
  system,
  input,
  schema,
  temperature = 0.5,
  maxOutputTokens = 2048,
  ...rest
}) {
  const text = await request({
    system,
    contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType: "application/json",
      responseSchema: schema,
    },
    ...rest,
  });
  return parseJsonText(text);
}

// Regras que valem sobre qualquer instrução de estilo anterior.
const STYLE = `Regras que prevalecem sobre as anteriores: não use nenhum emoji.
Leia gírias, abreviações e erros de digitação pelo sentido, considerando as mensagens anteriores.
Responda exatamente ao que foi pedido, direto e curto.`;
const EMOJI =
  /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]/gu;

// turns: [{ role: "user" | "model", text }]
async function generateText({
  system,
  turns,
  temperature = 0.5,
  maxOutputTokens = 512,
  thinkingBudget = 0,
  timeoutMs = 20000,
  ...rest
}) {
  const text = await request({
    system: `${system}\n${STYLE}`,
    contents: turns.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    generationConfig: { temperature, maxOutputTokens, thinkingBudget },
    timeoutMs,
    ...rest,
  });
  return text.replace(EMOJI, "").replace(/ +(?=[.,!?\n]|$)/g, "").trim();
}

module.exports = { GeminiError, available, generateJson, generateText };
