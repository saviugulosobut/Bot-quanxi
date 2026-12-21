"use strict";
const { Registry } = require("./registry");
const { asset } = require("../systems/media");
const { categoryLabel } = require("./language");
const { categoryMenu } = require("./menu-style");
const { paginate } = require("./pagination");
const { sectionFor } = require("./menu-sections");
const menus = require("./menus.json");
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
  "roulette",
  "group-activity",
  "group-settings",
  "group-messages",
  "reputation",
  "internet",
  "downloads",
  "ytdlp",
  "ai-memory",
  "sticker-extras",
  "owner-ops",
  "image-tools",
];
const menuInfo = {
  menuia: ["Inteligência artificial", "menu"],
  menufig: ["Figurinhas", "figurinhas", ["figmenu", "figurinha"]],
  menuyt: ["YouTube", "menu"],
  menupesquisa: ["Pesquisa", "perfil"],
  menuadmin: ["Administração", "dono"],
  menugrupo: ["Grupo", "welcome"],
  menuamor: ["Amor", "welcome"],
  menujogos: ["Jogos", "jogos"],
  menudiv: ["Diversão", "figurinhas"],
  menueco: ["Economia", "medidores"],
  menurpg: ["RPG", "rpg"],
  menuzoeira: ["Zoeira", "figurinhas"],
  menumedidores: ["Medidores", "medidores"],
  menuutil: ["Utilidades", "menu"],
  menudown: ["Downloads", "menu"],
  menunet: ["Internet", "menu"],
  menuvip: ["VIP", "perfil"],
  menuferr: ["Ferramentas", "dono"],
  menutexto: ["Textos", "perfil"],
  menudono: ["Dono", "dono", ["menuadminowner"]],
  menuoutros: ["Outros", "menu"],
};
// Frases que o menu de IA mostra como exemplos de pedido em linguagem natural.
const NATURAL = {
  pt: [
    '• quanxi, salve meu nome como Denji',
    '• quanxi, lembre que eu gosto de café sem açúcar',
    '• quanxi, esqueça tudo sobre mim',
    '• quanxi, pesquise o resultado do jogo de ontem',
    '• quanxi, quantas pessoas tem no grupo? · quem são os admins?',
    '🔐 Dono: defina o nome de @pessoa como joaotwink',
    '🔐 Dono: bane o joaotwink · promova o Denji · mude o nome do grupo para Família · feche o grupo',
    '⚠️ Banir, promover e rebaixar pedem que o dono responda "confirmar" em até 60 segundos.',
  ],
  en: [
    '• quanxi, save my name as Denji',
    '• quanxi, remember that I like coffee without sugar',
    '• quanxi, forget everything about me',
    "• quanxi, search for yesterday's match result",
    '• quanxi, how many people are in the group? · who are the admins?',
    '🔐 Owner: set the name of @person to joaotwink',
    '🔐 Owner: ban joaotwink · promote Denji · rename the group to Family · close the group',
    '⚠️ Ban, promote and demote need the owner to reply "confirmar" within 60 seconds.',
  ],
};
function buildRegistry() {
  const registry = new Registry();
  for (const name of modules) require("../commands/" + name)(registry);
  // Extensions choose alternate names after the built-in catalog is complete.
  require("../commands/ai-tribunal")(registry);
  require("../commands/conversa")(registry);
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
          menuia: [
            "conversa",
            "falarquanxi",
            "meunome",
            "memorias",
            "esquecer",
            "tribunal",
            "menutribunal",
          ],
          menuyt: ["ytaudio", "ytvideo", "ytinfo"],
          menudown: ["ytaudio", "ytvideo", "ytinfo"],
          menugrupo: [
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
          menuadmin: [
            "configgrupo",
            "historicogrupo",
            "semprefixo",
            "falarquanxi",
          ],
          menudono: ["limparhistorico", "ytdoctor"],
          menumedidores: ["medidores", "rankmedidor", "disputamedidor"],
          menujogos: [
            "roleta",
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
            "menutribunal",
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
          menudiv: [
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
              registry.format(command, c.prefix, c.language, {
                aliases: false,
              }),
            );
        }
        if (name === "menuia")
          blocks.set(
            english
              ? '💬 In plain language (start with "quanxi,")'
              : '💬 Em linguagem natural (comece com "quanxi,")',
            english ? NATURAL.en : NATURAL.pt,
          );
        const tips = {
          menumedidores: `Nenhum laudo: cada resultado é sorteado. Explore com ${c.prefix}medidores.`,
          menuadmin:
            "Confira a função do bot e confirme as ações que alteram o grupo.",
          menuamor: "Relacionamentos exigem aceitação de quem recebe o pedido.",
          menuyt:
            "Buscas usam o yt-dlp. Downloads dependem do que a plataforma libera.",
          menudown:
            "Downloads usam o yt-dlp e dependem do que a plataforma libera.",
          menugrupo:
            "As preferências administrativas são individuais por grupo.",
          menuia:
            "Nomes e memórias são seus: você pode apagar tudo quando quiser. Pesquisa na web só funciona se o dono configurar um provedor.",
        };
        const englishTips = {
          menumedidores: `Results are random. Explore with ${c.prefix}medidores.`,
          menuadmin:
            "Check the bot's role and confirm actions that change the group.",
          menuamor: "Relationships require the recipient's acceptance.",
          menuyt:
            "Search uses yt-dlp. Downloads depend on what the platform allows.",
          menudown:
            "Downloads use yt-dlp and depend on what the platform allows.",
          menugrupo:
            "Administrative preferences are stored separately for each group.",
          menuia:
            "Names and memories are yours: you can erase everything any time. Web search only works if the owner configures a provider.",
        };
        const menu = categoryMenu({
          name,
          category,
          language: c.language,
          prefix: c.prefix,
          blocks,
          count: selected.length,
          note: (english ? englishTips : tips)[name],
          example: selected[0]?.name,
        });
        // A legenda da imagem leva a abertura; o corpo segue em páginas.
        let sentArt = false,
          caption = "";
        if (art && c.client) {
          caption =
            menu.full.length <= 1024
              ? menu.full
              : `${menu.head}\n${menu.summary} ↓`;
          try {
            await c.client.sendMessage(c.chatId, asset(art), {
              caption,
              mediaUploadTimeoutMs: 6000,
            });
            sentArt = true;
          } catch {
            /* The text menu remains available if the image fails. */
          }
        }
        if (sentArt) {
          if (caption === menu.full) return;
          const rest = paginate(menu.body);
          if (!c.message) return menu.body;
          for (const [i, page] of rest.entries())
            await c.message.reply(
              `「 ${menu.icon} ${menu.title} · ${i + 1}/${rest.length} 」\n${page}`,
            );
          return;
        }
        const pages = paginate(menu.full);
        if (c.message && pages.length > 1) {
          for (const [i, page] of pages.entries())
            await c.message.reply(
              `「 ${menu.icon} ${menu.title} · ${i + 1}/${pages.length} 」\n${page}`,
            );
          return;
        }
        return menu.full;
      },
    });
  return registry;
}
module.exports = { buildRegistry, menuInfo };
