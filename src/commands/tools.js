"use strict";
const crypto = require("node:crypto");
const { calculate } = require("../systems/calculator");
const QRCode = require("qrcode");
const { MessageMedia } = require("../core/whatsapp-values");
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "Ferramentas" });
  add({
    name: "calculadora",
    usage: "expressão",
    description: "Calcula +, -, *, /, % e parênteses",
    required: true,
    run: async (c) => {
      try {
        return `🧮 ${calculate(c.text)}`;
      } catch (e) {
        return `⚠️ ${e.message}.`;
      }
    },
  });
  add({
    name: "json",
    usage: "texto JSON",
    description: "Valida e formata JSON",
    required: true,
    run: async (c) => {
      try {
        const formatted = JSON.stringify(JSON.parse(c.text), null, 2);
        if (formatted.length <= 3500) return formatted;
        let end = 3500;
        if (/[\uD800-\uDBFF]/.test(formatted[end - 1])) end--;
        return (
          formatted.slice(0, end) +
          "\n… Saída truncada; o JSON original é válido."
        );
      } catch {
        return "⚠️ JSON inválido.";
      }
    },
  });
  add({
    name: "password",
    usage: "[tamanho]",
    description: "Gera uma senha aleatória localmente",
    private: true,
    run: async (c) => {
      const n = c.args[0] ? Number(c.args[0]) : 16;
      if (!Number.isInteger(n) || n < 12 || n > 64)
        return "Informe um tamanho entre 12 e 64.";
      if (c.chat.isGroup) return "⚠️ Use este comando em conversa privada.";
      const chars =
        "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*-_";
      let s = "";
      for (let i = 0; i < n; i++) s += chars[crypto.randomInt(chars.length)];
      return s;
    },
  });
  add({
    name: "color",
    usage: "#RRGGBB",
    description: "Converte cor hexadecimal para RGB",
    run: async (c) => {
      const match = /^#?([0-9a-f]{6})$/i.exec(c.args[0] || "");
      if (!match) return "Use uma cor no formato #RRGGBB.";
      const n = parseInt(match[1], 16);
      return `🎨 #${match[1].toUpperCase()} · RGB(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
    },
  });
  add({
    name: "qrcode",
    aliases: ["qr"],
    usage: "texto",
    description: "Gera um QR Code de até 1000 caracteres",
    required: true,
    run: async (c) => {
      if (c.text.length > 1000) return "Texto muito longo.";
      let data;
      try {
        data = await QRCode.toDataURL(c.text, {
          errorCorrectionLevel: "M",
          width: 512,
        });
      } catch (e) {
        if (/too big to be stored in a QR Code/i.test(e.message))
          return "Texto grande demais para este QR Code. Reduza o texto; caracteres multibyte ocupam mais espaço.";
        throw e;
      }
      await c.client.sendMessage(
        c.chatId,
        new MessageMedia("image/png", data.split(",")[1], "qrcode.png"),
      );
    },
  });
  add({
    name: "html",
    usage: "texto",
    description: "Escapa caracteres especiais HTML",
    required: true,
    run: async (c) =>
      c.text.replace(
        /[&<>"']/g,
        (x) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[x],
      ),
  });
};
