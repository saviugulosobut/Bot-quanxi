"use strict";
// Ajustes por grupo: comandos sem prefixo e conversa com a Quanxi.
module.exports = (reg) => {
  const free = (name) => (reg.names.has(name) ? "tb" + name : name);
  const toggle = (name, key, label, detail) =>
    reg.add({
      name: free(name),
      category: "Jogos",
      permission: "admin",
      usage: "on|off",
      example: "off",
      description: `Liga ou desliga ${label} neste grupo`,
      run: async (c) => {
        const current = c.store.setting(c.chatId, key, "on") !== "off";
        if (!c.args.length)
          return `⚙️ ${label}: ${current ? "ligado" : "desligado"}.\n${detail}\nUse ${c.prefix}${free(name)} on ou off.`;
        const value = c.args[0].toLowerCase();
        if (c.args.length !== 1 || !["on", "off"].includes(value))
          return `Use ${c.prefix}${free(name)} on ou off.`;
        c.store.setSetting(c.chatId, key, value);
        return `⚙️ ${label}: ${value === "on" ? "ligado" : "desligado"}.`;
      },
    });
  toggle(
    "semprefixo",
    "group:noprefix",
    "comandos sem prefixo",
    "Com ele ligado, a mensagem que começa com o nome de um comando (ex.: menu, perfil, tribunal crime @pessoa) funciona sem o prefixo. Comandos de administração exigem prefixo. As ordens “Quanxi, fecha o grupo” e “Quanxi, abre o grupo” são exceções quando a conversa também está ligada.",
  );
  toggle(
    "falarquanxi",
    "group:talk",
    "a conversa com a Quanxi",
    'Chame pelo nome ("quanxi, ..."), marque o bot ou responda a uma mensagem dela. O texto é enviado ao Gemini (Google) e a memória da conversa fica só na RAM por 20 minutos.',
  );
};
