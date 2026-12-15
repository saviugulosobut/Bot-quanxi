"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { Store } = require("../src/database/store");

test(
  "entrypoint reconnects a synthetic client, resumes a game and shuts down",
  { timeout: 30000 },
  async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-entrypoint-"));
    const repo = path.resolve(__dirname, "..");
    const database = path.join(root, "quanxi.sqlite");
    let child;
    try {
      const seed = new Store(database);
      seed.setSetting("global", "antispam", "off");
      seed.close();
      child = spawn(
        process.execPath,
        [
          "--require",
          path.join(repo, "test-fixtures/whatsapp-smoke.cjs"),
          path.join(repo, "src/index.js"),
        ],
        {
          cwd: root,
          env: {
            PATH: process.env.PATH,
            DATA_DIR: root,
            OWNER_NUMBER: "19999999999",
            BOT_NUMBER: "18888888888",
            QUANXI_TEST_PACKAGE: path.join(repo, "package.json"),
          },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      let output = "";
      for (const stream of [child.stdout, child.stderr])
        stream.on("data", (chunk) => {
          output += chunk.toString();
        });
      const timer = setTimeout(() => child.kill("SIGKILL"), 22000);
      const result = await new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("close", (code, signal) => resolve({ code, signal }));
      }).finally(() => clearTimeout(timer));
      assert.equal(
        result.code,
        0,
        `child exited ${result.signal || result.code}: ${output}`,
      );
      assert.match(output, /SYNTHETIC_CODE/);
      assert.match(output, /SYNTHETIC_DISCONNECT/);
      assert.match(output, /SYNTHETIC_DESTROY_1/);
      assert.match(output, /SYNTHETIC_RECONNECTED/);
      assert.match(output, /SYNTHETIC_SMOKE_OK/);
      const stored = new Store(database);
      try {
        assert.equal(stored.protected("18888888888@c.us"), true);
        assert.equal(stored.setting("10@g.us", "group:language"), "en");
        assert.equal(
          stored.db
            .prepare(
              "SELECT COUNT(*) AS n FROM party_sessions WHERE kind='batalhanaval'",
            )
            .get().n,
          0,
        );
        assert.equal(
          stored.db.prepare("SELECT COUNT(*) AS n FROM game_scores").get().n,
          0,
        );
        assert.equal(
          stored.db.prepare("SELECT COUNT(*) AS n FROM command_history").get()
            .n,
          6,
        );
      } finally {
        stored.close();
      }
    } finally {
      if (child && child.exitCode === null && child.signalCode === null)
        child.kill("SIGKILL");
      fs.rmSync(root, { recursive: true, force: true });
    }
  },
);
