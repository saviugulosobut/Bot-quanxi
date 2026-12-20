"use strict";
const fs = require("node:fs");
const path = require("node:path");

class MessageMedia {
  constructor(mimetype, data, filename) {
    Object.assign(this, { mimetype, data, filename });
  }
  static fromFilePath(file) {
    const extension = path.extname(file).toLowerCase();
    const mimetype = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
    }[extension];
    if (!mimetype) throw new Error("Formato de imagem não suportado.");
    return new MessageMedia(
      mimetype,
      fs.readFileSync(file).toString("base64"),
      path.basename(file),
    );
  }
}

class Poll {
  constructor(name, values) {
    Object.assign(this, { name, values });
  }
}
module.exports = { MessageMedia, Poll };
