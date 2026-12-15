"use strict";
const path = require("node:path");
const { singleMentionError } = require("../core/single-mention");
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "Dono", permission: "dono" });
  add({
    name: "setprefix",
    usage: "símbolo",
    description: "Altera o prefixo global",
    run: async (c) => {
      const p = c.args[0];
      if (c.args.length !== 1 || !p || p.length > 3 || /\s/.test(p))
        return "Informe um prefixo de 1 a 3 caracteres sem espaços.";
      c.store.setSetting("global", "prefix", p);
      return `⚔️ Prefixo alterado para ${p}`;
    },
  });
  for (const [name, column, value] of [
    ["addvip", "vip", 1],
    ["delvip", "vip", 0],
    ["banuser", "banned", 1],
    ["unbanuser", "banned", 0],
  ])
    add({
      name,
      usage: "@pessoa",
      description: `Atualiza ${column === "vip" ? "VIP" : "bloqueio de comandos"}`,
      run: async (c) => {
        const invalid = singleMentionError(c);
        if (invalid) return invalid;
        const id = await c.target();
        if (!id) return "Marque uma pessoa verificável.";
        if (
          column === "banned" &&
          value === 1 &&
          require("../core/privacy").isOwner(c.store, c.ownerId, id)
        )
          return "Não é possível bloquear um proprietário.";
        c.store.user(id);
        c.store.run(`UPDATE users SET ${column}=? WHERE id=?`, value, id);
        return "⚔️ Registro atualizado.";
      },
    });
  add({
    name: "listvip",
    private: true,
    usage: "[página]",
    description: "Lista os usuários VIP em conversa privada",
    run: async (c) => {
      const page = c.args?.[0] || "1";
      if (!/^[1-9]\d{0,2}$/.test(page) || (c.args?.length || 0) > 1)
        return "Escolha uma página de 1 a 999.";
      const rows = c.store.all(
        "SELECT id FROM users WHERE vip=1 ORDER BY id LIMIT 21 OFFSET ?",
        (Number(page) - 1) * 20,
      );
      return rows.length
        ? `💎 VIPs · página ${page}\n` +
            rows
              .slice(0, 20)
              .map((x) =>
                require("../core/privacy").isOwner(c.store, c.ownerId, x.id)
                  ? "Proprietário"
                  : x.id.split("@")[0],
              )
              .join("\n") +
            (rows.length > 20
              ? `\nPróxima: ${c.prefix || "!"}listvip ${Number(page) + 1}`
              : "")
        : "Nenhum VIP nesta página.";
    },
  });
  add({
    name: "backup",
    description: "Cria cópia local consistente do banco",
    run: async (c) => {
      const file = path.join(c.backupDir, `quanxi-${Date.now()}.sqlite`);
      await c.store.backup(file);
      return "⚔️ Backup criado no servidor.";
    },
  });
  add({
    name: "status",
    description: "Estado do processo",
    run: async () =>
      `⚔️ Node ${process.version} · ativo há ${Math.floor(process.uptime())} s`,
  });
};
