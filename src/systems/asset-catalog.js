"use strict";
const path = require("node:path");
const fs = require("node:fs");

// Reuse the six supplied images for the existing art slots.
const files = Object.freeze({
  menu: "capa.jpg",
  perfil: "perfil.jpg",
  dono: "perfil.jpg",
  jogos: "aventura.jpg",
  rpg: "aventura.jpg",
  medidores: "perfil.jpg",
  figurinhas: "humor.jpg",
  welcome: "grupo.jpg",
  goodbye: "boa-noite.jpg",
  "tribunal-menu": "aventura.jpg",
  "tribunal-abertura": "aventura.jpg",
  "tribunal-culpado": "humor.jpg",
  "tribunal-inocente": "grupo.jpg",
  "tribunal-ban": "perfil.jpg",
});
function assetPath(name) {
  if (!Object.hasOwn(files, name)) {
    const error = new Error("Arte não encontrada.");
    error.code = "ENOENT";
    throw error;
  }
  const directory = path.join(__dirname, "../../assets/quanxi");
  // Preserve the documented optional tribunal overrides when operators add them.
  if (name.startsWith("tribunal-")) {
    const custom = path.join(directory, name + ".png");
    if (fs.existsSync(custom)) return custom;
  }
  return path.join(directory, files[name]);
}
module.exports = { files, assetPath };
