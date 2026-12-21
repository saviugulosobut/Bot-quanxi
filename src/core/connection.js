"use strict";
const { drain } = require("./drain");
function createConnection({
  makeClient,
  configure,
  onError = () => {},
  delay = 10000,
  // Teto da espera entre tentativas. Igual a `delay` (padrão) mantém a espera
  // fixa; maior que `delay` dobra a espera a cada falha seguida até o teto e
  // volta ao início quando a conexão fica pronta.
  maxDelay = delay,
  deadline = 100000,
  stopWaitMs = 2000,
  timers = globalThis,
}) {
  let current,
    retry,
    watchdog,
    closing,
    initialization,
    failures = 0,
    stopped = false;
  function nextDelay() {
    const wait = Math.min(maxDelay, delay * 2 ** Math.min(failures, 10));
    failures++;
    return wait;
  }
  function clear() {
    timers.clearTimeout(retry);
    timers.clearTimeout(watchdog);
    retry = undefined;
    watchdog = undefined;
  }
  function browserOpen(browser) {
    return (
      !!browser &&
      (browser.connected === true ||
        (typeof browser.isConnected === "function" && browser.isConnected()))
    );
  }
  async function disconnect(client) {
    if (client !== current) return true;
    if (closing) return closing;
    const state =
      initialization?.client === client ? initialization : undefined;
    if (state) {
      state.cancelled = true;
      if (state.pending) state.controller.abort();
      if (!state.started) state.pending = false;
    }
    const job = (async () => {
      try {
        if (!state?.destroyed || browserOpen(client.pupBrowser)) {
          await client.destroy();
          if (state) state.destroyed = true;
        }
      } catch (error) {
        onError(error);
      }
      const browser = client.pupBrowser;
      if (browserOpen(browser)) {
        try {
          await browser.close();
        } catch (error) {
          onError(error);
        }
      }
      if (browserOpen(browser)) {
        onError(
          new Error(
            "A conexão anterior ainda está ativa; nova tentativa adiada.",
          ),
        );
        return false;
      }
      // A launch can still publish a browser after destroy() observed no browser.
      // Keep the old client until initialization settles and it can be checked again.
      if (state?.pending) return false;
      if (current === client) current = undefined;
      if (initialization === state) initialization = undefined;
      return true;
    })();
    closing = job;
    job.then(
      () => {
        if (closing === job) closing = undefined;
      },
      () => {
        if (closing === job) closing = undefined;
      },
    );
    return job;
  }
  function schedule(client, error) {
    if (stopped || current !== client || retry) return;
    if (error) onError(error);
    timers.clearTimeout(watchdog);
    retry = timers.setTimeout(async () => {
      const result = await drain(disconnect(client), stopWaitMs);
      retry = undefined;
      if (!stopped) {
        if (result.settled && result.value) start();
        else {
          if (!result.settled)
            onError(new Error("Encerramento anterior ainda não confirmado; reconexão adiada."));
          schedule(client);
        }
      }
    }, nextDelay());
  }
  function start() {
    if (stopped || current || closing || retry) return;
    let client;
    const controller = new AbortController();
    try {
      client = makeClient(controller.signal);
    } catch (error) {
      onError(error);
      retry = timers.setTimeout(() => {
        retry = undefined;
        start();
      }, delay);
      return;
    }
    current = client;
    const state = (initialization = {
      client,
      controller,
      pending: true,
      started: false,
      cancelled: false,
    });
    client.on("disconnected", (reason) =>
      schedule(client, new Error(`Conexão encerrada: ${reason}`)),
    );
    client.on("auth_failure", () =>
      schedule(client, new Error("Falha na autenticação.")),
    );
    client.on("pairing", () => timers.clearTimeout(watchdog));
    client.on("ready", () => {
      failures = 0;
      timers.clearTimeout(watchdog);
    });
    watchdog = timers.setTimeout(
      () =>
        schedule(
          client,
          new Error("O WhatsApp não enviou o código nem conectou dentro do prazo."),
        ),
      deadline,
    );
    try {
      configure(client, () => !stopped && current === client && !retry);
    } catch (error) {
      state.cancelled = true;
      state.pending = false;
      schedule(client, error);
      return;
    }
    Promise.resolve()
      .then(() => {
        if (!state.cancelled) {
          state.started = true;
          return client.initialize();
        }
      })
      .catch((error) => {
        if (!state.cancelled) schedule(client, error);
      })
      .finally(() => {
        state.pending = false;
        if (stopped && state.cancelled) {
          // stop() may have returned while an uncooperative initialize was pending.
          // Recheck after any in-flight destroy has finished.
          void Promise.resolve(closing)
            .then(() => disconnect(client))
            .catch(onError);
        }
      });
  }
  return {
    start,
    restart: () => current && schedule(current),
    async stop() {
      stopped = true;
      clear();
      if (current) {
        const result = await drain(disconnect(current), stopWaitMs);
        if (!result.settled || !result.value) {
          initialization?.controller.abort();
          onError(new Error("Encerramento da conexão não confirmado."));
        }
      }
    },
  };
}
module.exports = { createConnection };
