"use strict";
// Visual dos menus em português. Os detalhes de cada comando ficam no !ajuda.
const themes = {
  menufig: ["🖼️", "Manda a foto que eu faço o resto.", "nem precisa agradecer"],
  menuyt: ["🎧", "Põe uma música boa, pelo menos.", "se for ruim eu pulo"],
  menupesquisa: ["🔎", "Pergunta. Vivi tempo suficiente pra saber.", "de nada"],
  menuadmin: ["🛡️", "Quem tá incomodando? Aponta.", "eu resolvo rápido"],
  menugrupo: ["👥", "Teu grupo, tuas regras. Por enquanto.", "mantém a ordem"],
  menuamor: ["🥀", "Eu tenho quatro namoradas. E tu?", "boa sorte aí"],
  menujogos: ["🎲", "Vai perder pra mim de novo?", "não chora depois"],
  menudiv: ["🎭", "Tô entediada. Me diverte.", "tenta de novo"],
  menueco: ["💰", "Caçar demônio paga bem. Ficar parado não.", "vai trabalhar"],
  menurpg: ["🗡️", "Pega uma espada e tenta não morrer.", "volta inteiro"],
  menuzoeira: ["🤡", "Eu não me responsabilizo por nada aqui.", "is he stupid?"],
  menumedidores: ["📊", "Vamos medir o tamanho do teu problema.", "os números não mentem"],
  menuutil: ["🧰", "Coisa útil. Diferente de ti.", "brincadeira. quase"],
  menudown: ["📥", "Manda o link. Sem enrolar.", "próximo"],
  menunet: ["🌐", "A internet é pior que o inferno. Vamos.", "cuidado onde clica"],
  menuvip: ["💎", "Ah, tu é importante. Que fofo.", "só pros escolhidos"],
  menuferr: ["🔧", "Ferramenta certa, corte limpo.", "serviço feito"],
  menutexto: ["✒️", "Escreve que eu deixo bonito.", "poesia"],
  menudono: ["👑", "Às suas ordens. Só às suas.", "leal até o fim"],
  menuoutros: ["🌙", "O que não coube em lugar nenhum.", "achados e perdidos"],
};
const short = {
  forca: "adivinha ou é enforcado", quiz: "vamo ver se tu pensa",
  adivinhar: "lê minha mente", jokenpo: "eu nunca perco", dado: "testa tua sorte",
  caraoucoroa: "deixa a moeda decidir", velha: "o clássico", memoria: "lembra ou chora",
  matematica: "faz a conta", anagrama: "desembaralha", palavra: "descobre a palavra",
  stop: "pensa rápido", detetive: "acha o culpado", verdade: "sem mentir",
  desafio: "duvido tu fazer", duelo: "resolve na lâmina", batalhanaval: "afunda o outro",
  impostor: "tem um mentiroso aqui", bingo: "coisa de idoso, eu gosto",
  torneio: "só um sai campeão", tribunal: "todo mundo é culpado",
  saldo: "quanto tu tem", daily: "esmola do dia", weekly: "esmola da semana",
  work: "vai trabalhar", crime: "eu não vi nada", roubar: "mão leve",
  apostar: "perde com estilo", depositar: "guarda antes que roubem", sacar: "tira do banco",
  transferir: "manda pra alguém", loja: "gasta tudo", comprar: "leva o item",
  vender: "desapega", inventario: "tuas tralhas", perfil: "quem é tu",
  rankmoney: "os ricos do grupo", classe: "escolhe quem tu é", rpg: "tua ficha",
  missao: "vai caçar", chefe: "esse morde", atacar: "desce a lâmina",
  habilidade: "mostra o que sabe", curar: "não morre agora", defender: "aguenta firme",
  fugir: "covardia tática", campanha: "a história toda", explorar: "entra no escuro",
  equipar: "veste o aço", forjar: "faz tua arma", rankrpg: "os mais fortes",
  casar: "pede a mão", aceitar: "diz o sim", recusar: "parte um coração",
  ship: "será que dá certo?", beijar: "vai fundo", abracar: "chega perto",
  cafune: "só dessa vez", namorar: "pede logo", crush: "confessa", date: "marca o rolê",
  sticker: "imagem vira figurinha", s: "atalho da figurinha", fig: "atalho da figurinha",
  toimg: "figurinha vira imagem", play: "acha tua música", ytsearch: "procura no youtube",
  clima: "vai chover?", wiki: "resumo da wikipédia", anime: "procura um anime",
  manga: "procura um mangá", kick: "tchau", ban: "some daqui", warn: "primeiro aviso",
  mute: "silêncio", unmute: "pode falar", promote: "ganha poder", demote: "perde o poder",
  tagall: "acorda todo mundo", antilink: "sem propaganda", antiflood: "sem flood",
  welcome: "recebe os novatos", goodbye: "se despede por ti",
  ping: "vê se tô viva", quanxi: "uma foto minha, de nada", gn: "boa noite",
  ia: "fala comigo (ou só escreve: quanxi ...)",
  baixar: "manda o link que eu pego o vídeo", tocar: "diz a música que eu trago",
  avisoentrada: "me apresenta pro grupo",
  roast: "eu te humilho", azar: "hoje não é teu dia", morte: "como tu vai rodar",
  amor: "como anda o coração", alma: "vejo tua alma", ficha: "puxa a ficha",
  fofoca: "conta tudo", personalidade: "te leio em uma linha", fato: "sabia dessa?",
  conselho: "me escuta", elogio: "raro, aproveita", cantada: "aprende comigo",
  piada: "eu não vou rir", gado: "nível de gado", corno: "lamento informar", calculadora: "eu faço a conta", qrcode: "gera o código",
};
function line(registry, command, prefix) {
  const usage = command.usage ? " " + command.usage : "";
  let text = short[command.name] || command.description;
  text = short[command.name] ? text : text.split(/;|\(|\.(?=\s|$)/)[0].trim();
  if (text.length > 58) text = text.slice(0, 55).replace(/\s+\S*$/, "") + "…";
  const tags = [
    command.vip && "VIP", command.private && "conversa privada",
    command.botAdmin && "bot administrador", command.primary && "dono principal",
  ].filter(Boolean).map((tag) => ` [${tag}]`).join("");
  return `┃ ${prefix}${command.name}${usage} › ${text}${tags}`;
}
function render(name, label, blocks, prefix) {
  const [icon, opener, closer] = themes[name];
  const body = [...blocks]
    .map(([title, rows]) => `┣━━ *${title.replace(/^✧ /, "")}*\n${rows.join("\n")}`)
    .join("\n");
  return {
    intro: `╭━━〔 ${icon} *${label.toUpperCase()}* 〕━━╮\n┃ _${opener}_`,
    body: `${body}\n┃\n┃ ❓ ${prefix}ajuda comando › explica tudo\n╰━━〔 ⚔️ _${closer}_ 〕━━╯`,
  };
}
module.exports = { themes, short, line, render };
