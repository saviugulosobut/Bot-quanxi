"use strict";
const { RuleError } = require("../core/rule-error");
const { unequipIfMissing } = require("./equipment");

// Ingredient keys and output keys refer to the existing inventory catalog.
const RECIPES = Object.freeze({
  aurora: {
    fee: 150,
    ingredients: Object.freeze({ lanca: 1, amuleto: 1 }),
  },
  manto: {
    fee: 150,
    ingredients: Object.freeze({ couraca: 1, amuleto: 1, antidoto: 1 }),
  },
});

function craft(store, user, key) {
  const recipe = Object.hasOwn(RECIPES, key) ? RECIPES[key] : null;
  if (!recipe) throw new RuleError("receita desconhecida");
  return store.tx(() => {
    if (!store.get("SELECT user_id FROM rpg_players WHERE user_id=?", user))
      throw new RuleError("escolha uma classe primeiro");
    const before = store.user(user).wallet;
    if (before < recipe.fee) throw new RuleError("saldo insuficiente");
    for (const [item, quantity] of Object.entries(recipe.ingredients)) {
      const taken = store.run(
        "UPDATE inventory SET quantity=quantity-? WHERE user_id=? AND item=? AND quantity>=?",
        quantity,
        user,
        item,
        quantity,
      );
      if (!taken.changes) throw new RuleError(`material insuficiente: ${item}`);
      unequipIfMissing(store, user, item);
    }
    store.run("UPDATE users SET wallet=wallet-? WHERE id=?", recipe.fee, user);
    store.run(
      "INSERT INTO inventory VALUES(?,?,1) ON CONFLICT(user_id,item) DO UPDATE SET quantity=quantity+1",
      user,
      key,
    );
    return { key, fee: recipe.fee, before, after: before - recipe.fee };
  });
}
module.exports = { RECIPES, craft };
