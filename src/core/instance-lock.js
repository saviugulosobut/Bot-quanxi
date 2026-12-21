"use strict";
// Impede duas instâncias do bot usando a mesma sessão e o mesmo banco.
// O bloqueio é um arquivo com o PID; PID morto vira bloqueio antigo e é
// substituído. Nada é apagado além do próprio arquivo de bloqueio.
const fs = require("node:fs");
const path = require("node:path");

function defaultAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function acquire(dir, { pid = process.pid, isAlive = defaultAlive } = {}) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, "quanxi.lock");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(file, "wx", 0o600);
      fs.writeSync(fd, String(pid));
      fs.closeSync(fd);
      return {
        file,
        release() {
          try {
            if (fs.readFileSync(file, "utf8").trim() === String(pid)) fs.unlinkSync(file);
          } catch {
            /* já removido */
          }
        },
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const other = Number(fs.readFileSync(file, "utf8").trim());
      if (Number.isInteger(other) && other > 0 && other !== pid && isAlive(other))
        throw new Error(
          `Já existe uma instância do bot em execução (PID ${other}). Se tiver certeza de que não há, apague ${file}.`,
        );
      try {
        fs.unlinkSync(file);
      } catch {
        /* outra instância pode ter removido */
      }
    }
  }
  throw new Error("Não foi possível obter o bloqueio de instância.");
}

module.exports = { acquire, defaultAlive };
