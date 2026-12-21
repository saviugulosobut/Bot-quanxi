"use strict";
// Comandos determinísticos para memória e nome próprio. Funcionam sem o
// Gemini e usam as mesmas regras do backend (src/ai/memory e src/identity).
const memory = require("../ai/memory");
const ids = require("../identity/identities");

const isGroup = (c) => String(c.chatId || "").endsWith("@g.us");
const identityContext = (c) =>
  ids.buildContext({
    store: c.store, ownerId: c.ownerId, botId: c.botId, actor: c.actor,
    chatId: c.chatId, isGroup: isGroup(c),
  });

module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Geral", ...d });
  add({
    name: "memorias",
    private: true,
    description: "Lista o que a Quanxi guardou sobre você",
    run: async (c) => {
      if (c.args?.length) return `Use ${c.prefix}memorias sem texto adicional.`;
      const ctx = { actor: c.actor, chatId: c.chatId, isGroup: false, isOwner: false };
      const rows = memory.list(c.store, ctx, { scope: "user" }).user;
      if (!rows.length)
        return `🧠 Você não tem memórias salvas. Peça: "quanxi, lembre que eu gosto de ...".`;
      return `🧠 SUAS MEMÓRIAS\n${rows.map((r) => `#${r.id} — ${r.content}`).join("\n")}\nApagar uma: ${c.prefix}esquecer id · apagar todas: ${c.prefix}esquecer tudo`;
    },
  });
  add({
    name: "esquecer",
    usage: "id|tudo",
    required: true,
    description: "Apaga uma memória sua pelo id, ou todas",
    run: async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}esquecer id ou ${c.prefix}esquecer tudo.`;
      const ctx = { actor: c.actor, chatId: c.chatId, isGroup: isGroup(c), isOwner: false };
      if (c.args[0].toLowerCase() === "tudo") {
        const { removed } = memory.forgetAll(c.store, ctx);
        return `🧹 ${removed} memória(s) pessoal(is) apagada(s).`;
      }
      try {
        memory.forget(c.store, ctx, { id: c.args[0] });
        return "🧹 Memória apagada.";
      } catch (error) {
        if (error instanceof memory.MemoryError) return `⚠️ ${error.message}`;
        throw error;
      }
    },
  });
  add({
    name: "meunome",
    usage: "nome|apagar",
    required: true,
    description: "Define como a Quanxi chama você (ou apaga o nome salvo)",
    run: async (c) => {
      const ctx = identityContext(c);
      try {
        if (c.text.trim().toLowerCase() === "apagar") {
          ids.removeOwnName(c.store, ctx);
          return "🧹 Nome salvo apagado.";
        }
        const done = ids.setOwnName(c.store, ctx, c.text);
        return `✅ Salvo. Vou te chamar de ${done.name}.`;
      } catch (error) {
        if (error instanceof ids.IdentityError) return `⚠️ ${error.message}`;
        throw error;
      }
    },
  });
};
