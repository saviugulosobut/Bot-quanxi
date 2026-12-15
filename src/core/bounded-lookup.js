"use strict";

// Calls that time out may still be running in the browser. Their slots stay
// occupied until they settle; waiting calls have the same absolute deadline.
function createBoundedLookup({ maxActive, maxWaiting, resultKey }) {
  const clients = new WeakMap(),
    anonymous = {};
  function settle(item, result) {
    if (item.done) return;
    item.done = true;
    clearTimeout(item.timer);
    item.resolve(result);
  }
  function advance(state) {
    while (state.active < maxActive && state.waiting.length) {
      const item = state.waiting.shift();
      if (item.done) continue;
      let active = false;
      try {
        active = item.isActive();
      } catch {
        /* Treat errors as stopped. */
      }
      if (!active) {
        settle(item, { status: "stopped" });
        continue;
      }
      item.started = true;
      state.active++;
      let request;
      try {
        request = item.run();
      } catch {
        state.active--;
        settle(item, { status: "failed" });
        continue;
      }
      const finish = (result) => {
        state.active--;
        settle(item, result);
        advance(state);
      };
      Promise.resolve(request).then(
        (value) => finish({ status: "ok", [resultKey]: value }),
        () => finish({ status: "failed" }),
      );
    }
  }
  return (client, run, { timeoutMs, isActive = () => true }) => {
    const key =
      client && (typeof client === "object" || typeof client === "function")
        ? client
        : anonymous;
    let state = clients.get(key);
    if (!state) {
      state = { active: 0, waiting: [] };
      clients.set(key, state);
    }
    if (state.active >= maxActive && state.waiting.length >= maxWaiting)
      return Promise.resolve({ status: "busy" });
    return new Promise((resolve) => {
      const item = { run, isActive, resolve, started: false, done: false };
      item.timer = setTimeout(() => {
        if (!item.started) {
          const index = state.waiting.indexOf(item);
          if (index !== -1) state.waiting.splice(index, 1);
        }
        settle(item, { status: "timeout" });
      }, timeoutMs);
      state.waiting.push(item);
      advance(state);
    });
  };
}
module.exports = { createBoundedLookup };
