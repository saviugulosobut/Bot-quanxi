"use strict";
async function request(
  url,
  { headers = {}, max = 2 * 1024 * 1024, method = "GET", body } = {},
) {
  const controller = new AbortController();
  const response = await fetch(url, {
    method,
    body,
    headers,
    redirect: "error",
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
  });
  function discard(stream) {
    controller.abort();
    try {
      // Some streams never settle cancellation. Start it, but do not keep a
      // network queue slot occupied waiting for the cleanup promise.
      void Promise.resolve(stream?.cancel()).catch(() => {});
    } catch {
      // Aborting the transport remains the primary cleanup path.
    }
  }
  if (!response.ok) {
    discard(response.body);
    throw new Error(`HTTP ${response.status}`);
  }
  if (Number(response.headers.get("content-length")) > max) {
    discard(response.body);
    throw new Error("Resposta excede o limite");
  }
  const reader = response.body?.getReader(),
    parts = [];
  let size = 0;
  if (reader)
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > max) {
          discard(reader);
          throw new Error("Resposta excede o limite");
        }
        parts.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  return {
    data: Buffer.concat(parts),
    type: response.headers.get("content-type") || "",
  };
}
async function json(url, options) {
  return JSON.parse((await request(url, options)).data.toString("utf8"));
}
module.exports = { request, json };
