"use strict";

// These labels only organize registered commands; they never add commands.
const sections = {
  menujogos: [
    [
      "Jogos individuais",
      "Solo games",
      "forca quiz adivinhar jokenpo dado caraoucoroa velha memoria matematica anagrama palavra stop detetive verdade desafio responder cancelarjogo jogoatual resultadojogo",
    ],
    ["Duelos", "Duels", "duelo aceitarduelo dueloatual jogada encerrarduelo"],
    ["Roleta-russa", "Russian roulette", "roleta"],
    [
      "Batalha naval",
      "Naval battle",
      "batalhanaval entrarnaval iniciarnaval navalatual atacarnaval tabuleironaval fecharnaval",
    ],
    [
      "Circuito das lanternas",
      "Lantern circuit",
      "circuito entrarcircuito iniciarcircuito circuitoatual acionarcircuito passarcircuito assumircircuito fecharcircuito",
    ],
    [
      "Stop em grupo",
      "Group Stop",
      "stopgrupo entrarstop iniciarstop stopatual responderstop assumirstop finalizarstop cancelarstop stoplista",
    ],
    [
      "Quiz em grupo",
      "Group quiz",
      "quizgrupo entrarquiz iniciarquiz quizatual responderquiz assumirquiz passarquiz fecharquiz",
    ],
    [
      "Memória em grupo",
      "Group memory",
      "memoriagrupo entrarmemoria iniciarmemoria memoriaatual virarcartas assumirmemoria passarmemoria fecharmemoria",
    ],
    [
      "Forca em grupo",
      "Group hangman",
      "forcagrupo entrarforca iniciarforca forcaatual letraforca assumirforca passarforca fecharforca",
    ],
    [
      "Jokenpô privado",
      "Private rock paper scissors",
      "desafiarpedra aceitarpedra jogarpedra pedraatual fecharpedra",
    ],
    [
      "Investigação coletiva",
      "Group investigation",
      "detetivegrupo entrardetetive iniciardetetive casoatual pistadetetive acusardetetive assumirdetetive passardetetive fechardetetive",
    ],
    [
      "Tribunal fictício",
      "Fictional tribunal",
      "tribunal entrartribunal iniciartribunal tribunalatual falatribunal assumirtribunal passartribunal votartribunal finalizartribunal fechartribunal",
    ],
    [
      "Bingo e impostor",
      "Bingo and impostor",
      "bingo impostor salajogo entrarjogo iniciarjogo papeljogo votar finalizarimpostor cartela assumirbingo assumirimpostor sortearnumero bingar fecharjogo",
    ],
    [
      "Torneios e temporadas",
      "Tournaments and seasons",
      "temporada ranktemporada torneio entrartorneio iniciartorneio torneioatual jogartorneio desistirtorneio assumirtorneio passartorneio fechartorneio",
    ],
  ],
  menueco: [
    [
      "Carteira e banco",
      "Wallet and bank",
      "saldo depositar sacar transferir patrimonio extrato limparextrato rankmoney perfil investir resgatar",
    ],
    [
      "Trabalho e recompensas",
      "Work and rewards",
      "daily weekly work empregos emprego crime roubar apostar festival coletarfestival presenteaniversario contrato respondercontrato",
    ],
    [
      "Loja e coleção",
      "Shop and collection",
      "loja comprar vender inventario presentear abrir colecao conquistas resgatarconquista titulo",
    ],
    [
      "Mercado e leilões",
      "Market and auctions",
      "mercado custodiamercado historicomercado anunciar leiloar comprarmercado lance cancelaranuncio",
    ],
  ],
  menurpg: [
    [
      "Ficha e equipamentos",
      "Character and equipment",
      "classe classes rpg origem origens equipar receitas forjar rankrpg",
    ],
    [
      "Combate",
      "Combat",
      "missao chefe atacar habilidade talento curar defender foco antidoto combate ultimocombate fugir",
    ],
    [
      "Campanha e masmorra",
      "Campaign and dungeon",
      "campanha explorar masmorra iniciarmasmorra masmorraacao sairmasmorra missoes coletarmissao",
    ],
    [
      "Guildas e expedições",
      "Guilds and expeditions",
      "criarcla cla convidarcla aceitarcla convitescla retirarconvitecla recusarcla saircla lidercla doarcla sacarcla expedicao entraexpedicao iniciaexpedicao expedicaoatual passarexpedicao turno fecharexpedicao historicoexpedicao extratocla",
    ],
  ],
};

const byMenu = Object.fromEntries(
  Object.entries(sections).map(([menu, groups]) => [
    menu,
    new Map(
      groups.flatMap(([pt, en, names]) =>
        names.split(" ").map((name) => [name, { pt, en }]),
      ),
    ),
  ]),
);
function sectionFor(menu, command, language) {
  const groups = byMenu[menu];
  if (!groups) return null;
  const label = groups.get(command);
  return `✧ ${label ? label[language === "en" ? "en" : "pt"] : language === "en" ? "Other commands" : "Outros comandos"}`;
}
module.exports = { sectionFor };
