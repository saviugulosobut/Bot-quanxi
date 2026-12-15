"use strict";
const market = require("../systems/market");
const { rethrowUnexpected } = require("../core/rule-error");
const { ITEMS } = require("../systems/economy");
module.exports = (reg) => {
  const add = (d) =>
    reg.add({ category: "Economia", permission: "grupo", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowUnexpected(e);
      return "⚠️ " + e.message + ".";
    }
  };
  add({
    name: "mercado",
    description: "Consulta anúncios do grupo e liquida os que venceram",
    run: wrap(async (c) => {
      const ended = market.expire(c.store, c.chatId);
      const rows = c.store.all(
        "SELECT id,item,quantity,kind,price,highest_bidder,expires FROM market_listings WHERE group_id=? AND state='open' AND expires>? ORDER BY id DESC LIMIT 20",
        c.chatId,
        Date.now(),
      );
      return (
        "⚔️ MERCADO DA NÉVOA\n" +
        (rows.length
          ? rows
              .map(
                (x) =>
                  `#${x.id} · ${x.quantity}× ${ITEMS[x.item]?.name || x.item} · ${x.kind === "sale" ? "venda" : "leilão"} · ${x.price} lâminas${x.highest_bidder ? " (lance atual)" : ""} · até ${new Date(x.expires).toISOString().slice(0, 16).replace("T", " ")} UTC`,
              )
              .join("\n")
          : "Nenhum anúncio aberto.") +
        `\n${ended.length} anúncio(s) vencido(s) liquidado(s). Vendas recolhem 5% fictício.`
      );
    }),
  });
  for (const [name, kind] of [
    ["anunciar", "sale"],
    ["leiloar", "auction"],
  ])
    add({
      name,
      usage: "item quantidade preço horas",
      required: true,
      description:
        kind === "sale"
          ? "Coloca item em venda sob custódia"
          : "Inicia leilão com lance mínimo e prazo de 1 a 24 horas",
      run: wrap(async (c) => {
        if (c.args.length !== 4) return `Use ${c.prefix}${name} pocao 1 80 2.`;
        market.expire(c.store, c.chatId);
        const id = market.list(
          c.store,
          c.chatId,
          c.actor,
          c.args[0],
          c.args[1],
          kind,
          c.args[2],
          c.args[3],
        );
        return `⚔️ Anúncio #${id} aberto. Os itens aguardam em custódia; use ${c.prefix}mercado para acompanhar.`;
      }),
    });
  add({
    name: "comprarmercado",
    usage: "id",
    required: true,
    description: "Compra anúncio de venda do próprio grupo",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}comprarmercado id.`;
      market.expire(c.store, c.chatId);
      const row = market.buy(c.store, c.chatId, c.actor, c.args[0]);
      return `🎒 Compra concluída: ${row.quantity}× ${ITEMS[row.item].name} por ${row.price} lâminas. Taxa fictícia: ${row.tax}.`;
    }),
  });
  add({
    name: "lance",
    usage: "id valor",
    required: true,
    description: "Faz lance em leilão do grupo",
    run: wrap(async (c) => {
      if (c.args.length !== 2) return `Use ${c.prefix}lance 1 100.`;
      market.expire(c.store, c.chatId);
      const row = market.bid(c.store, c.chatId, c.actor, c.args[0], c.args[1]);
      return `⚔️ Lance de ${row.price} lâminas sob custódia no leilão #${row.id}. O lance anterior foi devolvido.`;
    }),
  });
  add({
    name: "cancelaranuncio",
    usage: "id",
    required: true,
    description: "Cancela seu anúncio sem lances e devolve os itens",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}cancelaranuncio id.`;
      market.cancel(c.store, c.chatId, c.actor, c.args[0]);
      return "⚔️ Anúncio encerrado. Seus itens voltaram ao inventário.";
    }),
  });
  add({
    name: "historicomercado",
    description: "Mostra suas dez últimas compras ou vendas neste grupo",
    run: wrap(async (c) => {
      const rows = c.store.all(
        "SELECT t.*,l.item,l.quantity FROM market_transactions t JOIN market_listings l ON l.id=t.listing_id WHERE t.group_id=? AND (t.seller=? OR t.buyer=?) ORDER BY t.completed DESC,t.listing_id DESC LIMIT 10",
        c.chatId,
        c.actor,
        c.actor,
      );
      return rows.length
        ? "📜 REGISTRO DO MERCADO\n" +
            rows
              .map(
                (x) =>
                  `#${x.listing_id} · ${x.seller === c.actor ? "venda" : "compra"} de ${x.quantity}× ${ITEMS[x.item]?.name || x.item} · ${x.gross} lâminas · taxa ${x.tax}`,
              )
              .join("\n")
        : "O livro do mercado ainda não tem compras ou vendas suas neste grupo.";
    }),
  });
  reg.add({
    name: "custodiamercado",
    category: "Economia",
    private: true,
    usage: "[página]",
    description: "Lista seus anúncios e lances ainda em custódia no privado",
    run: wrap(async (c) => {
      const raw = c.args[0] || "1";
      if (c.args.length > 1 || !/^[1-9]\d{0,3}$/.test(raw))
        return `Use ${c.prefix}custodiamercado [página de 1 a 9999].`;
      const page = Number(raw),
        now = Date.now();
      const rows = c.store.all(
        "SELECT id,seller,item,quantity,kind,price,highest_bidder,expires FROM market_listings WHERE state='open' AND seller=? UNION ALL SELECT id,seller,item,quantity,kind,price,highest_bidder,expires FROM market_listings WHERE state='open' AND highest_bidder=? AND seller<>? ORDER BY id DESC LIMIT 11 OFFSET ?",
        c.actor,
        c.actor,
        c.actor,
        (page - 1) * 10,
      );
      if (!rows.length)
        return page === 1
          ? "📦 Você não tem anúncios ou lances em custódia."
          : `📦 Não há operações nesta página. Use ${c.prefix}custodiamercado 1 para voltar.`;
      const lines = rows.slice(0, 10).map((row) => {
        const owner = row.seller === c.actor;
        const role = owner ? "seu anúncio" : "seu lance";
        const price =
          row.kind === "sale"
            ? "preço"
            : row.highest_bidder
              ? "lance atual"
              : "lance mínimo";
        const due =
          row.expires <= now
            ? "vencido, aguardando liquidação"
            : `até ${new Date(row.expires).toISOString().slice(0, 16).replace("T", " ")} UTC`;
        return `#${row.id} · ${role} · ${row.quantity}× ${ITEMS[row.item]?.name || row.item} · ${row.kind === "sale" ? "venda" : "leilão"} · ${price}: ${row.price} lâminas · ${due}`;
      });
      const more =
        rows.length > 10
          ? page < 9999
            ? `Mais operações: ${c.prefix}custodiamercado ${page + 1}.\n`
            : "Limite de páginas alcançado.\n"
          : "";
      return `📦 SUAS CUSTÓDIAS · página ${page}\n${lines.join("\n")}\n${more}Os números identificam anúncios nos grupos correspondentes. A liquidação é automática; lances reservados não podem ser gastos.`;
    }),
  });
};
