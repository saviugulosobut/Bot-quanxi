"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { acquire } = require("../src/core/instance-lock");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "lock-"));

test("segunda instância viva é recusada e o bloqueio some ao liberar", () => {
  const dir = tmp();
  try {
    const first = acquire(dir, { pid: 111, isAlive: () => true });
    assert.equal(fs.readFileSync(first.file, "utf8"), "111");
    assert.throws(() => acquire(dir, { pid: 222, isAlive: (p) => p === 111 }), /PID 111/);
    first.release();
    assert.equal(fs.existsSync(first.file), false);
    const second = acquire(dir, { pid: 222, isAlive: () => false });
    assert.equal(fs.readFileSync(second.file, "utf8"), "222");
    second.release();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("bloqueio de processo morto é substituído", () => {
  const dir = tmp();
  try {
    fs.writeFileSync(path.join(dir, "quanxi.lock"), "999999");
    const lock = acquire(dir, { pid: 333, isAlive: () => false });
    assert.equal(fs.readFileSync(lock.file, "utf8"), "333");
    lock.release();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("arquivo de bloqueio com lixo não trava o bot", () => {
  const dir = tmp();
  try {
    fs.writeFileSync(path.join(dir, "quanxi.lock"), "não é pid");
    const lock = acquire(dir, { pid: 444, isAlive: () => true });
    assert.equal(fs.readFileSync(lock.file, "utf8"), "444");
    lock.release();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("release não apaga o bloqueio de outra instância", () => {
  const dir = tmp();
  try {
    const mine = acquire(dir, { pid: 555, isAlive: () => false });
    fs.writeFileSync(mine.file, "777"); // outra instância assumiu
    mine.release();
    assert.equal(fs.readFileSync(mine.file, "utf8"), "777");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
