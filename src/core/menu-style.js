"use strict";
// Visual dos menus: molduras, saudação, grupos no menu principal, frases de
// abertura por categoria e rodapé de navegação. Só monta texto; os comandos
// continuam vindo do registro.
const { categoryIcon, categoryLabel } = require("./language");

const LINE = "━━━━━━━━━━━━━━━━━━";
const CAPTION_LIMIT = 1024;

// Agrupamento do menu principal (nomes dos comandos de menu).
const GROUPS = [
  [
    ["🤖 Inteligência artificial", "🤖 Artificial intelligence"],
    ["menuia"],
  ],
  [
    ["✨ Diversão e social", "✨ Fun and social"],
    ["menujogos", "menudiv", "menuzoeira", "menumedidores", "menuamor"],
  ],
  [
    ["💰 Economia e aventura", "💰 Economy and adventure"],
    ["menueco", "menurpg", "menuvip"],
  ],
  [
    ["🧰 Ferramentas", "🧰 Tools"],
    [
      "menufig",
      "menuyt",
      "menudown",
      "menupesquisa",
      "menunet",
      "menuferr",
      "menutexto",
      "menuutil",
    ],
  ],
  [
    ["🛡️ Comunidade", "🛡️ Community"],
    ["menugrupo", "menuadmin"],
  ],
  [
    ["📦 Mais", "📦 More"],
    ["menudono", "menuoutros"],
  ],
];

// Frase de abertura de cada menu: [português, inglês].
const TAGLINES = {
  menuia: [
    "Converse com a Quanxi, guarde memórias e peça tudo em linguagem natural.",
    "Talk to Quanxi, keep memories and ask for anything in plain language.",
  ],
  menufig: [
    "Transforme imagens, vídeos e texto em figurinhas.",
    "Turn images, videos and text into stickers.",
  ],
  menuyt: [
    "Busque e baixe áudio e vídeo sem sair do chat.",
    "Search and download audio and video without leaving the chat.",
  ],
  menupesquisa: [
    "Pergunte ao mundo: wiki, clima, notícias, filmes e mais.",
    "Ask the world: wiki, weather, news, movies and more.",
  ],
  menuadmin: [
    "Moderação do grupo. Use com calma: a lâmina corta dos dois lados.",
    "Group moderation. Use it carefully: the blade cuts both ways.",
  ],
  menugrupo: [
    "Cuide da casa: boas-vindas, enquetes, sorteios e atividade.",
    "Look after the group: welcomes, polls, raffles and activity.",
  ],
  menuamor: [
    "Casais, crushes e flertes, sempre com consentimento.",
    "Couples, crushes and flirting, always with consent.",
  ],
  menujogos: [
    "Duelos, quizzes e mesas em grupo. Quem leva a vitória hoje?",
    "Duels, quizzes and group tables. Who takes the win today?",
  ],
  menudiv: [
    "Diversão pura: perfis, rankings, frases e histórias.",
    "Pure fun: profiles, rankings, quotes and stories.",
  ],
  menueco: [
    "Lâminas, loja, mercado e golpes de sorte.",
    "Blades, shop, market and lucky breaks.",
  ],
  menurpg: [
    "Classes, combates, masmorras e guildas na névoa.",
    "Classes, combat, dungeons and guilds in the fog.",
  ],
  menuzoeira: [
    "Zoeira liberada. Leve na esportiva.",
    "Banter unlocked. Take it in good humor.",
  ],
  menumedidores: [
    "Medidores sorteados: sem laudos, só risada.",
    "Random meters: no verdicts, just laughs.",
  ],
  menuutil: [
    "Lembretes, QR code, calculadora e outros quebra-galhos.",
    "Reminders, QR codes, calculator and other handy tools.",
  ],
  menudown: [
    "Downloads com yt-dlp e links oficiais.",
    "Downloads with yt-dlp and official links.",
  ],
  menunet: [
    "IP, DNS, whois e consultas de rede.",
    "IP, DNS, whois and network lookups.",
  ],
  menuvip: [
    "Benefícios e temas para quem apoia a caçada.",
    "Perks and themes for those who back the hunt.",
  ],
  menuferr: [
    "Ferramentas de dev e imagem: JSON, regex, OCR e mais.",
    "Dev and image tools: JSON, regex, OCR and more.",
  ],
  menutexto: [
    "Letras estilizadas, ASCII e truques de texto.",
    "Fancy letters, ASCII and text tricks.",
  ],
  menudono: [
    "Painel restrito ao proprietário.",
    "Owner-only control panel.",
  ],
  menuoutros: [
    "Regras, privacidade, suporte e créditos.",
    "Rules, privacy, support and credits.",
  ],
};

function hourInSaoPaulo(date) {
  const hour = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hourCycle: "h23",
    timeZone: "America/Sao_Paulo",
  })
    .formatToParts(date)
    .find((part) => part.type === "hour")?.value;
  return Number(hour);
}

function greeting(language, date = new Date()) {
  const hour = hourInSaoPaulo(date);
  const english = language === "en";
  if (hour >= 5 && hour < 12)
    return english
      ? "☀️ Good morning. The hunt starts early."
      : "☀️ Bom dia. A caçada começa cedo.";
  if (hour >= 12 && hour < 18)
    return english
      ? "🌤️ Good afternoon. Pick your next move."
      : "🌤️ Boa tarde. Escolha seu próximo passo.";
  return english
    ? "🌙 Good evening. The fog is listening."
    : "🌙 Boa noite. A névoa está ouvindo.";
}

function uptime(seconds, language) {
  const minutes = Math.floor(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (days || hours) parts.push(`${hours}h`);
  parts.push(`${rest}min`);
  return (language === "en" ? "up " : "no ar há ") + parts.join(" ");
}

function frame(title, subtitle) {
  return `╭━━「 ${title} 」━━╮\n${subtitle ? subtitle + "\n" : ""}╰${LINE}╯`;
}

// Menu principal. Tenta versões cada vez mais curtas até caber na legenda da imagem.
function mainMenu({
  prefix,
  language = "pt",
  info,
  commandCount = 0,
  talk = false,
  now = new Date(),
  seconds = process.uptime(),
}) {
  const english = language === "en";
  const i = english ? 1 : 0;
  const header = frame(
    "⚔️ QUANXI BOT",
    `${greeting(language, now)}\n⏱️ ${uptime(seconds, language)} · 📚 ${commandCount} ${english ? "commands" : "comandos"}`,
  );
  const sections = GROUPS.map(([title, names]) => {
    const rows = names
      .filter((name) => info[name])
      .map(
        (name) =>
          `${categoryIcon(info[name][0])} ${prefix}${name} — ${categoryLabel(info[name][0], language)}`,
      );
    return rows.length ? `${title[i]}\n${rows.join("\n")}` : "";
  }).filter(Boolean);
  const links = english
    ? `📚 ${prefix}menucompleto · 🔎 ${prefix}buscarcmd term · ❓ ${prefix}ajuda command`
    : `📚 ${prefix}menucompleto · 🔎 ${prefix}buscarcmd termo · ❓ ${prefix}ajuda comando`;
  const chat = talk
    ? english
      ? '💬 Talk to me: "quanxi, ..." or tag me.'
      : '💬 Fale comigo: "quanxi, ..." ou me marque.'
    : "";
  const note = english
    ? "Command names and some descriptions remain in Portuguese."
    : "";
  const quote = english
    ? "_Strength does not need to be loud._"
    : "_A força não precisa fazer barulho._";
  const body = sections.join("\n\n");
  const variants = [
    [header, body, [links, chat, note, quote].filter(Boolean).join("\n")],
    [header, body, [links, chat].filter(Boolean).join("\n")],
    [header, body, links],
    [header, body],
  ];
  const texts = variants.map((parts) => parts.join(`\n${LINE}\n`));
  return texts.find((text) => text.length <= CAPTION_LIMIT) || texts.at(-1);
}

// Menu de uma categoria. Devolve a abertura (`head`) e o corpo, para que a
// abertura possa virar legenda da imagem e o corpo seguir em páginas.
function categoryMenu({
  name,
  category,
  language = "pt",
  prefix,
  blocks,
  count,
  note,
  example,
}) {
  const english = language === "en";
  const i = english ? 1 : 0;
  const icon = categoryIcon(category);
  const title = categoryLabel(category, language).toUpperCase();
  const tagline = TAGLINES[name]?.[i];
  const head = frame(`⚔️ ${icon} ${title}`, tagline);
  const sections =
    (english ? "ℹ️ Some descriptions and replies remain in Portuguese.\n\n" : "") +
    [...blocks]
      .map(([sectionTitle, rows]) => `${sectionTitle}\n${rows.join("\n")}`)
      .join("\n\n");
  const footer = [
    `${LINE}`,
    `💡 ${english ? "Tip" : "Dica"}: ${prefix}ajuda ${example || "menu"} · ↩️ ${prefix}menu`,
    note ? `ℹ️ ${note}` : "",
    english ? "_The fog waits._" : "_A névoa espera._",
  ]
    .filter(Boolean)
    .join("\n");
  const summary = english
    ? `📚 ${count} commands`
    : `📚 ${count} comandos`;
  return {
    icon,
    title,
    head,
    summary,
    body: `${sections}\n${footer}`,
    full: `${head}\n${summary}\n${LINE}\n${sections}\n${footer}`,
  };
}

module.exports = {
  mainMenu,
  categoryMenu,
  greeting,
  uptime,
  frame,
  LINE,
  CAPTION_LIMIT,
};
