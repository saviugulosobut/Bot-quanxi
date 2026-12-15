"use strict";
const { MessageMedia } = require("../core/whatsapp-values");
const { stickerToPng, quotedMedia } = require("../systems/media");
const { mediaDuration } = require("../systems/duration");
module.exports = (reg) => {
  reg.add({
    name: "sticker",
    aliases: ["s", "fig"],
    category: "Figurinhas",
    usage: "responda a uma imagem ou vídeo curto",
    description: "Cria figurinha a partir de imagem ou vídeo de até 8 segundos",
    run: async (c) => {
      let input;
      try {
        input = await quotedMedia(c, ["image", "video"], {
          validate: (message) => {
            if (message.type === "video" && message.duration > 8)
              throw Object.assign(new Error("vídeo longo"), {
                code: "STICKER_VIDEO_LONG",
              });
          },
        });
      } catch (e) {
        if (e.code === "STICKER_VIDEO_LONG")
          return "O vídeo precisa ter duração verificável de até 8 segundos.";
        throw e;
      }
      if (!input)
        return `Envie ou responda a uma imagem ou vídeo com ${c.prefix}sticker.`;
      const { media, buffer, message: m } = input;
      if (m.type === "video") {
        if (
          media.mimetype !== "video/mp4" ||
          (await mediaDuration(buffer, "mp4")) > 8
        )
          return "O vídeo precisa ser MP4 e ter até 8 segundos.";
      }
      if (!media || !/^(image|video)\//.test(media.mimetype))
        return "Não foi possível obter a mídia.";
      if (Buffer.byteLength(media.data, "base64") > 8 * 1024 * 1024)
        return "A mídia excede 8 MB.";
      await c.client.sendMessage(c.chatId, media, {
        sendMediaAsSticker: true,
        stickerName: "Quanxi",
        stickerAuthor: "QUANXI BOT",
      });
    },
  });
  reg.add({
    name: "toimg",
    category: "Figurinhas",
    usage: "responda a uma figurinha",
    description: "Converte o primeiro quadro da figurinha em PNG",
    run: async (c) => {
      const image = await quotedMedia(c, ["sticker"]);
      if (!image) return "Responda a uma figurinha.";
      if (image.media.mimetype !== "image/webp")
        return "Figurinha indisponível.";
      const png = await stickerToPng(image.buffer);
      await c.client.sendMessage(
        c.chatId,
        new MessageMedia("image/png", png.toString("base64"), "figurinha.png"),
      );
    },
  });
};
