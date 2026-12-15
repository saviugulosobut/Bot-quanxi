"use strict";

// Keep the database alive until handlers that already started have settled.
function createInFlight() {
  const pending = new Set();
  let stopped = false;
  return {
    run(fn) {
      if (stopped) return Promise.resolve();
      const task = Promise.resolve().then(fn);
      pending.add(task);
      task.then(() => pending.delete(task), () => pending.delete(task));
      return task;
    },
    stop() {
      stopped = true;
      return Promise.allSettled([...pending]);
    },
  };
}
module.exports = { createInFlight };
