"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const games = require("../src/systems/games");

const cases = {
  quiz: [
    ["fórmula química da água", "H2O"],
    ["centro do Sistema Solar", "sol"],
    ["meses há em um ano", "12"],
    ["capital de Portugal", "Lisboa"],
    ["9 vezes 9", "81"],
    ["lados tem um triângulo", "3"],
    ["maior planeta", "jupiter"],
    ["dias há em uma semana", "7"],
    ["60 minutos", "hora"],
    ["mede temperatura", "termometro"],
  ],
  palavra: [
    ["norte magnético", "bussola"],
    ["digitar no computador", "teclado"],
    ["horas e minutos", "relogio"],
    ["lâmpada portátil", "lanterna"],
    ["carregada nas costas", "mochila"],
    ["páginas encadernadas", "livro"],
    ["ilumina a Terra", "sol"],
    ["gotas e molho o chão", "chuva"],
  ],
  detetive: [
    ["chave azul", "nina"],
    ["carimbo de estrela", "ravi"],
    ["às oito", "cida"],
    ["fita verde", "tom"],
    ["gaveta número três", "nuno"],
    ["papel listrado", "hugo"],
  ],
  stop: [
    ["Categoria: animal. Letra: C", "capivara"],
    ["Categoria: fruta. Letra: A", "abacaxi"],
    ["Categoria: objeto. Letra: L", "lápis"],
    ["Categoria: país. Letra: P", "panamá"],
    ["Categoria: profissão. Letra: M", "médico"],
  ],
};
const offsets = { quiz: 4, palavra: 2, detetive: 2, stop: 3 };

test("new individual questions survive a restart and accept their intended answers once", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "individual-content-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    for (const [kind, entries] of Object.entries(cases)) {
      const prompts = new Set();
      for (const [index, [clue]] of entries.entries()) {
        const id = `${kind}-${index}`;
        const prompt = games.start(
          store,
          id,
          "a",
          kind,
          (max) => {
            assert.ok(offsets[kind] + index < max);
            return offsets[kind] + index;
          },
          100,
        );
        assert.ok(prompt.includes(clue), `${kind}: ${prompt}`);
        prompts.add(prompt);
      }
      assert.equal(prompts.size, entries.length);
    }
    store.close();
    store = new Store(file);
    for (const [kind, entries] of Object.entries(cases)) {
      for (const [index, [clue, answer]] of entries.entries()) {
        const id = `${kind}-${index}`;
        assert.ok(
          games.status(store, id, "a", kind, 101).prompt.includes(clue),
        );
        assert.match(
          games.answer(store, id, "a", kind, answer, 102),
          /Acertou/,
        );
        assert.throws(
          () => games.answer(store, id, "a", kind, answer, 103),
          /não existe sessão/,
        );
        assert.equal(
          store.get(
            "SELECT points FROM game_scores WHERE chat_id=? AND user_id='a'",
            id,
          ).points,
          1,
        );
      }
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
