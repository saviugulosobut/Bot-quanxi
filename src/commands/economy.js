"use strict";
const achievements = require("../systems/achievements");
const { rethrowUnexpected } = require("../core/rule-error");
const { randomInt } = require("node:crypto");
const { jobs } = require("./progression");
const {
  ITEMS,
  trade,
  gamble,
  risk,
  openBox,
  giveItem,
} = require("../systems/economy");
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "Economia" });
  const lines = {
    daily: [
      "O caixa da guilda reservou sua recompensa.",
      "Um envelope esperava sob a porta.",
      "A patrulha deixou uma parte para você.",
      "O balcão ainda guarda seu pagamento.",
      "A cidade acordou; sua reserva também.",
    ],
    weekly: [
      "Uma semana atravessada. O cofre reconhece o esforço.",
      "O livro da guilda fechou mais uma semana.",
      "Sete dias de registros merecem uma pausa.",
      "A névoa cedeu espaço ao pagamento semanal.",
      "O caixa separou a recompensa da semana.",
    ],
    work: [
      "A patrulha voltou inteira. O turno valeu a pena.",
      "O rádio silenciou; trabalho concluído.",
      "As luzes da oficina apagaram depois do seu turno.",
      "O último relatório já está na mesa.",
      "A equipe retornou antes da chuva.",
    ],
  };
  const englishLines = {
    daily: [
      "The guild set your daily reward aside.",
      "An envelope was waiting under the door.",
      "The patrol left a share for you.",
    ],
    weekly: [
      "Another week behind you. The vault remembers.",
      "The guild has closed another week's ledger.",
      "The weekly reward is waiting at the counter.",
    ],
    work: [
      "The patrol returned safely. Your shift is complete.",
      "The radio fell silent; the work is done.",
      "The last report is on the desk.",
    ],
  };
  const englishJobScenes = {
    oficina: "You returned two finished swords before the forge was lit.",
    arquivo: "You catalogued the reports everyone else ignored.",
    mensageiro: "You crossed the fog with the envelope intact.",
  };
  const money = (n) => `${n} lâminas`;
  add({
    name: "saldo",
    description: "Mostra carteira e banco virtuais",
    run: async (c) => {
      const u = c.store.user(c.actor);
      if (c.language === "en")
        return `💰 Wallet: ${u.wallet} blades\n🏦 Bank: ${u.bank} blades`;
      return `💰 Carteira: ${money(u.wallet)}\n🏦 Banco: ${money(u.bank)}`;
    },
  });
  add({
    name: "extrato",
    usage: "[página]",
    private: true,
    description: "Mostra suas últimas movimentações de carteira e banco",
    run: async (c) => {
      const page = c.args[0] || "1";
      if (c.args.length > 1 || !/^(?:[1-9]|1\d|20)$/.test(page))
        return "Escolha uma página de 1 a 20.";
      const rows = c.store.all(
        "SELECT wallet_delta,bank_delta,wallet_after,bank_after,at FROM currency_history WHERE user_id=? ORDER BY id DESC LIMIT 6 OFFSET ?",
        c.actor,
        (Number(page) - 1) * 5,
      );
      if (!rows.length)
        return "📜 Não há movimentações suas nesta página desde a ativação do extrato.";
      const signed = (n) => `${n >= 0 ? "+" : ""}${n}`;
      const lines = rows
        .slice(0, 5)
        .map(
          (row) =>
            `${new Date(row.at).toISOString().slice(0, 16).replace("T", " ")} UTC · carteira ${signed(row.wallet_delta)} · banco ${signed(row.bank_delta)}\n  Após: carteira ${row.wallet_after} · banco ${row.bank_after}`,
        );
      const next =
        rows.length > 5 && Number(page) < 20
          ? `\nPróxima: ${c.prefix}extrato ${Number(page) + 1}`
          : "";
      return `📜 SEU EXTRATO · página ${page}\n${lines.join("\n\n")}${next}\nAté 100 alterações de saldo desde a ativação; a origem não é registrada. Transferências entre carteira e banco aparecem em duas linhas. Use ${c.prefix}limparextrato para apagar estes registros do banco atual.`;
    },
  });
  add({
    name: "limparextrato",
    private: true,
    description: "Apaga seu extrato do banco atual sem alterar saldos",
    run: async (c) => {
      if (c.args.length) return `Use ${c.prefix}limparextrato sem argumentos.`;
      const removed = c.store.run(
        "DELETE FROM currency_history WHERE user_id=?",
        c.actor,
      ).changes;
      return `📜 ${removed} registro(s) do seu extrato foram apagados. Seus saldos, backups anteriores e mensagens no WhatsApp não foram alterados.`;
    },
  });
  for (const [name, amount, time] of [
    ["daily", 100, 86400000],
    ["weekly", 800, 604800000],
    ["work", 40, 3600000],
  ])
    add({
      name,
      description:
        name === "work"
          ? "Cumpre turno a cada 1h; paga 40 lâminas ou o valor da profissão escolhida"
          : `Recebe ${money(amount)} com intervalo de ${time / 3600000}h`,
      run: async (c) => {
        if (c.args?.length)
          return c.language === "en"
            ? `Use ${c.prefix || "!"}${name} without additional text.`
            : `Use ${c.prefix || "!"}${name} sem texto adicional.`;
        const before = c.store.user(c.actor).wallet;
        const job = c.store.setting(c.actor, "job");
        const selected =
          name === "work" && Object.hasOwn(jobs, job) ? jobs[job] : null;
        const pay = selected?.pay || amount;
        const wait = c.store.claim(c.actor, name, time, pay);
        if (c.language === "en") {
          if (wait)
            return `⏳ The fog has not cleared yet. Return in ${Math.ceil(wait / 60000)} min.`;
          const choices = englishLines[name];
          const scene = selected
            ? englishJobScenes[job]
            : choices[randomInt(choices.length)];
          return `💰 ${scene}\n+${pay} blades · Wallet: ${before} → ${before + pay}.`;
        }
        return wait
          ? `⏳ A névoa ainda não baixou. Volte em ${Math.ceil(wait / 60000)} min.`
          : `💰 ${selected?.scene || lines[name][randomInt(lines[name].length)]}\n+${money(pay)} · Carteira: ${before} → ${before + pay}.`;
      },
    });
  for (const [name, src, dst] of [
    ["depositar", "wallet", "bank"],
    ["sacar", "bank", "wallet"],
  ])
    add({
      name,
      usage: "valor",
      description: "Move lâminas entre carteira e banco",
      run: async (c) => {
        if (c.args.length !== 1)
          return c.language === "en"
            ? `Use ${c.prefix}${name} amount.`
            : `Use ${c.prefix}${name} valor.`;
        const n = Number(c.args[0]);
        try {
          const before = c.store.user(c.actor);
          c.store.transfer(c.actor, c.actor, n, src, dst);
          const after = c.store.user(c.actor);
          if (c.language === "en")
            return `🏦 ${name === "depositar" ? "Deposit" : "Withdrawal"} complete: ${n} blades.\nWallet: ${before.wallet} → ${after.wallet} · Bank: ${before.bank} → ${after.bank}.`;
          return `🏦 ${name === "depositar" ? "O cofre recebeu seu depósito" : "O caixa separou seu saque"}: ${money(n)}.\nCarteira: ${before.wallet} → ${after.wallet} · Banco: ${before.bank} → ${after.bank}.`;
        } catch (e) {
          rethrowUnexpected(e);
          if (c.language === "en")
            return e.message === "insufficient"
              ? "Insufficient balance."
              : "Enter a positive whole number.";
          return e.message === "insufficient"
            ? "Saldo insuficiente."
            : "Informe um valor inteiro positivo.";
        }
      },
    });
  add({
    name: "transferir",
    usage: "@pessoa valor",
    description: "Transfere lâminas da carteira",
    run: async (c) => {
      if (
        c.message?.mentionedIds?.length !== 1 ||
        c.args.length !== 2 ||
        !c.args[0].startsWith("@")
      )
        return c.language === "en"
          ? `Mention one person and use ${c.prefix}transferir @person amount.`
          : `Marque apenas uma pessoa e use ${c.prefix}transferir @pessoa valor.`;
      const target = await c.target();
      const n = Number(c.args.at(-1));
      if (!target || target === c.actor)
        return c.language === "en"
          ? "Mention another person and enter an amount."
          : "Marque outra pessoa e informe o valor.";
      try {
        const before = c.store.user(c.actor).wallet;
        c.store.transfer(c.actor, target, n);
        const after = c.store.user(c.actor).wallet;
        if (c.language === "en")
          return `💰 Transfer complete: ${n} virtual blades.\nYour wallet: ${before} → ${after}.`;
        return `💰 Entrega concluída: ${money(n)} seguiram para a outra carteira.\nSua carteira: ${before} → ${after}.`;
      } catch (e) {
        rethrowUnexpected(e);
        if (c.language === "en")
          return e.message === "insufficient"
            ? "Insufficient balance."
            : "Enter a positive whole number.";
        return e.message === "insufficient"
          ? "Saldo insuficiente."
          : "Informe um valor inteiro positivo.";
      }
    },
  });
  add({
    name: "rankmoney",
    description:
      "Ranking global de lâminas, incluindo investimentos e lances em custódia",
    run: async (c) => {
      const rows = require("../systems/wealth").rankWealth(c.store);
      return rows.length
        ? `💰 Ranking · inclui investimentos e lances em custódia\n${rows.map((x, i) => `${i + 1}. ${x.id === c.actor ? "Você" : "Caçador"} — ${money(x.total)}`).join("\n")}`
        : "Ranking vazio.";
    },
  });

  add({
    name: "loja",
    description: "Mostra itens e preços virtuais",
    run: async (c) => {
      const sale = require("../systems/events").economySaleActive(
        c.store,
        c.chatId,
      );
      return `🛒 Loja${sale ? " · feira de fim de semana: 20% de desconto" : ""}\n${Object.entries(
        ITEMS,
      )
        .filter(([, x]) => !x.craftOnly)
        .map(
          ([id, x]) =>
            `${id}: ${x.name} [${x.rarity}] — ${sale ? Math.ceil(x.price * 0.8) : x.price} lâminas\n  ${x.description}`,
        )
        .join("\n")}\nEquipamentos da oficina: ${c.prefix}receitas.`;
    },
  });
  for (const [name, sell] of [
    ["comprar", false],
    ["vender", true],
  ])
    add({
      name,
      usage: "item [quantidade]",
      description: sell
        ? "Vende itens pela metade do preço"
        : "Compra itens da loja",
      run: async (c) => {
        if (c.args.length < 1 || c.args.length > 2)
          return `Use ${c.prefix}${name} item [quantidade].`;
        try {
          const item = c.args[0]?.toLowerCase();
          const quantity = c.args[1] || 1;
          const before = c.store.user(c.actor).wallet;
          const price = trade(c.store, c.actor, item, quantity, sell, {
            group: c.chatId,
          });
          const after = c.store.user(c.actor).wallet;
          return `🛒 ${sell ? "Venda" : "Compra"} concluída: ${quantity}× ${ITEMS[item].name} [${ITEMS[item].rarity}] por ${money(price)}.\nCarteira: ${before} → ${after}.`;
        } catch (e) {
          rethrowUnexpected(e);
          return `⚠️ ${e.message}.`;
        }
      },
    });
  add({
    name: "inventario",
    description: "Mostra seus itens",
    run: async (c) => {
      const items = c.store.all(
        "SELECT item,quantity FROM inventory WHERE user_id=? AND quantity>0",
        c.actor,
      );
      return items.length
        ? `🎒 Inventário\n${items.map((x) => `${ITEMS[x.item]?.name || x.item} [${ITEMS[x.item]?.rarity || "desconhecida"}]: ${x.quantity}`).join("\n")}`
        : "🎒 Inventário vazio.";
    },
  });
  add({
    name: "apostar",
    usage: "valor",
    description: "Aposta lâminas virtuais em cara ou coroa",
    run: async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}apostar valor.`;
      try {
        const before = c.store.user(c.actor).wallet;
        const won = gamble(c.store, c.actor, c.args[0]);
        const after = c.store.user(c.actor).wallet;
        return `🪙 ${won ? "A moeda caiu a seu favor" : "Desta vez a moeda escolheu o outro lado"}. Aposta: ${c.args[0]} lâminas fictícias.\nCarteira: ${before} → ${after}.`;
      } catch (e) {
        rethrowUnexpected(e);
        return `⚠️ ${e.message}.`;
      }
    },
  });
  for (const name of ["crime", "roubar"])
    add({
      name,
      permission: name === "roubar" ? "grupo" : undefined,
      usage: name === "roubar" ? "@pessoa" : "",
      description: "Arrisca lâminas virtuais; intervalo de uma hora",
      run: async (c) => {
        if (name === "crime" && c.args?.length)
          return c.language === "en"
            ? `Use ${c.prefix || "!"}crime without additional text.`
            : `Use ${c.prefix || "!"}crime sem texto adicional.`;
        try {
          const target = name === "roubar" ? await c.target() : null;
          const raw = c.message.mentionedIds?.[0];
          if (
            name === "roubar" &&
            (!raw ||
              !target ||
              c.message.mentionedIds.length !== 1 ||
              !c.chat.participants.some((p) => p.id._serialized === raw))
          )
            return "⚠️ Marque uma pessoa verificável deste grupo.";
          const result = risk(c.store, c.actor, name, target, undefined, {
            ownerId: c.ownerId,
          });
          const after = c.store.user(c.actor).wallet;
          return `🎲 ${result.win ? "A operação fictícia deu certo" : "A operação fictícia terminou em retirada"}. ${result.delta >= 0 ? "+" : ""}${result.delta} lâminas.\nSua carteira agora tem ${after}; a próxima tentativa espera uma hora.`;
        } catch (e) {
          rethrowUnexpected(e);
          return `⚠️ ${e.message}.`;
        }
      },
    });
  add({
    name: "perfil",
    description: "Mostra seu saldo e status VIP",
    run: async (c) => {
      const u = c.store.user(c.actor);
      const key = c.store.setting(c.actor, "title");
      return `⚔️ Perfil\n💰 Carteira: ${u.wallet} · Banco: ${u.bank}\n🏅 Título: ${achievements.catalog[key]?.title || "sem título"}\n💎 VIP: ${u.vip ? "sim" : "não"} · Tema: ${u.vip ? c.store.setting(c.actor, "theme", "sombra") : "padrão"}`;
    },
  });
  add({
    name: "abrir",
    usage: "caixa",
    description: "Abre uma caixa fictícia do inventário",
    run: async (c) => {
      if (c.args.length !== 1 || c.args[0] !== "caixa")
        return `Use ${c.prefix}abrir caixa. A caixa vem da loja ou do mercado.`;
      try {
        const item = openBox(c.store, c.actor);
        return `🎁 A tampa se abriu entre a névoa. Você recebeu ${ITEMS[item].name} [${ITEMS[item].rarity}].\nChances: poção 60%, antídoto 25%, amuleto 10%, emblema 5%.`;
      } catch (e) {
        rethrowUnexpected(e);
        return "🌙 " + e.message + ".";
      }
    },
  });
  add({
    name: "colecao",
    description: "Mostra seus emblemas de coleção",
    run: async (c) => {
      const qty =
        c.store.get(
          "SELECT quantity FROM inventory WHERE user_id=? AND item='emblema'",
          c.actor,
        )?.quantity || 0;
      return `🗝️ ARQUIVO DO SINO\nEmblemas lendários: ${qty}. Cada símbolo guarda uma história que ainda não terminou.`;
    },
  });
  add({
    name: "presentear",
    permission: "grupo",
    usage: "@pessoa item [quantidade]",
    description: "Entrega itens fictícios da sua mochila",
    run: async (c) => {
      const raw = c.message.mentionedIds?.[0],
        target = await c.target();
      if (
        !raw ||
        !target ||
        c.message.mentionedIds.length !== 1 ||
        !c.chat.participants.some((p) => p.id._serialized === raw)
      )
        return "Marque uma pessoa verificável deste grupo.";
      const args = c.args.filter((x) => !x.startsWith("@"));
      if (args.length < 1 || args.length > 2)
        return `Use ${c.prefix}presentear @pessoa item [quantidade].`;
      const item = args[0];
      let qty;
      try {
        qty = giveItem(c.store, c.actor, target, item, args[1] || 1);
      } catch (e) {
        rethrowUnexpected(e);
        return "🌙 " + e.message + ".";
      }
      const identity = await require("../core/privacy").publicIdentity(c, raw);
      await c.message.reply(
        `🎁 ${identity.label} recebeu ${qty}× ${ITEMS[item].name}. Um pequeno presente atravessou a névoa.`,
        undefined,
        { mentions: identity.mention ? [identity.mention] : [] },
      );
    },
  });
};
