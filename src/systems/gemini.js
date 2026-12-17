"use strict";
// Cliente da API do Gemini (endpoint generateContent).
// Variáveis do .env: GEMINI_API_KEY (obrigatória), GEMINI_MODEL,
// GEMINI_FALLBACK_MODEL (opcional) e GEMINI_SEARCH=on (busca na web).
const BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
const DEFAULT_MODEL = "gemini-3.8-flash";
const BLOCKED_REASONS = new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "RECITATION",
]);

class GeminiError extends Error {
  constructor(message, status = 0, code = "") {
    super(message);
    this.name = "GeminiError";
    this.status = status;
    this.code = code;
  }
}

function enabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function toContents(history, prompt) {
  return [
    ...history.map((turn) => ({
      role: turn.role === "model" ? "model" : "user",
      parts: [{ text: turn.text }],
    })),
    { role: "user", parts: [{ text: prompt }] },
  ];
}

function extract(data) {
  if (data.promptFeedback?.blockReason)
    throw new GeminiError("Pedido bloqueado", 0, "BLOCKED");
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .filter((part) => !part.thought)
    .map((part) => part.text || "")
    .join("")
    .trim();
  if (text) return text;
  throw new GeminiError(
    "Gemini sem resposta",
    0,
    BLOCKED_REASONS.has(candidate?.finishReason) ? "BLOCKED" : "EMPTY",
  );
}

async function post(model, body, key, timeoutMs, retries) {
  let last;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(
        `${BASE}${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!response.ok)
        throw new GeminiError("Gemini HTTP " + response.status, response.status);
      return await response.json();
    } catch (error) {
      last = error;
      const retryable =
        error.name !== "TimeoutError" && (!error.status || error.status >= 500);
      if (!retryable || attempt === retries) break;
      await sleep(600 * (attempt + 1));
    }
  }
  throw last;
}

// history: [{ role: "user" | "model", text }]; schema: responseSchema (modo json).
async function ask({
  system,
  prompt,
  history = [],
  json = false,
  schema,
  search = false,
  maxTokens = 2048,
  timeoutMs = 20000,
  retries = 1,
}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY ausente", 0, "NO_KEY");
  const primary = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const fallback = process.env.GEMINI_FALLBACK_MODEL;
  const models = fallback && fallback !== primary ? [primary, fallback] : [primary];

  const build = (withSchema) => {
    const generationConfig = { maxOutputTokens: maxTokens, temperature: 0.8 };
    if (json) {
      generationConfig.responseMimeType = "application/json";
      if (schema && withSchema) generationConfig.responseSchema = schema;
    }
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: toContents(history, prompt),
      generationConfig,
    };
    if (search && !json) body.tools = [{ google_search: {} }];
    return body;
  };
  const attempt = async (model, withSchema) =>
    extract(await post(model, build(withSchema), key, timeoutMs, retries));

  for (const [index, model] of models.entries()) {
    try {
      try {
        return await attempt(model, true);
      } catch (error) {
        // Alguns modelos recusam o schema: tenta de novo sem ele.
        if (error.status === 400 && json && schema)
          return await attempt(model, false);
        throw error;
      }
    } catch (error) {
      const canFallback =
        error.status === 404 ||
        error.status === 429 ||
        error.status >= 500 ||
        (!error.status && !error.code);
      if (index === models.length - 1 || !canFallback) throw error;
    }
  }
  throw new GeminiError("Gemini indisponível");
}

module.exports = { ask, enabled, GeminiError };
