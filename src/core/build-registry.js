"use strict";
const { Registry } = require("./registry");
const { asset } = require("../systems/media");
const { categoryLabel } = require("./language");
const { paginate } = require("./pagination");
const { sectionFor } = require("./menu-sections");
const menus = require("./menus.json");
const style = require("./menu-style");
const modules = [
  "general",
  "economy",
  "daily-contract",
  "progression",
  "achievements",
  "market",
  "relationships",
  "social",
  "groups",
  "owner",
  "search",
  "stickers",
  "rpg",
  "dungeon",
  "missions",
  "festival",
  "birthday-gift",
  "guilds",
  "games",
  "arena",
  "story",
  "party",
  "group-quiz",
  "group-memory",
  "group-hangman",
  "group-rps",
  "group-naval",
  "group-circuit",
  "detective",
  "tribunal",
  "group-stop",
  "tournament",
  "seasons",
  "tools",
  "fun",
  "meters",
  "reminders",
  "community",
  "providers",
  "youtube",
  "group-activity",
  "group-settings",
  "group-messages",
  "reputation",
  "internet",
  "downloads",
  "sticker-extras",
  "owner-ops",
  "image-tools",
  "quanxi-extras",
  "quanxi-chat",
  "quanxi-baixar",
];
const menuInfo = {
  menufig: ["Figurinhas", "figurinhas", ["figmenu", "figurinha"]],
  menuyt: ["YouTube", "menu"],
  menupesquisa: ["Pesquisa", "vip"],
  menuadmin: ["Administração", "dono"],
  menugrupo: ["Grupo", "welcome"],
  menuamor: ["Amor", "amor"],
  menujogos: ["Jogos", "jogos"],
  menudiv: ["Diversão", "meme"],
  menueco: ["Economia", "rpg"],
  menurpg: ["RPG", "rpg"],
  menuzoeira: ["Zoeira", "pelucia"],
  menumedidores: ["Medidores", "medidores"],
  menuutil: ["Utilidades", "vip"],
  menudown: ["Downloads", "goodbye"],
  menunet: ["Internet", "perfil"],
  menuvip: ["VIP", "vip"],
  menuferr: ["Ferramentas", "jogos"],
  menutexto: ["Textos", "amor"],
  menudono: ["Dono", "dono", ["menuadminowner"]],
  menuoutros: ["Outros", "goodbye"],
};
function buildRegistry() {
  const registry = new Registry();
  for (const name of modules) require("../commands/" + name)(registry);
  for (const [name, [category, art, aliases]] of Object.entries(menuInfo))
    registry.add({
      name,
      aliases,
      category: "Geral",
      description: `Abre o menu ${category}`,
      run: async (c) => {
        const definitions = [
          ...new Set(
            (menus[name] || []).map((n) => registry.get(n)).filter(Boolean),
          ),
        ];
        if (name === "menurpg")
          definitions.push(
            ...[...registry.commands.values()].filter(
              (x) => x.category === "RPG",
            ),
          );
        const related = {
          menugrupo: [
            "avisoentrada",
            "configgrupo",
            "eventos",
            "eventoxp",
            "eventoeco",
            "eventofestival",
            "festival",
            "presenteaniversario",
            "mensagemauto",
            "respostagrupo",
            "reputacao",
            "rankreputacao",
          ],
          menuutil: [
            "meuprogresso",
            "favoritar",
            "favoritos",
            "meusrelatos",
            "apagarrelato",
            "lembretes",
            "cancelarlembrete",
            "reagendarlembrete",
          ],
          menuamor: [
            "pedidos",
            "retirarpedido",
            "convidaramizade",
            "convidarrivalidade",
            "aceitarsocial",
            "recusarsocial",
            "desfazervinculo",
            "circulo",
            "vinculos",
            "historicosocial",
          ],
          menuadmin: ["configgrupo", "historicogrupo"],
          menudono: ["limparhistorico"],
          menumedidores: ["medidores", "rankmedidor", "disputamedidor"],
          menujogos: [
            "duelo",
            "jogoatual",
            "resultadojogo",
            "aceitarduelo",
            "dueloatual",
            "jogada",
            "encerrarduelo",
            "batalhanaval",
            "entrarnaval",
            "iniciarnaval",
            "navalatual",
            "atacarnaval",
            "tabuleironaval",
            "fecharnaval",
            "circuito",
            "entrarcircuito",
            "iniciarcircuito",
            "circuitoatual",
            "acionarcircuito",
            "passarcircuito",
            "assumircircuito",
            "fecharcircuito",
            "stopgrupo",
            "entrarstop",
            "iniciarstop",
            "stopatual",
            "responderstop",
            "assumirstop",
            "finalizarstop",
            "cancelarstop",
            "stoplista",
            "quizgrupo",
            "memoriagrupo",
            "forcagrupo",
            "entrarforca",
            "iniciarforca",
            "forcaatual",
            "letraforca",
            "assumirforca",
            "passarforca",
            "fecharforca",
            "entrarmemoria",
            "iniciarmemoria",
            "memoriaatual",
            "virarcartas",
            "assumirmemoria",
            "passarmemoria",
            "fecharmemoria",
            "desafiarpedra",
            "aceitarpedra",
            "jogarpedra",
            "pedraatual",
            "fecharpedra",
            "entrarquiz",
            "iniciarquiz",
            "quizatual",
            "responderquiz",
            "assumirquiz",
            "passarquiz",
            "fecharquiz",
            "detetivegrupo",
            "entrardetetive",
            "iniciardetetive",
            "casoatual",
            "pistadetetive",
            "acusardetetive",
            "assumirdetetive",
            "passardetetive",
            "fechardetetive",
            "tribunal",
            "entrartribunal",
            "iniciartribunal",
            "tribunalatual",
            "falatribunal",
            "assumirtribunal",
            "passartribunal",
            "votartribunal",
            "finalizartribunal",
            "fechartribunal",
            "bingo",
            "impostor",
            "salajogo",
            "entrarjogo",
            "iniciarjogo",
            "papeljogo",
            "votar",
            "cartela",
            "assumirbingo",
            "assumirimpostor",
            "finalizarimpostor",
            "sortearnumero",
            "bingar",
            "fecharjogo",
            "temporada",
            "ranktemporada",
            "torneio",
            "entrartorneio",
            "iniciartorneio",
            "torneioatual",
            "jogartorneio",
            "desistirtorneio",
            "assumirtorneio",
            "passartorneio",
            "fechartorneio",
          ],
          menudown: ["baixar", "tocar"],
          menudiv: [
            "ia",
            "quanxi",
            "gn",
            "historia",
            "historias",
            "finalhistoria",
            "confissao",
            "simular",
            "batalha",
            "quemvenceria",
            "julgamento",
            "sobreviver",
            "detector",
          ],
          menueco: [
            "contrato",
            "respondercontrato",
            "festival",
            "coletarfestival",
            "presenteaniversario",
            "extrato",
            "limparextrato",
            "presentear",
            "abrir",
            "colecao",
            "conquistas",
            "resgatarconquista",
            "titulo",
            "mercado",
            "custodiamercado",
            "historicomercado",
            "anunciar",
            "leiloar",
            "comprarmercado",
            "lance",
            "cancelaranuncio",
            "empregos",
            "emprego",
            "patrimonio",
            "investir",
            "resgatar",
          ],
        };
        definitions.push(
          ...(related[name] || [])
            .map((key) => registry.get(key))
            .filter(Boolean),
        );
        const selected = [...new Set(definitions)];
        const english = c.language === "en";
        const blocks = new Map();
        for (const command of selected) {
          const title =
            command.permission === "dono"
              ? english
                ? "🔐 Owner"
                : "🔐 Proprietário"
              : command.permission === "admin" || command.botAdmin
                ? english
                  ? "🛡️ Administration"
                  : "🛡️ Administração"
                : sectionFor(name, command.name, c.language) ||
                  (english ? "✧ Commands" : "✧ Comandos");
          if (!blocks.has(title)) blocks.set(title, []);
          blocks
            .get(title)
            .push(
              english
                ? registry.format(command, c.prefix, c.language)
                : style.line(registry, command, c.prefix),
            );
        }
        const tips = {
          menumedidores: `Nenhum laudo: cada resultado é sorteado. Explore com ${c.prefix}medidores.`,
          menuadmin:
            "Confira a função do bot e confirme as ações que alteram o grupo.",
          menuamor: "Relacionamentos são fictícios e exigem aceitação.",
          menuyt:
            "As buscas usam a API do YouTube. Downloads dependem da plataforma.",
          menugrupo:
            "As preferências administrativas são individuais por grupo.",
        };
        const englishTips = {
          menumedidores: `Results are fictional and random. Explore with ${c.prefix}medidores.`,
          menuadmin:
            "Check the bot's role and confirm actions that change the group.",
          menuamor: "Relationships are fictional and require consent.",
          menuyt:
            "Search uses the YouTube API. Downloads depend on the platform.",
          menugrupo:
            "Administrative preferences are stored separately for each group.",
        };
        const intro = english
          ? englishTips[name] ||
            `Choose your next action from ${categoryLabel(category, "en").toLowerCase()}.`
          : tips[name] ||
            `Abra o arquivo de ${category.toLowerCase()} e escolha sua próxima ação.`;
        const styled = english
          ? null
          : style.render(name, category, blocks, c.prefix);
        const content = styled
          ? styled.intro + "\n" + styled.body
          : `「 ⚔️ ${categoryLabel(category, c.language).toUpperCase()} 」\n${intro}\n${english ? "Some descriptions and replies remain in Portuguese.\n" : ""}━━━━━━━━━━━━━━━━━━\n${[...blocks].map(([title, rows]) => title + "\n" + rows.join("\n")).join("\n\n")}\n━━━━━━━━━━━━━━━━━━\n${english ? "Tip" : "Dica"}: ${c.prefix}ajuda ${selected[0]?.name || "menu"}\n${english ? "_The fog waits._" : "_🏹 Escolhe logo. Eu não repito._"}`;
        if (art && c.client) {
          const caption =
            content.length <= 1024
              ? content
              : styled
                ? styled.intro
                : `「 ⚔️ ${categoryLabel(category, c.language).toUpperCase()} 」\n${intro}`;
          try {
            await c.client.sendMessage(c.chatId, asset(art), {
              caption,
              mediaUploadTimeoutMs: 2000,
            });
            if (caption === content) return;
          } catch {
            /* The text menu remains available if the image fails. */
          }
        }
        const pages = paginate(content);
        if (c.message && pages.length > 1) {
          for (const [i, page] of pages.entries())
            await c.message.reply(
              `「 ⚔️ ${english ? "PAGE" : "PÁGINA"} ${i + 1}/${pages.length} 」\n${page}`,
            );
          return;
        }
        return content;
      },
    });
  return registry;
}
module.exports = { buildRegistry, menuInfo };
