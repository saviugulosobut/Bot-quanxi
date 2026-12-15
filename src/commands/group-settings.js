"use strict";
const features = new Map([
  ["medidores", "Medidores"],
  ["economia", "Economia"],
  ["rpg", "RPG"],
  ["jogos", "Jogos"],
]);
const states = new Set(["on", "off"]);
function actionLabel(action, english) {
  if (action === "mensagem removida por filtro")
    return english
      ? "older record: message removed by filter (deletion for everyone not confirmed)"
      : "registro anterior (exclusão para todos não confirmada): " + action;
  if (
    /^(kick|promote|demote|resetwarn|warn|confirmar|mute|unmute)(:|$)/.test(
      action,
    )
  )
    return english
      ? "older record (result not reported): " + action
      : "registro anterior (resultado não informado): " + action;
  if (
    english &&
    action ===
      "solicitação de exclusão por filtro (resultado para todos não confirmado)"
  )
    return "filter deletion requested (result for everyone not confirmed)";
  if (english && action.startsWith("tentativa: "))
    return "attempt: " + action.slice("tentativa: ".length);
  return action;
}
module.exports = (reg) => {
  reg.add({
    name: "configgrupo",
    category: "Grupo",
    permission: "admin",
    usage: "[prefixo|intervalo|idioma|sistema|comando] [valor]",
    description:
      "Configura somente este grupo; sem argumentos, mostra as preferências",
    run: async (c) => {
      const [option, arg, mode] = c.args;
      const english = c.language === "en";
      const save = (key, value) => {
        c.store.setSetting(c.chatId, key, value);
        return english
          ? "⚔️ Group preference saved."
          : "⚔️ Preferência salva para este grupo.";
      };
      if (!option) {
        const labels = {
          medidores: "meters",
          economia: "economy",
          rpg: "rpg",
          jogos: "games",
        };
        const systems = [...features]
          .map(
            ([name, category]) =>
              (english ? labels[name] : name) +
              ": " +
              c.store.setting(c.chatId, "feature:" + category, "on"),
          )
          .join(" · ");
        return english
          ? `⚔️ THIS GROUP\nPrefix: ${c.prefix}\nInterval: ${c.store.setting(c.chatId, "group:cooldown", "100")} ms\nLanguage: ${c.store.setting(c.chatId, "group:language", "pt")} (English translation is partial)\n${systems}\nTip: ${c.prefix}configgrupo sistema medidores off`
          : `⚔️ NESTE GRUPO\nPrefixo: ${c.prefix}\nIntervalo: ${c.store.setting(c.chatId, "group:cooldown", "100")} ms\nIdioma: ${c.store.setting(c.chatId, "group:language", "pt")} (inglês ainda parcial)\n${systems}\nDica: ${c.prefix}configgrupo sistema medidores off`;
      }
      const expected = {
        prefixo: 2,
        idioma: 2,
        intervalo: 2,
        sistema: 3,
        comando: 3,
      };
      if (
        Object.hasOwn(expected, option) &&
        c.args.length !== expected[option]
      ) {
        const examples = {
          prefixo: "prefixo ?",
          idioma: "idioma en",
          intervalo: "intervalo 1000",
          sistema: "sistema medidores off",
          comando: "comando dado off",
        };
        return `Use ${c.prefix}configgrupo ${examples[option]}.`;
      }
      if (option === "prefixo") {
        if (arg === "padrao") {
          c.store.run(
            "DELETE FROM settings WHERE scope=? AND key='group:prefix'",
            c.chatId,
          );
          return english
            ? "⚔️ Default prefix restored."
            : "⚔️ Prefixo padrão restaurado.";
        }
        if (!/^[!?.#$%&+~^;:=_-]{1,3}$/.test(arg || ""))
          return english
            ? "Choose one to three symbols, such as ? or !!. Use padrao to restore the default."
            : "Escolha de um a três símbolos, como ? ou !!. Use padrao para restaurar.";
        return save("group:prefix", arg);
      }
      if (option === "idioma") {
        if (!["pt", "en"].includes(arg))
          return english
            ? "Use idioma pt or idioma en. The English translation is partial."
            : "Use idioma pt ou idioma en. A tradução para inglês ainda é parcial.";
        c.store.setSetting(c.chatId, "group:language", arg);
        return arg === "en"
          ? "⚔️ Menu headings, router notices and some command descriptions are now in English. Some descriptions and replies remain in Portuguese."
          : "⚔️ Menus e avisos do roteador voltaram ao português.";
      }
      if (option === "intervalo") {
        if (
          !/^\d{1,5}$/.test(arg || "") ||
          Number(arg) < 100 ||
          Number(arg) > 30000
        )
          return english
            ? "Enter 100 to 30000 milliseconds."
            : "Informe 100 a 30000 milissegundos.";
        return save("group:cooldown", arg);
      }
      if (option === "sistema" && features.has(arg) && states.has(mode))
        return save("feature:" + features.get(arg), mode);
      if (option === "comando" && states.has(mode)) {
        const cmd = reg.get(arg || "");
        if (
          !cmd ||
          cmd.permission === "admin" ||
          cmd.permission === "dono" ||
          cmd.permission === "confirmação" ||
          cmd.botAdmin ||
          cmd.category === "Geral"
        )
          return english
            ? "Choose a regular command. Administration, confirmations and help remain available."
            : "Escolha um comando comum. Administração, confirmações e ajuda ficam disponíveis.";
        return save("command:" + cmd.name, mode);
      }
      return english
        ? `Use ${c.prefix}configgrupo sistema medidores off or ${c.prefix}configgrupo comando dado off.`
        : `Use ${c.prefix}configgrupo sistema medidores off ou ${c.prefix}configgrupo comando dado off.`;
    },
  });

  reg.add({
    name: "historicogrupo",
    category: "Grupo",
    permission: "admin",
    description:
      "Consulta ações recentes e filtros, sem exibir textos ou números",
    run: async (c) => {
      const rows = c.store.all(
        "SELECT action,at FROM moderation_history WHERE chat_id=? ORDER BY id DESC LIMIT 20",
        c.chatId,
      );
      const english = c.language === "en";
      return rows.length
        ? (english ? "🛡️ Local record (UTC)\n" : "🛡️ Registro local (UTC)\n") +
            rows
              .map(
                (r) =>
                  new Date(r.at).toISOString().slice(0, 16).replace("T", " ") +
                  " — " +
                  actionLabel(r.action, english),
              )
              .join("\n")
        : english
          ? "No actions recorded yet."
          : "Ainda não há ações registradas.";
    },
  });
  reg.add({
    name: "respostagrupo",
    category: "Grupo",
    permission: "admin",
    usage: "nome | texto ou nome | off",
    required: true,
    description: "Gerencia uma resposta fixa, restrita a este grupo",
    run: async (c) => {
      const english = c.language === "en";
      const [name, ...rest] = c.text.split("|");
      const key = name.trim().toLowerCase(),
        value = rest.join("|").trim();
      if (
        !/^[a-z][a-z0-9]{2,23}$/.test(key) ||
        !value ||
        value.length > 400 ||
        reg.get(key) ||
        c.store.setting("custom", key)
      )
        return english
          ? "Choose an available name and a response of up to 400 characters."
          : "Escolha um nome livre e uma resposta de até 400 caracteres.";
      if (value === "off") {
        c.store.run(
          "DELETE FROM settings WHERE scope=? AND key=?",
          c.chatId,
          "custom:" + key,
        );
        return english ? "⚔️ Response removed." : "⚔️ Resposta removida.";
      }
      const count = c.store.get(
        "SELECT COUNT(*) AS n FROM settings WHERE scope=? AND key LIKE 'custom:%'",
        c.chatId,
      ).n;
      if (count >= 30 && !c.store.setting(c.chatId, "custom:" + key))
        return english
          ? "This group already has 30 responses. Remove one to make room."
          : "Este grupo já tem 30 respostas. Remova uma para abrir espaço.";
      c.store.setSetting(c.chatId, "custom:" + key, value);
      return english
        ? `⚔️ Response registered: ${c.prefix}${key}.`
        : `⚔️ Resposta registrada: ${c.prefix}${key}.`;
    },
  });
  reg.add({
    name: "eventoeco",
    category: "Grupo",
    permission: "admin",
    usage: "on|off",
    description: "Ativa feira com desconto na loja aos fins de semana UTC",
    run: async (c) => {
      if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
        return c.language === "en" ? "Use on or off." : "Use on ou off.";
      c.store.setSetting(c.chatId, "event:economy", c.args[0]);
      return c.language === "en"
        ? "⚔️ Weekend market preference updated for this group."
        : "⚔️ Preferência da feira de fim de semana atualizada neste grupo.";
    },
  });
  reg.add({
    name: "eventoxp",
    category: "Grupo",
    permission: "admin",
    usage: "on|off",
    description:
      "Ativa XP em dobro em novas batalhas de RPG aos fins de semana (UTC)",
    run: async (c) => {
      if (c.args.length !== 1 || !["on", "off"].includes(c.args[0]))
        return c.language === "en" ? "Use on or off." : "Use on ou off.";
      c.store.setSetting(c.chatId, "event:dxp", c.args[0]);
      return c.language === "en"
        ? "⚔️ Weekend event updated for this group."
        : "⚔️ Evento de fim de semana atualizado para este grupo.";
    },
  });
};
