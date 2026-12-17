"use strict";
const crypto = require("node:crypto");
const { example, notes, englishNotes } = require("../core/help");
const { categoryLabel } = require("../core/language");
const { commandDescription, commandUsage } = require("../core/english");
module.exports = function (reg) {
  const add = (d) => reg.add(d);
  add({
    name: "menu",
    category: "Geral",
    description: "Mostra as categorias",
    run: async (c) => {
      const icons = {
        menufig: "🖼️", menuyt: "🎧", menupesquisa: "🔎", menuadmin: "🛡️",
        menugrupo: "👥", menuamor: "🥀", menujogos: "🎲", menudiv: "🎭",
        menueco: "💰", menurpg: "🗡️", menuzoeira: "🤡", menumedidores: "📊",
        menuutil: "🧰", menudown: "📥", menunet: "🌐", menuvip: "💎",
        menuferr: "🔧", menutexto: "✒️", menudono: "👑", menuoutros: "🌙",
      };
      const lines = Object.entries(
        require("../core/build-registry").menuInfo,
      ).map(
        ([n, [label]]) =>
          `┃ ${icons[n] || "⚔️"} ${c.prefix}${n} — ${categoryLabel(label, c.language)}`,
      );
      const en = c.language === "en";
      const openers = en
        ? ["You called. Make it worth my time.", "Four eyes on me and you still need a menu?", "I was having a good nap. Choose."]
        : ["Me chamou? Espero que valha a pena.", "Fala logo, minhas garotas tão me esperando.", "Eu tava cochilando. Escolhe aí.", "De novo você. Tá, o que vai ser?"];
      const content = `╭━━〔 ⚔️ *QUANXI BOT* 〕━━╮
┃ _${openers[crypto.randomInt(openers.length)]}_
┣━━━━━━━━━━━━━━━
${lines.join("\n")}
┣━━━━━━━━━━━━━━━
┃ 📜 ${c.prefix}menucompleto — ${en ? "all commands" : "todos os comandos"}
┃ ❓ ${c.prefix}ajuda saldo — ${en ? "how a command works" : "como usar um comando"}
╰━━〔 🏹 _${en ? "First Devil Hunter" : "A primeira caçadora"}_ 〕━━╯${en ? "\nCommand names and some descriptions remain in Portuguese." : ""}`;
      if (c.client) {
        try {
          await c.client.sendMessage(
            c.chatId,
            require("../systems/media").asset("menu"),
            { caption: content, mediaUploadTimeoutMs: 2000 },
          );
          return;
        } catch {
          /* An unavailable upload does not hide the menu. */
        }
      }
      return content;
    },
  });
  add({
    name: "categoria",
    category: "Geral",
    usage: "nome",
    description: "Mostra comandos de uma categoria",
    run: async (c) => {
      const fold = (value) =>
        value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      const cat = reg
        .categories()
        .find(
          (x) =>
            fold(x) === fold(c.text.trim()) ||
            fold(categoryLabel(x, c.language)) === fold(c.text.trim()),
        );
      if (!cat)
        return c.language === "en"
          ? `Category not found. Use ${c.prefix}menu.`
          : `Categoria não encontrada. Use ${c.prefix}menu.`;
      const title = categoryLabel(cat, c.language).toUpperCase();
      const lines = reg.menu(cat, c.prefix, c.language).split("\n");
      const pages = [];
      let page = "";
      for (const line of lines) {
        if (page && page.length + line.length + 1 > 3400) {
          pages.push(page);
          page = "";
        }
        page += (page ? "\n" : "") + line;
      }
      if (page) pages.push(page);
      if (pages.length <= 1 || !c.message)
        return `「 ${title} 」\n${pages.join("\n")}`;
      for (const [i, part] of pages.entries())
        await c.message.reply(
          `「 ${title} ${i + 1}/${pages.length} 」\n${part}`,
        );
    },
  });
  add({
    name: "menucompleto",
    category: "Geral",
    description: "Lista todos os comandos implementados",
    run: async (c) => {
      const pages = [];
      let page = "";
      for (const category of reg.categories()) {
        for (const line of [
          "",
          "⚔️ " + categoryLabel(category, c.language),
          ...reg.menu(category, c.prefix, c.language).split("\n"),
        ]) {
          if (page.length + line.length > 3500) {
            pages.push(page);
            page = "";
          }
          page += line + "\n";
        }
      }
      if (page) pages.push(page);
      if (!c.message) return pages.join("\n");
      for (const [i, part] of pages.entries())
        await c.message.reply(
          `「 ⚔️ ${c.language === "en" ? "CATALOG" : "CATÁLOGO"} ${i + 1}/${pages.length} 」\n${part}`,
        );
    },
  });
  add({
    name: "buscarcmd",
    aliases: ["comandos"],
    category: "Geral",
    usage: "termo",
    description: "Busca comandos por nomes, aliases, categoria ou descrição",
    run: async (c) => {
      const category =
        c.language === "en" &&
        reg
          .categories()
          .find(
            (x) =>
              categoryLabel(x, "en").toLowerCase() ===
              c.text.trim().toLowerCase(),
          );
      const found = category
        ? [...reg.commands.values()]
            .filter((cmd) => cmd.category === category)
            .slice(0, 8)
        : reg.search(c.text);
      return found.length
        ? (c.language === "en" ? "⚔️ In the catalog\n" : "⚔️ No catálogo\n") +
            found.map((d) => reg.format(d, c.prefix, c.language)).join("\n")
        : c.language === "en"
          ? `Use ${c.prefix}buscarcmd followed by a term, such as “YouTube”.`
          : `Use ${c.prefix}buscarcmd seguido de um termo, como “YouTube”.`;
    },
  });
  add({
    name: "ajuda",
    category: "Geral",
    usage: "comando",
    description: "Explica a sintaxe, o exemplo e as permissões",
    run: async (c) => {
      const key = c.args[0]?.replace(c.prefix, "") || "";
      const cmd = reg.get(key);
      if (!cmd) {
        const match = reg.search(key, 4).map((d) => c.prefix + d.name);
        return c.language === "en"
          ? `⚔️ Which command? Example: ${c.prefix}ajuda saldo.${match.length ? "\nPerhaps: " + match.join(", ") : ""}`
          : `⚔️ Qual comando? Ex.: ${c.prefix}ajuda saldo.${match.length ? "\nTalvez você procure: " + match.join(", ") : ""}`;
      }
      const sample = example(cmd);
      const note = (
        c.language === "en"
          ? englishNotes[cmd.name] || notes[cmd.name]
          : notes[cmd.name]
      )?.replaceAll("{prefix}", () => c.prefix);
      const invocation = (args) =>
        `${c.prefix}${cmd.name}${args ? " " + args : ""}`;
      if (c.language === "en") {
        const permission =
          {
            dono: "owner",
            admin: "group administrator",
            grupo: "group member",
            confirmação: "confirmation",
          }[cmd.permission] || "everyone";
        return `⚔️ ${c.prefix}${cmd.name}\n${commandDescription(cmd, "en")}\nUsage: ${invocation(commandUsage(cmd, "en"))}${sample === null ? "" : "\nExample: " + invocation(sample)}\nPermission: ${cmd.vip ? "VIP" : permission}${cmd.botAdmin ? " · bot administrator" : ""}${cmd.private ? " · private chat" : ""}${cmd.primary ? " · primary owner" : ""}.\nSome descriptions and detailed notes remain in Portuguese.${note ? "\n" + note : ""}`;
      }
      return `⚔️ ${c.prefix}${cmd.name}\n${cmd.description}\nSintaxe: ${invocation(cmd.usage)}${sample === null ? "" : "\nExemplo: " + invocation(sample)}\nPermissão: ${cmd.vip ? "VIP" : cmd.permission || "todos"}${cmd.botAdmin ? " · bot administrador" : ""}${cmd.private ? " · conversa privada" : ""}${cmd.primary ? " · dono principal" : ""}.${note ? "\n" + note : ""}`;
    },
  });
  add({
    name: "ping",
    category: "Utilidades",
    description: "Verifica se o bot responde",
    run: async (c) =>
      (c.language === "en"
        ? [
            "⚔️ I'm here. The blade is still sharp.",
            "⚔️ Present. Silence answers too.",
            "⚔️ Connection active. Go on.",
          ]
        : [
            "⚔️ Tô viva. Infelizmente pros demônios.",
            "⚔️ Que foi? Achou que eu tinha morrido?",
            "⚔️ Online. Fala rápido que eu quero voltar a dormir.",
          ])[crypto.randomInt(3)],
  });
  add({
    name: "runtime",
    category: "Utilidades",
    description: "Tempo de execução",
    run: async (c) =>
      c.language === "en"
        ? `⚔️ Active for ${Math.floor(process.uptime())} seconds.`
        : `⚔️ Ativo há ${Math.floor(process.uptime())} segundos.`,
  });
  add({
    name: "sobre",
    aliases: ["botinfo", "info"],
    category: "Utilidades",
    description: "Informações do bot",
    run: async (c) =>
      c.language === "en"
        ? "⚔️ QUANXI BOT — modular WhatsApp assistant. The session is linked by pairing code."
        : "⚔️ QUANXI BOT — assistente modular para WhatsApp. A sessão é vinculada por código de pareamento.",
  });
  add({
    name: "uuid",
    category: "Utilidades",
    description: "Gera um identificador",
    run: async () => crypto.randomUUID(),
  });
  add({
    name: "hash",
    category: "Utilidades",
    usage: "texto",
    description: "Calcula SHA-256 do texto",
    required: true,
    run: async (c) => crypto.createHash("sha256").update(c.text).digest("hex"),
  });
  add({
    name: "base64",
    category: "Utilidades",
    usage: "encode|decode texto",
    description: "Codifica ou decodifica texto UTF-8",
    run: async (c) => {
      const [mode, ...parts] = c.args;
      const s = parts.join(" ");
      if (!s || !["encode", "decode"].includes(mode))
        return `Use ${c.prefix}base64 encode|decode texto`;
      if (
        mode === "decode" &&
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
          s,
        )
      )
        return "Base64 inválido.";
      return mode === "encode"
        ? Buffer.from(s).toString("base64")
        : Buffer.from(s, "base64").toString("utf8");
    },
  });
  add({
    name: "data",
    aliases: ["horario"],
    category: "Utilidades",
    description: "Mostra data e hora em UTC",
    run: async () => new Date().toISOString(),
  });
  add({
    name: "inverter",
    category: "Textos",
    usage: "texto",
    description: "Inverte caracteres",
    required: true,
    run: async (c) => Array.from(c.text).reverse().join(""),
  });
  for (const [name, mark] of [
    ["negrito", "*"],
    ["italico", "_"],
    ["riscar", "~"],
  ])
    add({
      name,
      category: "Textos",
      usage: "texto",
      description: `Formata texto com ${name}`,
      required: true,
      run: async (c) => `${mark}${c.text}${mark}`,
    });
  add({
    name: "dado",
    category: "Jogos",
    description: "Rola um dado de seis lados",
    run: async () => `🎲 ${crypto.randomInt(1, 7)}`,
  });
  add({
    name: "caraoucoroa",
    category: "Jogos",
    description: "Lança uma moeda fictícia",
    run: async () => (crypto.randomInt(2) ? "🪙 Cara." : "🪙 Coroa."),
  });
  add({
    name: "jokenpo",
    aliases: ["rps"],
    category: "Jogos",
    usage: "pedra|papel|tesoura",
    description: "Jogue contra o bot",
    run: async (c) => {
      const opts = ["pedra", "papel", "tesoura"],
        p = opts.indexOf(c.args[0]?.toLowerCase());
      if (p < 0) return `Use ${c.prefix}jokenpo pedra|papel|tesoura`;
      const b = crypto.randomInt(3);
      return `Eu escolhi ${opts[b]}. ${p === b ? "Empate." : (p - b + 3) % 3 === 1 ? "Você venceu." : "Eu venci."}`;
    },
  });
};
