"use strict";
const { randomInt } = require("node:crypto");
const { Resvg } = require("@resvg/resvg-js");
const { MessageMedia } = require("../core/whatsapp-values");
const {
  convert,
  stickerConvert,
  quotedMedia,
  textSvg,
  asset,
} = require("../systems/media");
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Figurinhas", ...d });
  const send = (c, media, name = "Quanxi", author = "QUANXI BOT") =>
    c.client.sendMessage(c.chatId, media, {
      sendMediaAsSticker: true,
      stickerName: name,
      stickerAuthor: author,
    });
  for (const name of ["ttp", "attp", "emojimix"])
    add({
      name,
      usage: "texto ou emojis",
      description:
        name === "attp"
          ? "Cria figurinha de texto com animação de brilho"
          : "Cria figurinha de texto ou dos emojis fornecidos",
      required: true,
      run: async (c) => {
        const svg = textSvg(c.text.slice(0, 52), name === "attp");
        const png = new Resvg(svg).render().asPng();
        if (name === "attp") {
          const webp = await convert(png, "webp", {
            filter:
              "loop=loop=15:size=1:start=0,eq=brightness='0.10*sin(2*PI*t)':eval=frame",
            animated: true,
          });
          await send(
            c,
            new MessageMedia(
              "image/webp",
              webp.toString("base64"),
              "texto.webp",
            ),
          );
          return;
        }
        await send(
          c,
          new MessageMedia("image/png", png.toString("base64"), "texto.png"),
        );
      },
    });
  const art = [
    "menu",
    "dono",
    "jogos",
    "figurinhas",
    "welcome",
    "goodbye",
    "perfil",
    "rpg",
    "medidores",
  ];
  for (const name of ["figquanxi", "figaleatoria", "figanime", "figpack"])
    add({
      name,
      usage: name === "figpack" ? "[1-9]" : undefined,
      description: "Envia figurinha da coleção de imagens da Quanxi",
      run: async (c) => {
        const index =
          name === "figpack"
            ? Number(c.args[0]) - 1
            : name === "figquanxi"
              ? 6
              : randomInt(art.length);
        if (name === "figpack" && !c.args.length)
          return (
            art.map((x, i) => `${i + 1}. ${x}`).join("\n") +
            `\nUse ${c.prefix}figpack número.`
          );
        if (!art[index]) return `Escolha um índice de 1 a ${art.length}.`;
        await send(c, asset(art[index]));
      },
    });
  add({
    name: "take",
    aliases: ["renamefig", "wm"],
    usage: "pacote | autor",
    description: "Aplica nome de pacote e autor a uma figurinha citada",
    required: true,
    run: async (c) => {
      const media = await quotedMedia(c, ["sticker"]);
      if (!media) return "Responda a uma figurinha.";
      const [pack, author = "QUANXI BOT"] = c.text
        .split("|")
        .map((x) => x.trim());
      if (!pack || pack.length > 60 || author.length > 60)
        return "Informe pacote e autor com até 60 caracteres.";
      await send(c, media.media, pack, author);
    },
  });
  for (const [name, format, mime] of [
    ["togif", "gif", "image/gif"],
    ["tovideo", "mp4", "video/mp4"],
  ])
    add({
      name,
      usage: "responda a uma figurinha",
      description: "Converte quadro(s) de figurinha em " + format,
      run: async (c) => {
        const media = await quotedMedia(c, ["sticker"]);
        if (!media) return "Responda a uma figurinha.";
        const binary = await stickerConvert(media.buffer, format);
        await c.client.sendMessage(
          c.chatId,
          new MessageMedia(
            mime,
            binary.toString("base64"),
            "figurinha." + format,
          ),
          { sendMediaAsDocument: true },
        );
      },
    });
};
