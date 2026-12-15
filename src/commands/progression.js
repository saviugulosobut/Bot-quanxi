"use strict";
const { rethrowUnexpected } = require("../core/rule-error");
const { invest, redeem } = require("../systems/investment");
const jobs = {
  oficina: {
    pay: 48,
    scene:
      "Você devolveu duas espadas prontas antes de o ferreiro acender a forja.",
  },
  arquivo: {
    pay: 45,
    scene: "Você catalogou os relatórios que todo mundo fingia não ver.",
  },
  mensageiro: {
    pay: 50,
    scene:
      "Você cruzou a névoa com o envelope intacto. Ninguém perguntou como.",
  },
};
module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Economia", ...d });
  add({
    name: "empregos",
    description: "Mostra profissões e o pagamento por turno",
    run: async () =>
      Object.entries(jobs)
        .map(([key, x]) => `⚔️ ${key}: ${x.pay} lâminas/turno`)
        .join("\n"),
  });
  add({
    name: "emprego",
    usage: "oficina|arquivo|mensageiro",
    required: true,
    description: "Escolhe um emprego para o comando work",
    run: async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}emprego oficina|arquivo|mensageiro.`;
      const key = c.args[0];
      if (!Object.hasOwn(jobs, key))
        return `Consulte ${c.prefix}empregos. Toda missão tem um posto para alguém.`;
      c.store.setSetting(c.actor, "job", key);
      return `⚔️ Função assumida: ${key}. Use ${c.prefix}work para cumprir um turno.`;
    },
  });
  add({
    name: "investir",
    usage: "valor do banco",
    required: true,
    description:
      "Aplica de 100 a 5.000 lâminas por 24h com rendimento fictício de 2%",
    run: async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}investir 100.`;
      try {
        const amount = invest(c.store, c.actor, c.args[0]);
        return `🏦 ${amount} lâminas ficaram no cofre da névoa. Volte em 24h com ${c.prefix}resgatar.`;
      } catch (e) {
        rethrowUnexpected(e);
        return "🏦 " + e.message;
      }
    },
  });
  add({
    name: "resgatar",
    description: "Resgata principal e rendimento do investimento vencido",
    run: async (c) => {
      if (c.args?.length) return `Use ${c.prefix}resgatar.`;
      try {
        const result = redeem(c.store, c.actor);
        return `🏦 Cofre aberto. Principal: ${result.principal}; rendimento: +${result.interest}; banco agora: ${c.store.user(c.actor).bank} lâminas.`;
      } catch (e) {
        rethrowUnexpected(e);
        return "🏦 " + e.message;
      }
    },
  });
  add({
    name: "patrimonio",
    description: "Mostra carteira, banco, investimento e lances em custódia",
    run: async (c) => {
      const w = require("../systems/wealth").getWealth(c.store, c.actor);
      return `⚔️ PATRIMÔNIO EM LÂMINAS\nCarteira: ${w.wallet} · Banco: ${w.bank}\nInvestido: ${w.invested} · Lances em custódia: ${w.escrow}\nTotal: ${w.total} (inclui valores reservados)${w.maturity != null ? "\nVencimento UTC: " + new Date(w.maturity).toISOString().slice(0, 16).replace("T", " ") : ""}`;
    },
  });
};
module.exports.jobs = jobs;
