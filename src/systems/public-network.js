"use strict";
const ipaddr = require("ipaddr.js");
const dns = require("node:dns").promises;
const https = require("node:https");
const http = require("node:http");
class PublicNetworkInputError extends Error {
  constructor(message, english) {
    super(message);
    this.english = english;
  }
}
function publicAddress(ip) {
  try {
    return ipaddr.process(ip).range() === "unicast";
  } catch {
    return false;
  }
}
function domain(value) {
  const host = String(value || "")
    .toLowerCase()
    .replace(/\.$/, "");
  if (
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
      host,
    ) ||
    /\.(?:local|localhost|internal|test|example|onion|invalid)$/.test(host)
  )
    throw new PublicNetworkInputError(
      "Informe um domínio público válido.",
      "Enter a valid public domain.",
    );
  return host;
}
function publicUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new PublicNetworkInputError(
      "Informe uma URL HTTP ou HTTPS válida.",
      "Enter a valid HTTP or HTTPS URL.",
    );
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  )
    throw new PublicNetworkInputError(
      "A URL deve usar HTTP ou HTTPS padrão e não ter credenciais.",
      "The URL must use standard HTTP or HTTPS and contain no credentials.",
    );
  domain(url.hostname);
  return url;
}
async function resolveRecords(
  host,
  { resolver = new dns.Resolver(), timeoutMs = 4000 } = {},
) {
  let timer;
  try {
    return await Promise.race([
      Promise.allSettled([
        resolver.resolve4(host),
        resolver.resolve6(host),
        resolver.resolveMx(host),
      ]),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          resolver.cancel();
          resolve([]);
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function probe(
  input,
  { lookup = dns.lookup, transport, timeoutMs = 4000 } = {},
) {
  const url = publicUrl(input);
  let lookupTimer;
  let entries;
  try {
    entries = await Promise.race([
      lookup(url.hostname, { all: true }),
      new Promise((_, reject) => {
        lookupTimer = setTimeout(
          () => reject(new Error("Tempo de consulta excedido.")),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    clearTimeout(lookupTimer);
  }
  if (!entries.length || entries.some((x) => !publicAddress(x.address)))
    throw new Error(
      "O domínio não resolve exclusivamente para endereços públicos.",
    );
  const { address, family } = entries[0];
  const request = transport || (url.protocol === "https:" ? https : http);
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let timer,
      settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const req = request.request(
      url,
      {
        method: "HEAD",
        agent: false,
        family,
        autoSelectFamily: false,
        lookup(_hostname, _options, cb) {
          cb(null, address, family);
        },
      },
      (res) => {
        res.destroy();
        finish(resolve, {
          status: res.statusCode,
          ms: Math.round(performance.now() - start),
          type: res.headers["content-type"]?.slice(0, 100),
        });
      },
    );
    req.on("error", (error) => finish(reject, error));
    if (!settled)
      timer = setTimeout(() => {
        req.destroy();
        finish(reject, new Error("Tempo de consulta excedido."));
      }, timeoutMs);
    try {
      req.setTimeout(timeoutMs, () =>
        req.destroy(new Error("Tempo de consulta excedido.")),
      );
      req.end();
    } catch (error) {
      finish(reject, error);
    }
  });
}
module.exports = {
  PublicNetworkInputError,
  publicAddress,
  domain,
  publicUrl,
  probe,
  resolveRecords,
};
