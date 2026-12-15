"use strict";
const figlet = require("figlet");
const { MessageMedia } = require("../core/whatsapp-values");
const { convert, quotedMedia } = require("../systems/media");
const { request } = require("../systems/http");
const { createWorkQueue } = require("../core/work-queue");
const { formatCode } = require("../systems/format-code");
const formatQueue = createWorkQueue(1, 4, { code: "FORMAT_QUEUE_FULL" });
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Ferramentas", ...d });
  const take = async (c) => quotedMedia(c, ["image", "sticker"]);
  for (const [name, mime, filename] of [
    ["compress", "image/webp", "comprimida.webp"],
    ["resize", "image/png", "redimensionada.png"],
  ])
    add({
      name,
      usage:
        name === "resize"
          ? "largura altura (responda à imagem)"
          : "responda à imagem",
      description: "Converte a imagem localmente usando FFmpeg",
      run: async (c) => {
        let w = 720,
          h = 720;
        if (name === "resize") {
          [w, h] = c.args.map(Number);
          if (
            c.args.length !== 2 ||
            ![w, h].every((x) => Number.isInteger(x) && x >= 32 && x <= 1920)
          )
            return c.language === "en"
              ? "Enter width and height between 32 and 1920."
              : "Informe largura e altura entre 32 e 1920.";
        }
        const image = await take(c);
        if (!image)
          return c.language === "en"
            ? "Send or reply to an image."
            : "Envie ou cite uma imagem.";
        const format = name === "resize" ? "png" : "webp";
        const data = await convert(image.buffer, format, {
          filter: `scale=${w}:${h}:force_original_aspect_ratio=decrease`,
        });
        await c.client.sendMessage(
          c.chatId,
          new MessageMedia(mime, data.toString("base64"), filename),
          { sendMediaAsDocument: format === "webp" },
        );
      },
    });
  for (const name of ["ocr", "removebg"])
    add({
      name,
      usage: "responda à imagem",
      description:
        name === "ocr"
          ? "Extrai texto pelo provedor de OCR configurado"
          : "Remove fundo pelo provedor configurado",
      run: async (c) => {
        const endpoint =
          name === "ocr"
            ? process.env.OCR_ENDPOINT
            : process.env.REMOVEBG_ENDPOINT;
        if (!endpoint)
          return c.language === "en"
            ? "⚠️ This feature requires a configured provider."
            : "⚠️ Este recurso requer um provedor configurado.";
        const image = await take(c);
        if (!image)
          return c.language === "en"
            ? "Reply to an image."
            : "Responda a uma imagem.";
        const { data, type } = await request(new URL(endpoint), {
          method: "POST",
          body: image.buffer,
          headers: {
            "content-type": image.media.mimetype,
            ...(process.env.IMAGE_API_KEY
              ? { authorization: "Bearer " + process.env.IMAGE_API_KEY }
              : {}),
          },
          max: name === "ocr" ? 64 * 1024 : 5 * 1024 * 1024,
        });
        if (name === "ocr") {
          const output = JSON.parse(data.toString("utf8"));
          return typeof output?.text === "string" && output.text.trim()
            ? output.text.slice(0, 3000)
            : c.language === "en"
              ? "No text found."
              : "Nenhum texto encontrado.";
        }
        if (
          type.split(";")[0] !== "image/png" ||
          data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
        )
          return c.language === "en"
            ? "The provider did not return a PNG."
            : "O provedor não retornou um PNG.";
        await c.client.sendMessage(
          c.chatId,
          new MessageMedia(
            "image/png",
            data.toString("base64"),
            "sem-fundo.png",
          ),
        );
      },
    });
  for (const [name, parser] of [
    ["css", "css"],
    ["js", "babel"],
  ])
    add({
      name,
      usage: "código",
      required: true,
      description: "Formata o código sem executá-lo",
      run: async (c) => {
        try {
          const result = await formatQueue(() =>
            c.isActive && !c.isActive()
              ? undefined
              : formatCode(c.text, parser),
          );
          if (result === undefined) return;
          return result === null
            ? c.language === "en"
              ? "Could not parse the code."
              : "Não foi possível analisar o código."
            : "~~~\n" + result + "~~~";
        } catch (error) {
          if (error.code === "FORMAT_QUEUE_FULL")
            return c.language === "en"
              ? "The formatting queue is full. Try again shortly."
              : "A fila de formatação está cheia. Tente novamente em instantes.";
          if (error.code === "FORMAT_TIMEOUT")
            return c.language === "en"
              ? "Formatting took too long. Try a shorter snippet."
              : "A formatação demorou demais. Tente um trecho menor.";
          throw error;
        }
      },
    });
  add({
    name: "regex",
    usage: "expressão",
    required: true,
    description: "Verifica sintaxe da expressão regular sem executá-la",
    run: async (c) => {
      if (c.text.length > 128)
        return c.language === "en"
          ? "Use up to 128 characters."
          : "Use até 128 caracteres.";
      try {
        new RegExp(c.text, "u");
        return c.language === "en"
          ? "⚔️ Valid syntax; the expression was not executed."
          : "⚔️ Sintaxe válida; a expressão não foi executada.";
      } catch {
        return c.language === "en"
          ? "Invalid regular expression."
          : "Expressão regular inválida.";
      }
    },
  });
  for (const name of ["encode", "decode"])
    add({
      name,
      usage: "texto",
      required: true,
      description: name === "encode" ? "Codifica URL" : "Decodifica URL",
      run: async (c) => {
        try {
          return (
            name === "encode"
              ? encodeURIComponent(c.text)
              : decodeURIComponent(c.text)
          ).slice(0, 3500);
        } catch {
          return c.language === "en" ? "Invalid text." : "Texto inválido.";
        }
      },
    });
  add({
    name: "figlet",
    category: "Textos",
    usage: "texto",
    required: true,
    description: "Cria tipografia ASCII",
    run: async (c) =>
      "~~~\n" +
      figlet
        .textSync(c.text.slice(0, 36), { width: 72, whitespaceBreak: true })
        .slice(0, 2500) +
      "\n~~~",
  });
};
