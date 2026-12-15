"use strict";
const naval = require("../systems/group-naval");
const { rethrowUnexpected } = require("../core/rule-error");
const { reply, rethrowReply } = require("../core/reply");
const { publicGroupMembers } = require("../core/privacy");
const englishErrors = Object.freeze({
  "já há uma batalha naval aberta neste grupo":
    "a naval battle is already open in this group",
  "não foi possível criar um código de partida": "could not create a game code",
  "não há inscrição aberta": "registration is not open",
  "você já está inscrito": "you have already joined",
  "a sala está cheia": "the room is full",
  "não há batalha naval aguardando": "no naval battle is waiting to start",
  "apenas quem abriu pode iniciar": "only the host can start",
  "são necessárias duas pessoas": "two players are required",
  "não há batalha naval ativa neste grupo":
    "there is no active naval battle in this group",
  "código inválido": "invalid code",
  "partida não encontrada ou expirada": "the game was not found or has expired",
  "você não participa desta partida": "you are not a participant in this game",
  "a partida não está em andamento": "the game is not in progress",
  "escolha uma coordenada de A1 a E5": "choose a coordinate from A1 to E5",
  "não há batalha naval em andamento": "there is no naval battle in progress",
  "aguarde seu turno": "wait for your turn",
  "esta coordenada já foi atacada por você":
    "you already attacked this coordinate",
  "apenas participantes podem encerrar a partida":
    "only participants can close the game",
});

function coordinate(index) {
  return String.fromCharCode(65 + Math.floor(index / 5)) + ((index % 5) + 1);
}
function shotGrid(shots) {
  return Array.from(
    { length: 5 },
    (_, row) =>
      `${String.fromCharCode(65 + row)} ${shots
        .slice(row * 5, row * 5 + 5)
        .map((shot) => (shot === "hit" ? "X" : shot === "miss" ? "O" : "·"))
        .join(" ")}`,
  ).join("\n");
}
module.exports = (registry) => {
  const add = (d) =>
    registry.add({ category: "Jogos", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (error) {
      rethrowReply(error);
      rethrowUnexpected(error);
      if (c.language === "en")
        return `⚓ ${englishErrors[error.message] || "this action is unavailable"}.`;
      return `⚓ ${error.message}.`;
    }
  };
  async function show(c, state) {
    const english = c.language === "en";
    if (state.joining)
      return english
        ? `⚓ NAVAL BATTLE · ${state.count}/2 players. Join with ${c.prefix}entrarnaval; the host starts with ${c.prefix}iniciarnaval.`
        : `⚓ BATALHA NAVAL · ${state.count}/2 participantes. Entre com ${c.prefix}entrarnaval; quem abriu inicia com ${c.prefix}iniciarnaval.`;
    const people = (await publicGroupMembers(c, state.players)).map(
      (person, i) =>
        person.mention
          ? person
          : { ...person, label: `${english ? "Player" : "Jogador"} ${i + 1}` },
    );
    const last = state.last
      ? english
        ? `\nLast attack: ${state.last.coordinate} — ${state.last.hit ? "hit" : "miss"}.`
        : `\nÚltimo ataque: ${state.last.coordinate} — ${state.last.hit ? "acertou" : "água"}.`
      : "";
    const boards = people
      .map(
        (p, i) =>
          `${english ? "Attacks by" : "Ataques de"} ${p.label}:\n  1 2 3 4 5\n${shotGrid(state.shots[i])}`,
      )
      .join("\n");
    let end;
    if (state.done) {
      const winner = people[state.players.indexOf(state.winner)];
      end = english
        ? `🏆 ${winner.label} found all three ships and earned 3 points. The result is available for 20 minutes or until another round.`
        : `🏆 ${winner.label} encontrou os três navios e recebeu 3 pontos. O resultado fica disponível por 20 minutos ou até outra rodada.`;
    } else {
      const player = people[state.players.indexOf(state.player)];
      const privatePrefix = c.store.setting("global", "prefix", "!");
      end = english
        ? `Turn: ${player.label}. Use ${c.prefix}atacarnaval A1.\nEach player can check their own ships privately: ${privatePrefix}tabuleironaval ${state.code}.`
        : `Turno: ${player.label}. Use ${c.prefix}atacarnaval A1.\nCada participante consulta seus próprios navios no privado: ${privatePrefix}tabuleironaval ${state.code}.`;
    }
    await reply(
      c.message,
      `${english ? "⚓ NAVAL BATTLE · X hit, O miss, · not attacked" : "⚓ BATALHA NAVAL · X acerto, O água, · não atacado"}\n${boards}${last}\n${end}`,
      undefined,
      { mentions: [] },
    );
  }
  add({
    name: "batalhanaval",
    description: "Abre batalha naval por turnos para duas pessoas",
    run: wrap(async (c) => {
      naval.open(c.store, c.chatId, c.actor);
      if (c.language === "en")
        return `⚓ Room open. Another player can use ${c.prefix}entrarnaval; the host starts with ${c.prefix}iniciarnaval. The game expires after 20 minutes of inactivity.`;
      return `⚓ Sala aberta. Outra pessoa pode usar ${c.prefix}entrarnaval; quem abriu usa ${c.prefix}iniciarnaval. A sessão expira após 20 minutos de inatividade.`;
    }),
  });
  add({
    name: "entrarnaval",
    description: "Entra voluntariamente na batalha naval",
    run: wrap(async (c) => {
      const count = naval.join(c.store, c.chatId, c.actor);
      return c.language === "en"
        ? `⚓ Joined: ${count}/2 players.`
        : `⚓ Entrada confirmada: ${count}/2 participantes.`;
    }),
  });
  add({
    name: "iniciarnaval",
    description: "Quem abriu inicia e sorteia os navios",
    run: wrap(async (c) => show(c, naval.start(c.store, c.chatId, c.actor))),
  });
  add({
    name: "navalatual",
    description: "Mostra ataques, turno ou resultado recente da batalha naval",
    run: wrap(async (c) => show(c, naval.status(c.store, c.chatId))),
  });
  add({
    name: "atacarnaval",
    usage: "A1 a E5",
    required: true,
    description: "Ataca uma coordenada no seu turno",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}atacarnaval A1.`;
      return show(c, naval.attack(c.store, c.chatId, c.actor, c.args[0]));
    }),
  });
  add({
    name: "fecharnaval",
    description: "Participante cancela a batalha ou remove o resultado",
    run: wrap(async (c) => {
      const finished = naval.close(c.store, c.chatId, c.actor);
      if (c.language === "en")
        return finished
          ? "⚓ Result removed; earned points remain."
          : "⚓ Battle closed without points.";
      return finished
        ? "⚓ Resultado removido; os pontos conquistados permanecem."
        : "⚓ Batalha encerrada sem pontuação.";
    }),
  });
  registry.add({
    name: "tabuleironaval",
    category: "Jogos",
    private: true,
    required: true,
    usage: "código",
    description: "Mostra seus navios apenas no privado",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}tabuleironaval código.`;
      const board = naval.privateBoard(c.store, c.actor, c.args[0]);
      if (c.store.setting(board.group, "group:language", "pt") === "en")
        return `⚓ YOUR PRIVATE BOARD\nShips: ${board.ships.map(coordinate).sort().join(", ")}\nAttacks received — X hit, O miss:\n  1 2 3 4 5\n${shotGrid(board.incoming)}`;
      return `⚓ SEU TABULEIRO PRIVADO\nNavios: ${board.ships.map(coordinate).sort().join(", ")}\nAtaques recebidos — X acerto, O água:\n  1 2 3 4 5\n${shotGrid(board.incoming)}`;
    }),
  });
};
