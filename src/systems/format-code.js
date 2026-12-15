"use strict";
const path = require("node:path");
const { Worker } = require("node:worker_threads");

function formatCode(
  text,
  parser,
  { WorkerType = Worker, timeoutMs = 5000 } = {},
) {
  if (
    typeof text !== "string" ||
    text.length > 4000 ||
    !["css", "babel"].includes(parser)
  )
    return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const worker = new WorkerType(path.join(__dirname, "format-worker.js"), {
      workerData: { text, parser },
      resourceLimits: {
        maxOldGenerationSizeMb: 64,
        maxYoungGenerationSizeMb: 16,
      },
    });
    let done = false;
    const timer = setTimeout(() => {
      finish(
        reject,
        Object.assign(new Error("formatter timed out"), {
          code: "FORMAT_TIMEOUT",
        }),
      );
    }, timeoutMs);
    function finish(callback, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        Promise.resolve(worker.terminate()).then(
          () => callback(value),
          () => reject(new Error("formatter shutdown not confirmed")),
        );
      } catch {
        reject(new Error("formatter shutdown not confirmed"));
      }
    }
    worker.once("message", (message) => {
      if (message?.ok === false) return finish(resolve, null);
      if (message?.ok === true && typeof message.text === "string")
        return finish(resolve, message.text);
      finish(reject, new Error("invalid formatter response"));
    });
    worker.once("error", (error) => finish(reject, error));
    worker.once("exit", () =>
      finish(reject, new Error("formatter exited without a result")),
    );
  });
}
module.exports = { formatCode };
