"use strict";
const { json: boundedJson } = require("../systems/http");
const { link } = require("../core/external-format");
const clip = (value, limit) => {
  if (typeof value !== "string") return "";
  let end = Math.min(value.length, limit);
  if (end < value.length && /[\uD800-\uDBFF]/.test(value[end - 1])) end--;
  return value.slice(0, end);
};
async function json(url, headers = {}) {
  return boundedJson(url, {
    headers: { "User-Agent": "QuanxiBot/1.0 (WhatsApp bot)", ...headers },
    max: 2 * 1024 * 1024,
  });
}
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "Pesquisa" });
  add({
    name: "wiki",
    aliases: ["wikipedia"],
    usage: "assunto",
    description: "Pesquisa a Wikipédia em português",
    required: true,
    run: async (c) => {
      const query = new URLSearchParams({
        action: "query",
        generator: "search",
        gsrsearch: c.text,
        gsrlimit: "3",
        prop: "extracts|info",
        exintro: "1",
        explaintext: "1",
        exchars: "600",
        inprop: "url",
        format: "json",
      });
      const data = await json(`https://pt.wikipedia.org/w/api.php?${query}`);
      const pages = Object.values(data?.query?.pages || {})
        .filter((x) => x && typeof x === "object")
        .sort((a, b) => a.index - b.index)
        .slice(0, 3);
      return pages.length
        ? pages
            .map(
              (p) =>
                `📖 ${clip(p.title, 200) || "Sem título"}\n${clip(p.extract, 600) || "Sem resumo."}\n${link(p.fullurl)}`,
            )
            .join("\n\n")
        : "Nenhum resultado encontrado.";
    },
  });
  add({
    name: "npm",
    usage: "pacote",
    description: "Consulta um pacote no registro npm",
    required: true,
    run: async (c) => {
      if (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(c.text))
        return "Nome de pacote inválido.";
      const d = await json(
        `https://registry.npmjs.org/${encodeURIComponent(c.text)}`,
      );
      if (!d || typeof d !== "object") return "Dados do pacote indisponíveis.";
      const v = clip(d["dist-tags"]?.latest, 100),
        name = clip(d.name, 200) || c.text;
      return `📦 ${name} ${v}\n${clip(d.description, 600) || "Sem descrição."}\nhttps://www.npmjs.com/package/${encodeURIComponent(name)}`;
    },
  });
  add({
    name: "github",
    usage: "usuário/repositório",
    description: "Consulta um repositório público",
    required: true,
    run: async (c) => {
      if (!/^[\w.-]+\/[\w.-]+$/.test(c.text)) return "Use usuário/repositório.";
      const d = await json(`https://api.github.com/repos/${c.text}`);
      if (!d || typeof d !== "object")
        return "Dados do repositório indisponíveis.";
      return `🐙 ${clip(d.full_name, 200) || c.text}\n${clip(d.description, 600) || "Sem descrição."}\n⭐ ${Number.isFinite(d.stargazers_count) ? d.stargazers_count : "indisponível"}\n${link(d.html_url)}`;
    },
  });

  add({
    name: "pesquisa",
    usage: "assunto",
    description: "Consulta Wikipédia e Crossref para obter fontes",
    required: true,
    run: async (c) => {
      const q = new URLSearchParams({
        action: "query",
        generator: "search",
        gsrsearch: c.text,
        gsrlimit: "2",
        prop: "extracts|info",
        exintro: "1",
        explaintext: "1",
        exchars: "500",
        inprop: "url",
        format: "json",
      });
      const papers = new URLSearchParams({
        query: c.text,
        rows: "2",
        select: "title,URL,published",
      });
      const results = await Promise.allSettled([
        json(`https://pt.wikipedia.org/w/api.php?${q}`),
        json(`https://api.crossref.org/works?${papers}`),
      ]);
      const sections = [];
      if (results[0].status === "fulfilled") {
        const pages = Object.values(results[0].value?.query?.pages || {})
          .filter((x) => x && typeof x === "object")
          .sort((a, b) => a.index - b.index)
          .slice(0, 2);
        if (pages.length)
          sections.push(
            pages
              .map(
                (p) =>
                  `📖 ${clip(p.title, 200) || "Sem título"}\n${clip(p.extract, 500) || "Sem resumo."}\n${link(p.fullurl)}`,
              )
              .join("\n\n"),
          );
      }
      if (results[1].status === "fulfilled") {
        const raw = results[1].value?.message?.items;
        const items = Array.isArray(raw)
          ? raw.filter((x) => x && typeof x === "object").slice(0, 2)
          : [];
        if (items.length)
          sections.push(
            "📚 Referências acadêmicas (verifique a relevância):\n" +
              items
                .map(
                  (x) =>
                    `${clip(x.title?.[0], 200) || "Sem título"}\n${link(x.URL)}`,
                )
                .join("\n"),
          );
      }
      const failed = results.filter((x) => x.status === "rejected").length;
      if (failed)
        sections.push(
          `⚠️ ${failed} fonte(s) indisponível(is); resultados incompletos.`,
        );
      return sections.length
        ? sections.join("\n\n")
        : "Nenhuma informação suficiente encontrada.";
    },
  });
  add({
    name: "clima",
    aliases: ["meteo"],
    usage: "cidade",
    description: "Mostra condições atuais via Open-Meteo",
    required: true,
    run: async (c) => {
      const query = new URLSearchParams({
        name: c.text,
        count: "1",
        language: "pt",
        format: "json",
      });
      const places = await json(
        `https://geocoding-api.open-meteo.com/v1/search?${query}`,
      );
      const place = places?.results?.[0];
      if (!place) return "Local não encontrado.";
      if (
        !Number.isFinite(place.latitude) ||
        Math.abs(place.latitude) > 90 ||
        !Number.isFinite(place.longitude) ||
        Math.abs(place.longitude) > 180
      )
        return "Coordenadas do local indisponíveis.";
      const params = new URLSearchParams({
        latitude: String(place.latitude),
        longitude: String(place.longitude),
        current: "temperature_2m,relative_humidity_2m,wind_speed_10m",
        timezone: "auto",
      });
      const data = await json(
        `https://api.open-meteo.com/v1/forecast?${params}`,
      );
      if (!data?.current) return "Condições atuais indisponíveis.";
      const v = data.current;
      const number = (value) =>
        Number.isFinite(value) ? value : "indisponível";
      return `🌤️ ${clip(place.name, 100)}, ${clip(place.country, 100)}\n🌡️ ${number(v.temperature_2m)} °C · Umidade ${number(v.relative_humidity_2m)}% · Vento ${number(v.wind_speed_10m)} km/h\nAtualizado: ${clip(v.time, 100)} (${clip(data.timezone, 100)})\nhttps://open-meteo.com/`;
    },
  });
};
