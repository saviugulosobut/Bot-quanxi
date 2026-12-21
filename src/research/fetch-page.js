"use strict";
// Leitura segura de páginas públicas. Bloqueia endereços não públicos (SSRF)
// com o endereço já validado fixado na conexão, só HTTPS, redirecionamentos
// revalidados, tamanho e tempo limitados. O texto devolvido é dado não confiável.
const dns = require("node:dns").promises;
const https = require("node:https");
const { publicAddress, publicUrl } = require("../systems/public-network");

class ResearchError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ResearchError";
    this.code = code;
  }
}

const TEXT_TYPES = ["text/html", "text/plain", "application/xhtml+xml"];
const MAX_TEXT = 6000;

function checkUrl(value) {
  let url;
  try {
    url = publicUrl(value);
  } catch {
    throw new ResearchError("BAD_URL", "Esse endereço não é uma página pública válida.");
  }
  if (url.protocol !== "https:")
    throw new ResearchError("BAD_URL", "Só abro páginas HTTPS.");
  return url;
}

const withTimeout = (promise, ms) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
};

async function once(url, { lookup, transport, maxBytes, timeoutMs }) {
  let entries;
  try {
    entries = await withTimeout(lookup(url.hostname, { all: true }), timeoutMs);
  } catch {
    throw new ResearchError("DNS_FAILED", "Não consegui resolver o endereço da página.");
  }
  if (!entries?.length || entries.some((e) => !publicAddress(e.address)))
    throw new ResearchError("BLOCKED_ADDRESS", "Esse endereço não é público e não pode ser aberto.");
  const { address, family } = entries[0];
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    let req;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    timer = setTimeout(() => {
      req?.destroy();
      done(reject, new ResearchError("TIMEOUT", "A página demorou demais para responder."));
    }, timeoutMs);
    req = transport.request(
      url,
      {
        method: "GET",
        agent: false,
        family,
        autoSelectFamily: false,
        lookup(_host, _options, cb) {
          cb(null, address, family);
        },
        headers: {
          accept: "text/html,text/plain;q=0.9",
          "accept-encoding": "identity",
          "user-agent": "QuanxiBot/2 (leitura de pagina publica)",
        },
      },
      (res) => {
        const status = res.statusCode;
        const headers = res.headers || {};
        if ([301, 302, 303, 307, 308].includes(status)) {
          res.destroy();
          return done(resolve, { status, headers, body: Buffer.alloc(0) });
        }
        const type = String(headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        if (status === 200 && !TEXT_TYPES.includes(type)) {
          res.destroy();
          return done(reject, new ResearchError("UNSUPPORTED_TYPE", "Só consigo ler páginas de texto ou HTML."));
        }
        const chunks = [];
        let size = 0;
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            return done(reject, new ResearchError("TOO_BIG", "A página é grande demais para ler."));
          }
          chunks.push(chunk);
        });
        res.on("end", () => done(resolve, { status, headers, type, body: Buffer.concat(chunks) }));
        res.on("error", () => done(reject, new ResearchError("FETCH_FAILED", "Falha ao ler a página.")));
      },
    );
    req.on("error", () => done(reject, new ResearchError("FETCH_FAILED", "Não consegui abrir a página.")));
    req.setTimeout?.(timeoutMs, () => req.destroy());
    req.end();
  });
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(text) {
  return text.replace(/&(#\d{1,6}|[a-z]{2,6});/gi, (whole, name) => {
    if (name[0] === "#") {
      const code = Number(name.slice(1));
      return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

function extract(html, plain) {
  const title = plain ? "" : decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").trim());
  let text = html;
  if (!plain)
    text = html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/?(?:br|p|div|li|h[1-6]|tr|section|article)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ");
  const lines = decode(text)
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 2);
  return { title: title.replace(/\s+/g, " ").slice(0, 150), text: lines.join("\n").slice(0, MAX_TEXT) };
}

async function fetchPage(input, options = {}) {
  const {
    lookup = dns.lookup,
    transport = https,
    maxBytes = 512 * 1024,
    timeoutMs = 8000,
    maxRedirects = 2,
  } = options;
  let current = input;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = checkUrl(current);
    const res = await once(url, { lookup, transport, maxBytes, timeoutMs });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.location;
      if (!location) throw new ResearchError("FETCH_FAILED", "Redirecionamento inválido.");
      try {
        current = new URL(location, url).href;
      } catch {
        throw new ResearchError("FETCH_FAILED", "Redirecionamento inválido.");
      }
      continue;
    }
    if (res.status !== 200)
      throw new ResearchError("HTTP_ERROR", `A página respondeu com erro ${res.status}.`);
    const { title, text } = extract(res.body.toString("utf8"), res.type === "text/plain");
    if (!text) throw new ResearchError("EMPTY", "Não encontrei texto legível nessa página.");
    return { url: url.href, site: url.hostname, title, text };
  }
  throw new ResearchError("TOO_MANY_REDIRECTS", "A página redirecionou vezes demais.");
}

module.exports = { ResearchError, fetchPage, extract, checkUrl };
