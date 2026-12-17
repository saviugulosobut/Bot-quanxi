"use strict";
// Cliente mínimo da API Gemini (REST). Usa apenas fetch nativo, tem prazo,
// limite de concorrência e nunca inclui chave ou corpo de resposta em erros.
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/";
const DEFAULT_MODEL = "gemini-2.5-flash";
const MAX_ACTIVE = 2;
const MAX_WAITING = 6;
const MAX_BODY = 1_000_000;

class GeminiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "GeminiError";
    this.code = code;
  }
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
  const configured = env.GEMINI_MODEL || "";
  const model = /^[A-Za-z0-9._-]{3,64}$/.test(configured)
    ? configured
    : DEFAULT_MODEL;
  const config = { ...generationConfig };
  // Desliga o "pensamento" só onde o modelo permite (2.5 Flash), para respostas rápidas.
  if (config.thinkingBudget !== undefined) {
    if (/2\.5-flash/.test(model))
      config.thinkingConfig = { thinkingBudget: config.thinkingBudget };
    delete config.thinkingBudget;
  }
  await acquire();
  try {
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
      throw new GeminiError("HTTP", `Gemini respondeu ${response.status}`);
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new GeminiError("BAD_RESPONSE", "corpo inválido");
    }
    const text = (data.candidates?.[0]?.content?.parts || [])
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("");
    if (!text) throw new GeminiError("BLOCKED", "resposta bloqueada ou vazia");
    return text;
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

// turns: [{ role: "user" | "model", text }]
async function generateText({
  system,
  turns,
  temperature = 0.9,
  maxOutputTokens = 512,
  thinkingBudget = 0,
  timeoutMs = 20000,
  ...rest
}) {
  return request({
    system,
    contents: turns.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    generationConfig: { temperature, maxOutputTokens, thinkingBudget },
    timeoutMs,
    ...rest,
  });
}

module.exports = { GeminiError, available, generateJson, generateText };
