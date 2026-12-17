"use strict";
// Espaça os envios do bot (com "digitando...") para não sair tudo em rajada.
function createPace({
  minMs = 700,
  maxMs = 1400,
  maxWaiting = 8,
  random = Math.random,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  let tail = Promise.resolve(),
    waiting = 0;
  return function pace(sock, jid) {
    if (waiting >= maxWaiting)
      return Promise.reject(Error("Fila de envio cheia."));
    waiting++;
    const turn = tail.then(async () => {
      Promise.resolve(sock.sendPresenceUpdate?.("composing", jid)).catch(
        () => {},
      );
      await sleep(Math.round(minMs + random() * (maxMs - minMs)));
    });
    tail = turn.then(() => {
      waiting--;
    });
    return turn;
  };
}
module.exports = { createPace };
