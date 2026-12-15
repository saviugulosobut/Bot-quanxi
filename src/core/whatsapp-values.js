"use strict";
const fs = require("node:fs");
const path = require("node:path");

class MessageMedia {
  constructor(mimetype, data, filename) {
    Object.assign(this, { mimetype, data, filename });
  }
  static fromFilePath(file) {
    return new MessageMedia(
      "image/png",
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
