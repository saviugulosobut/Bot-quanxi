"use strict";
const path = require("node:path");
const { Worker } = require("node:worker_threads");
function createFrameSource(buffer, format) {
  const worker = new Worker(path.join(__dirname, "sticker-worker.js"), {
    workerData: { buffer, format },
  });
  let closed = false,
    failure,
    waiting,
    readyDone = false,
    staticImage = false;
  let readyResolve, readyReject;
  const ready = new Promise((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  const timer = setTimeout(
    () => fail(Error("tempo de preparação da figurinha excedido")),
    12000,
  );
  function fail(error) {
    if (closed || failure) return;
    failure = error;
    clearTimeout(timer);
    if (!readyDone) {
      readyDone = true;
      readyReject(error);
    }
    if (waiting) {
      const reject = waiting.reject;
      waiting = null;
      reject(error);
    }
  }
  worker.on("message", (msg) => {
    if (msg.type === "error") return fail(Error(msg.message));
    if (msg.type === "ready" && !readyDone) {
      readyDone = true;
      staticImage = !!msg.static;
      clearTimeout(timer);
      readyResolve(msg);
      return;
    }
    if (waiting && (msg.type === "frame" || msg.type === "done")) {
      const resolve = waiting.resolve;
      waiting = null;
      resolve(msg.type === "done" ? null : Buffer.from(msg.bytes));
    }
  });
  worker.on("error", fail);
  worker.on("exit", (code) => {
    if (!closed && !staticImage)
      fail(Error(`processamento da figurinha terminou (${code})`));
  });
  function next() {
    if (failure) return Promise.reject(failure);
    if (closed)
      return Promise.reject(Error("processamento da figurinha encerrado"));
    if (waiting) return Promise.reject(Error("leitura de quadros concorrente"));
    return new Promise((resolve, reject) => {
      waiting = { resolve, reject };
      try {
        worker.postMessage("next");
      } catch (error) {
        waiting = null;
        reject(error);
      }
    });
  }
  async function* frames() {
    for (;;) {
      const frame = await next();
      if (frame === null) return;
      yield frame;
    }
  }
  async function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    if (!readyDone) {
      readyDone = true;
      readyReject(Error("processamento da figurinha encerrado"));
    }
    if (waiting) {
      waiting.reject(Error("processamento da figurinha encerrado"));
      waiting = null;
    }
    await worker.terminate();
  }
  return { ready, frames, close };
}
module.exports = { createFrameSource };
