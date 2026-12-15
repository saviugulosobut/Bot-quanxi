'use strict';
function createWorkQueue(
  parallel = 2,
  maximumWaiting = 8,
  { code = 'MEDIA_QUEUE_FULL', message = 'A fila de mídia está cheia.' } = {},
) {
  let running = 0;
  const waiting = [];
  function advance() {
    while (running < parallel && waiting.length) {
      const { fn, resolve, reject } = waiting.shift();
      running++;
      Promise.resolve()
        .then(fn)
        .then(resolve, reject)
        .finally(() => {
          running--;
          advance();
        });
    }
  }
  return (fn) =>
    new Promise((resolve, reject) => {
      if (running >= parallel && waiting.length >= maximumWaiting) {
        reject(
          Object.assign(Error(message), { code }),
        );
        return;
      }
      waiting.push({ fn, resolve, reject });
      advance();
    });
}
module.exports = { createWorkQueue };
