"use strict";
// Cliente mínimo da API do Gemini (endpoint generateContent).
// Requer GEMINI_API_KEY no .env. O modelo é configurável com GEMINI_MODEL.
const BASE = "https://generativelanguage.googleapis.com/v1beta/models/";

function enabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}

async function ask({
  system,
  prompt,
  json = false,
  maxTokens = 2048,
  timeoutMs = 25000,
}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY ausente");
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const generationConfig = { maxOutputTokens: maxTokens, temperature: 0.8 };
  if (json) generationConfig.responseMimeType = "application/json";
  const response = await fetch(
    `${BASE}${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) {
    const error = new Error("Gemini HTTP " + response.status);
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  const text = (data.candidates?.[0]?.content?.parts || [])
    .map((part) => part.text || "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini sem resposta");
  return text;
}

module.exports = { ask, enabled };
