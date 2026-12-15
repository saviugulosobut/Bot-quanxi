"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const prettier = require("prettier");

(async () => {
  try {
    const result = await prettier.format(workerData.text, {
      parser: workerData.parser,
    });
    parentPort.postMessage({ ok: true, text: result.slice(0, 3500) });
  } catch {
    parentPort.postMessage({ ok: false });
  }
})();
