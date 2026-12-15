"use strict";
const { URL } = require("node:url");
const {
  domain,
  probe,
  PublicNetworkInputError,
  publicAddress,
  publicUrl,
  resolveRecords,
} = require("../systems/public-network");
const { json, request } = require("../systems/http");
const { clipText } = require("../core/external-format");
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Internet", ...d });
  add({
    name: "dns",
    aliases: ["ip", "domain"],
    usage: "domínio",
    required: true,
    description: "Consulta endereços públicos e registros DNS de um domínio",
    run: async (c) => {
      let host;
      try {
        host = domain(c.text);
      } catch (e) {
        if (!(e instanceof PublicNetworkInputError)) throw e;
        return c.language === "en" ? e.english : e.message;
      }
      const records = await resolveRecords(host);
      const lines = records.flatMap((r, i) =>
        r.status !== "fulfilled"
          ? []
          : r.value
              .filter((x) => i === 2 || publicAddress(x))
              .slice(0, 8)
              .map((x) =>
                i === 2
                  ? `MX ${x.priority} ${x.exchange}`
                  : `${i === 0 ? "A" : "AAAA"} ${x}`,
              ),
      );
      return lines.length
        ? `🌐 ${host}\n${lines.join("\n")}`
        : c.language === "en"
          ? "No public records found."
          : "Nenhum registro público encontrado.";
    },
  });
  add({
    name: "whois",
    usage: "domínio",
    required: true,
    description: "Consulta estado e datas de registro via RDAP",
    run: async (c) => {
      const host = domain(c.text);
      const labels = host.split(".");
      const tld = labels.at(-1);
      const bootstrap = await json("https://data.iana.org/rdap/dns.json", {
        max: 512 * 1024,
      });
      const service = bootstrap.services.find(([names]) => names.includes(tld));
      const endpoint = service?.[1].find((x) => x.startsWith("https://"));
      const data = endpoint
        ? await json(
            new URL(
              "domain/" + encodeURIComponent(host),
              endpoint.endsWith("/") ? endpoint : endpoint + "/",
            ),
            { max: 256 * 1024 },
          ).catch(() => null)
        : null;
      if (!data)
        return c.language === "en"
          ? `RDAP is unavailable here. Visit https://lookup.icann.org/en/lookup for ${host}.`
          : `RDAP indisponível neste acesso. Consulte https://lookup.icann.org/en/lookup para ${host}.`;
      const clean = (value, max, fallback = "") =>
        clipText(value, max, fallback).replace(/[\p{Cc}\p{Cf}]/gu, "");
      const statuses = Array.isArray(data.status)
        ? data.status
            .slice(0, 8)
            .map((value) => clean(value, 100))
            .filter(Boolean)
        : [];
      const events = Array.isArray(data.events)
        ? data.events.slice(0, 6).flatMap((event) => {
            const action = clean(event?.eventAction, 100),
              date = clean(event?.eventDate, 100);
            return action || date ? [`${action}: ${date}`] : [];
          })
        : [];
      return [
        clean(data.ldhName, 253, host) || host,
        statuses.join(", "),
        ...events,
      ]
        .filter(Boolean)
        .join("\n");
    },
  });
  add({
    name: "site",
    aliases: ["http", "uptime"],
    usage: "https://domínio",
    required: true,
    description: "Verifica código HTTP e latência atuais de um site público",
    run: async (c) => {
      try {
        const result = await probe(c.text);
        return c.language === "en"
          ? `🌐 HTTP ${result.status} in ${result.ms} ms${result.type ? " · " + result.type : ""} (single measurement)`
          : `🌐 HTTP ${result.status} em ${result.ms} ms${result.type ? " · " + result.type : ""} (medição única)`;
      } catch (e) {
        return e instanceof PublicNetworkInputError
          ? c.language === "en"
            ? e.english
            : e.message
          : c.language === "en"
            ? "Could not check the public site."
            : "Não foi possível consultar o site público.";
      }
    },
  });
  add({
    name: "speedtest",
    description: "Mede transferência de 256 KB entre o bot e a Cloudflare",
    run: async (c = {}) => {
      const start = performance.now(),
        r = await request("https://speed.cloudflare.com/__down?bytes=262144", {
          max: 262144,
        });
      const rate = (
        (r.data.length * 8) /
        Math.max(1, performance.now() - start) /
        1000
      ).toFixed(2);
      return c.language === "en"
        ? `🌐 ${rate} Mbps in this sample from the bot server.`
        : `🌐 ${rate} Mbps nesta amostra do servidor do bot.`;
    },
  });
  add({
    name: "browser",
    aliases: ["ss"],
    usage: "https://domínio",
    required: true,
    description: "Solicita captura de página pública ao serviço configurado",
    run: async (c) => {
      const url = publicUrl(c.text);
      if (!process.env.SCREENSHOT_ENDPOINT)
        return c.language === "en"
          ? "⚠️ Screenshots require a provider configured by the administrator."
          : "⚠️ Capturas requerem um provedor configurado pelo administrador.";
      const out = await request(new URL(process.env.SCREENSHOT_ENDPOINT), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(process.env.SCREENSHOT_KEY
            ? { authorization: "Bearer " + process.env.SCREENSHOT_KEY }
            : {}),
        },
        body: JSON.stringify({ url: url.href }),
        max: 3 * 1024 * 1024,
      });
      if (
        out.type.split(";")[0] !== "image/png" ||
        out.data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
      )
        return c.language === "en"
          ? "The provider did not return a PNG."
          : "O provedor não retornou um PNG.";
      const { MessageMedia } = require("../core/whatsapp-values");
      await c.client.sendMessage(
        c.chatId,
        new MessageMedia(
          "image/png",
          out.data.toString("base64"),
          "captura.png",
        ),
      );
    },
  });
  add({
    name: "encurtar",
    usage: "https://domínio",
    required: true,
    description: "Encurta uma URL pública usando is.gd",
    run: async (c) => {
      const target = publicUrl(c.text);
      const r = await json(
        "https://is.gd/create.php?" +
          new URLSearchParams({ format: "json", url: target.href }),
      );
      if (typeof r?.shorturl === "string" && r.shorturl.length <= 500) {
        try {
          return publicUrl(r.shorturl).href;
        } catch (error) {
          if (!(error instanceof PublicNetworkInputError)) throw error;
        }
      }
      return c.language === "en"
        ? "The service could not shorten the URL."
        : "O serviço não pôde encurtar a URL.";
    },
  });
};
