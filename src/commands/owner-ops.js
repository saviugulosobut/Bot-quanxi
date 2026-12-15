"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { MessageMedia } = require("../core/whatsapp-values");
const { quotedMedia, asset } = require("../systems/media");
const { json } = require("../systems/http");
const { version } = require("../../package.json");
const { RuleError } = require("../core/rule-error");
const { booleanResult } = require("../core/whatsapp-result");
const { singleMentionError } = require("../core/single-mention");
const broadcast = require("../systems/broadcast").createBroadcaster();
const isBackup = (name) => /^quanxi-[0-9-]{8,20}\.sqlite$/.test(name || "");
const normalizeCommand = (x) => /^[a-z][a-z0-9]{1,23}$/.test(x || "");
function queue(c, action, description) {
  c.pending.set(`${c.chatId}:${c.actor}`, {
    type: "owner",
    action,
    description,
    expires: Date.now() + 60000,
  });
  return `⚠️ ${description}\nConfirme com ${c.prefix}confirmar em 60 segundos ou use ${c.prefix}cancelar.`;
}
function usageError(c, text) {
  const pending = c.pending?.get(`${c.chatId}:${c.actor}`);
  const active = pending && pending.expires >= Date.now();
  return `${text}${active ? ` Uma confirmação anterior continua pendente; use ${c.prefix}cancelar para descartá-la.` : ""}`;
}
module.exports = (reg) => {
  const add = (d) =>
    reg.add({ category: "Dono", permission: "dono", private: true, ...d });
  for (const [name, method, limit] of [
    ["setname", "setDisplayName", 25],
    ["setbio", "setStatus", 139],
  ])
    add({
      name,
      usage: "texto",
      required: true,
      description: "Altera o perfil WhatsApp do bot",
      run: async (c) => {
        if (c.text.length > limit) return `Use até ${limit} caracteres.`;
        return queue(
          c,
          async () => {
            const result = await c.client[method](c.text);
            if (name === "setbio")
              return result === false
                ? "⚠️ O WhatsApp recusou a alteração."
                : "⚔️ Solicitação de alteração enviada. Confira o perfil para confirmar.";
            return booleanResult(result, "⚔️ Perfil atualizado.");
          },
          `Alterar ${name === "setname" ? "nome" : "bio"}?`,
        );
      },
    });
  add({
    name: "setprofile",
    aliases: ["setppbot"],
    usage: "[arte] ou responda a uma imagem",
    description: "Atualiza a foto de perfil do bot",
    run: async (c) => {
      const image = await quotedMedia(c, ["image"]);
      if (!image && c.text !== "arte")
        return "Responda a uma imagem ou use setprofile arte.";
      const media = image
        ? new MessageMedia(image.media.mimetype, image.media.data)
        : asset("perfil");
      return queue(
        c,
        async () =>
          booleanResult(
            await c.client.setProfilePicture(media),
            "⚔️ Foto atualizada.",
          ),
        "Alterar foto do bot?",
      );
    },
  });
  for (const [name, block] of [
    ["blockuser", true],
    ["unblockuser", false],
  ])
    add({
      name,
      usage: "@pessoa",
      description: "Altera bloqueio de contato no WhatsApp",
      run: async (c) => {
        const invalid = singleMentionError(c);
        if (invalid) return invalid;
        const id = await c.target();
        if (
          !id ||
          require("../core/privacy").isOwner(c.store, c.ownerId, id) ||
          c.store.protected(id)
        )
          return "Marque um contato verificável que não esteja protegido.";
        return queue(
          c,
          async () => {
            if (
              require("../core/privacy").isOwner(c.store, c.ownerId, id) ||
              c.store.protected(id)
            )
              return "⚠️ Alvo protegido.";
            return booleanResult(
              await (
                await c.client.getContactById(id)
              )[block ? "block" : "unblock"](),
              "⚔️ Bloqueio atualizado.",
            );
          },
          block ? "Bloquear contato?" : "Desbloquear contato?",
        );
      },
      private: false,
    });
  for (const [name, adding] of [
    ["addowner", true],
    ["delowner", false],
  ])
    add({
      name,
      primary: true,
      private: false,
      usage: "@pessoa",
      description: "Gerencia proprietários adicionais",
      run: async (c) => {
        const invalid = singleMentionError(c);
        if (invalid) return invalid;
        const id = await c.target();
        if (!id || id === c.ownerId || c.store.protected(id))
          return "Marque um contato verificável que não esteja protegido.";
        return queue(
          c,
          async () => {
            if (adding) c.store.setSetting("owners", id, "on");
            else
              c.store.run(
                "DELETE FROM settings WHERE scope='owners' AND key=?",
                id,
              );
            return "⚔️ Lista de proprietários atualizada.";
          },
          adding
            ? "Conceder acesso de proprietário?"
            : "Remover acesso de proprietário?",
        );
      },
    });
  add({
    name: "listowners",
    description: "Mostra quantos proprietários adicionais estão cadastrados",
    run: async (c) => {
      const n = c.store.get(
        "SELECT COUNT(*) AS n FROM settings WHERE scope='owners' AND value='on'",
      ).n;
      return `⚔️ 1 proprietário principal, ${n} adicional(is).`;
    },
  });
  for (const [name, adding] of [
    ["addcmd", true],
    ["delcmd", false],
  ])
    add({
      name,
      usage: adding ? "nome | resposta" : "nome",
      required: true,
      description: adding
        ? "Cria um comando de texto; não executa código"
        : "Remove um comando de texto",
      run: async (c) => {
        const [key, ...remaining] = c.text.split("|");
        const cmd = key.trim().toLowerCase(),
          response = remaining.join("|").trim();
        if (!normalizeCommand(cmd) || c.registry.get(cmd))
          return "Use um nome livre com 2 a 24 letras ou números.";
        if (adding) {
          if (!response || response.length > 500)
            return "Informe resposta de até 500 caracteres.";
          c.store.setSetting("custom", cmd, response);
        } else
          c.store.run(
            "DELETE FROM settings WHERE scope='custom' AND key=?",
            cmd,
          );
        return "⚔️ Comando de texto atualizado.";
      },
    });
  for (const [name, key] of [
    ["maintenance", "maintenance"],
    ["antispam", "antispam"],
  ])
    add({
      name,
      usage: "on|off",
      description: "Altera a configuração global",
      run: async (c) => {
        if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
          return usageError(c, `Use ${c.prefix}${name} on|off.`);
        c.store.setSetting("global", key, c.args[0]);
        return "⚔️ Configuração atualizada.";
      },
    });
  add({
    name: "setcooldown",
    usage: "milissegundos",
    description: "Ajusta o intervalo padrão de comandos",
    run: async (c) => {
      const n = Number(c.args[0]);
      if (c.args.length !== 1 || !Number.isInteger(n) || n < 700 || n > 60000)
        return usageError(c, "Use de 700 a 60000 milissegundos.");
      c.store.setSetting("global", "cooldown", String(n));
      return "⚔️ Intervalo atualizado.";
    },
  });
  add({
    name: "clearcache",
    description: "Limpa entradas expiradas de cache e confirmação",
    run: async (c) => {
      for (const [key, item] of c.pending)
        if (item.expires < Date.now()) c.pending.delete(key);
      return `⚔️ ${c.clearCache?.() || 0} entrada(s) expirada(s) removida(s).`;
    },
  });
  add({
    name: "database",
    description: "Mostra totais do banco local sem expor mensagens ou usuários",
    run: async (c) => {
      const a = c.store.get(
        "SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM command_history) AS commands, (SELECT COUNT(*) FROM reports) AS reports",
      );
      return `🗃️ Usuários: ${a.users} · Comandos: ${a.commands} · Relatos: ${a.reports}`;
    },
  });
  add({
    name: "limparhistorico",
    primary: true,
    usage: "comandos|moderacao dias",
    required: true,
    description: "Agenda limpeza de histórico antigo com confirmação",
    run: async (c) => {
      const [kind, days] = c.args;
      if (
        c.args.length !== 2 ||
        !["comandos", "moderacao"].includes(kind) ||
        !/^\d{1,4}$/.test(days || "") ||
        Number(days) < 30 ||
        Number(days) > 3650
      )
        return `Use ${c.prefix}limparhistorico comandos|moderacao dias, entre 30 e 3650 dias.`;
      const cutoff =
        Math.floor((Date.now() - Number(days) * 86400000) / 60000) * 60000;
      const date = new Date(cutoff)
        .toISOString()
        .slice(0, 16)
        .replace("T", " ");
      return queue(
        c,
        async () => {
          try {
            const result =
              await require("../systems/history-cleanup").cleanHistory(
                c.store,
                kind,
                cutoff,
                { active: c.isActive },
              );
            return `⚔️ ${result.removed} registro(s) de ${kind} removido(s).${result.stopped ? " Limpeza interrompida; os demais registros continuam no banco." : ""}`;
          } catch (error) {
            if (error instanceof RuleError) return `⚠️ ${error.message}.`;
            return "⚠️ A limpeza foi interrompida. Alguns registros podem ter sido removidos; verifique o histórico antes de tentar novamente.";
          }
        },
        `Excluir histórico de ${kind} anterior a ${date} UTC em todos os grupos e conversas?${kind === "comandos" ? " A contagem de até cinco comandos por pessoa, usada pela conquista, permanece." : ""} Backups existentes não serão alterados.`,
      );
    },
  });
  add({
    name: "relatos",
    usage: "[página]",
    description: "Mostra relatos recebidos em páginas de cinco",
    run: async (c) => {
      const page = c.args[0] || "1";
      if (!/^[1-9]\d{0,2}$/.test(page)) return "Escolha uma página de 1 a 999.";
      const rows = c.store.all(
        "SELECT id,body FROM reports ORDER BY id DESC LIMIT 5 OFFSET ?",
        (Number(page) - 1) * 5,
      );
      return rows.length
        ? `📬 Relatos · página ${page}\n` +
            rows.map((x) => `#${x.id}: ${x.body}`).join("\n\n")
        : "Nenhum relato nesta página.";
    },
  });
  add({
    name: "restore",
    primary: true,
    usage: "[arquivo]",
    description: "Lista backups ou agenda a restauração local",
    run: async (c) => {
      if (c.args.length > 1)
        return usageError(c, `Use ${c.prefix}restore [arquivo].`);
      const files = await fs.readdir(c.backupDir).catch((e) => {
        if (e.code === "ENOENT") return [];
        throw e;
      });
      const name = c.args[0];
      if (!name)
        return (
          files.filter(isBackup).sort().reverse().slice(0, 20).join("\n") ||
          "Sem backups."
        );
      if (!isBackup(name) || !files.includes(name))
        return "Arquivo de backup não encontrado.";
      return queue(
        c,
        async () => {
          if (!c.lifecycle)
            return "Reinicie pelo supervisor para restaurar o backup.";
          await c.lifecycle.restore(path.join(c.backupDir, name));
          return "⚔️ Restauração agendada. O processo será encerrado.";
        },
        `Restaurar ${name} no próximo início?`,
      );
    },
  });
  for (const [name, restart] of [
    ["restart", true],
    ["shutdown", false],
  ])
    add({
      name,
      primary: true,
      description: restart
        ? "Reinicia o cliente WhatsApp"
        : "Encerra o processo do bot",
      run: async (c) => {
        if (c.args?.length) return usageError(c, `Use ${c.prefix}${name}.`);
        return queue(
          c,
          async () => {
            c.lifecycle?.[name]();
            return restart
              ? "⚔️ Reconexão agendada."
              : "⚔️ Encerramento agendado.";
          },
          restart ? "Reiniciar conexão?" : "Encerrar bot?",
        );
      },
    });
  add({
    name: "update",
    description:
      "Consulta a versão publicada no GitHub; instalação pelo operador",
    run: async () => {
      const r = await json(
        "https://api.github.com/repos/saviugulosobut/Bot-quanxi/releases/latest",
        { headers: { "user-agent": "QuanxiBot" } },
      ).catch(() => null);
      return r
        ? `Instalada: ${version}. Publicada: ${r.tag_name}\n${r.html_url}`
        : `Instalada: ${version}. Não foi possível consultar uma release publicada.`;
    },
  });
  add({
    name: "broadcast",
    aliases: ["bc"],
    primary: true,
    usage: "mensagem",
    required: true,
    description: "Envia aviso a grupos que ativaram comunicados",
    run: async (c) => {
      if (c.text.length > 500) return "Use até 500 caracteres.";
      const count = c.store.get(
        "SELECT COUNT(*) AS n FROM settings WHERE key='broadcast' AND value='on' AND scope LIKE '%@g.us'",
      ).n;
      if (!count) return "Nenhum grupo ativou comunicados.";
      return queue(
        c,
        async () => {
          try {
            const r = await broadcast({
              store: c.store,
              client: c.client,
              text: c.text,
              active: c.isActive,
            });
            return `⚔️ Solicitações de envio concluídas: ${r.sent}. Falhas: ${r.failed}; inscrição cancelada: ${r.skipped}; não processados: ${r.pending || 0}.${r.uncertain ? " Um envio teve resultado desconhecido; os demais foram interrompidos." : ""}${r.stopped ? " A conexão foi interrompida." : ""}`;
          } catch (e) {
            if (e instanceof RuleError) return `⚠️ ${e.message}`;
            return "⚠️ O comunicado foi interrompido. Alguns grupos podem já ter recebido; confira antes de repetir.";
          }
        },
        `Enviar aos grupos inscritos no momento da confirmação? Agora há ${count}.`,
      );
    },
  });
  add({
    name: "eval",
    description: "Executa somente as consultas predefinidas status ou memória",
    usage: "status|memoria",
    run: async (c) => {
      if (c.args[0] === "status" && c.args.length === 1)
        return `Processo ativo há ${Math.floor(process.uptime())} s.`;
      if (c.args[0] === "memoria" && c.args.length === 1)
        return `RSS: ${Math.round(process.memoryUsage().rss / 1048576)} MiB.`;
      return "Use status ou memoria. Código arbitrário não é aceito.";
    },
  });
};
