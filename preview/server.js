"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { buildRegistry, menuInfo } = require("../src/core/build-registry");
const { categoryLabel, categoryIcon } = require("../src/core/language");
const registry = buildRegistry();
const assets = path.join(__dirname, "../assets/quanxi");
const allowed = new Set([
  "perfil",
  "rpg",
  "medidores",
  "menu",
  "dono",
  "jogos",
  "figurinhas",
  "welcome",
  "goodbye",
]);
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
const server = http.createServer(async (req, res) => {
  const headers = {
    "content-security-policy":
      "default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'self'",
    "x-content-type-options": "nosniff",
  };
  const respond = (status, type, body) => {
    res.writeHead(status, { ...headers, "content-type": type });
    res.end(body);
  };
  if (req.method !== "GET")
    return respond(405, "text/plain", "Método não permitido");
  let url;
  try {
    url = new URL(req.url, "http://127.0.0.1");
  } catch {
    return respond(400, "text/plain; charset=utf-8", "URL inválida");
  }
  if (url.pathname === "/styles.css")
    return respond(
      200,
      "text/css",
      fs.readFileSync(path.join(__dirname, "styles.css")),
    );
  const image = /^\/art\/(\w+)\.png$/.exec(url.pathname)?.[1];
  if (allowed.has(image))
    return respond(
      200,
      "image/png",
      fs.readFileSync(path.join(assets, image + ".png")),
    );
  if (url.pathname !== "/") return respond(404, "text/plain", "Não encontrado");
  const requested = url.searchParams.get("menu") || "menu";
  const selected =
    requested === "menu" || Object.hasOwn(menuInfo, requested)
      ? requested
      : "menu";
  const language = url.searchParams.get("lang") === "en" ? "en" : "pt";
  const entry = Object.hasOwn(menuInfo, selected) ? menuInfo[selected] : null;
  const command = registry.get(entry ? selected : "menu");
  let preview;
  try {
    preview = await command.run({ prefix: "!", language });
  } catch {
    return respond(500, "text/plain", "Falha ao gerar o menu");
  }
  const nav = Object.entries(menuInfo)
    .map(
      ([key, [label]]) =>
        `<a href="/?menu=${key}&amp;lang=${language}"${selected === key ? ' aria-current="page"' : ""}>${categoryIcon(label)} ${escape(categoryLabel(label, language))}</a>`,
    )
    .join("");
  const selectedLabel = entry
    ? categoryLabel(entry[0], language)
    : language === "en"
      ? "Main menu"
      : "Menu principal";
  const categories = language === "en" ? "Categories" : "Categorias";
  return respond(
    200,
    "text/html; charset=utf-8",
    `<!doctype html><html lang="${language === "en" ? "en" : "pt-BR"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QUANXI BOT — Menus</title><link rel="stylesheet" href="/styles.css"><body><header><a href="/">⚔ QUANXI BOT</a><p>${language === "en" ? "WhatsApp menu preview" : "Prévia dos menus do WhatsApp"}</p><div class="language-switch" role="group" aria-label="${language === "en" ? "Interface language" : "Idioma da interface"}"><a href="/?menu=${selected}&amp;lang=pt" lang="pt-BR"${language === "pt" ? ' aria-current="true"' : ""}>Português</a><a href="/?menu=${selected}&amp;lang=en" lang="en"${language === "en" ? ' aria-current="true"' : ""}>English</a></div></header><main><nav class="desktop-categories" aria-label="${categories}">${nav}</nav><details class="mobile-categories"><summary>${categories}: ${escape(selectedLabel)}</summary><nav aria-label="${categories}">${nav}</nav></details><section><h1>${escape(selectedLabel)}</h1><article><img src="/art/${entry?.[1] || "menu"}.png" width="640" height="640" alt="${language === "en" ? "Original illustration inspired by Quanxi" : "Ilustração original inspirada em Quanxi"}"><pre>${escape(preview)}</pre></article><p>${language === "en" ? "This preview uses the bot catalog. No WhatsApp account is used. Some descriptions and replies remain in Portuguese." : "Esta prévia lê o mesmo catálogo do bot. Nenhuma conta do WhatsApp é usada."}</p></section></main></body></html>`,
  );
});
server.listen(Number(process.env.PREVIEW_PORT || 4173), "0.0.0.0");
