"use strict";
// A network operation may remain unresolved after the browser disconnects.
// Bound shutdown while letting the caller mark its worker as stopped first.
async function drain(pending, waitMs = 2000) {
  if (!pending) return { settled: true };
  let timer;
  try {
    return await Promise.race([
      pending.then((value) => ({ settled: true, value })),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve({ settled: false }), waitMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
module.exports = { drain };
