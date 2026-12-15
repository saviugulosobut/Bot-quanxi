"use strict";
const WEAPONS = Object.freeze({
  lamina: { name: "Lâmina", stored: "lâmina", attack: 4, skill: 4 },
  lanca: {
    name: "Lança da Vigília",
    stored: "Lança da Vigília",
    attack: 7,
    skill: 1,
  },
  catalisador: {
    name: "Catalisador do Eco",
    stored: "Catalisador do Eco",
    attack: 1,
    skill: 7,
  },
  aurora: {
    name: "Lâmina da Aurora",
    stored: "Lâmina da Aurora",
    attack: 8,
    skill: 3,
  },
});
const ARMORS = Object.freeze({
  armadura: { name: "Colete da Vigília", defense: 3 },
  couraca: { name: "Couraça do Sino", defense: 5 },
  manto: { name: "Manto da Névoa", defense: 7 },
});
function unequipIfMissing(store, user, item) {
  const weapon = Object.hasOwn(WEAPONS, item) ? WEAPONS[item] : null;
  const armor = Object.hasOwn(ARMORS, item) ? ARMORS[item] : null;
  if (!weapon && !armor) return;
  if (
    store.get(
      "SELECT quantity FROM inventory WHERE user_id=? AND item=?",
      user,
      item,
    )?.quantity > 0
  )
    return;
  if (weapon)
    store.run(
      "UPDATE rpg_players SET weapon='lâmina comum' WHERE user_id=? AND weapon=?",
      user,
      weapon.stored,
    );
  if (armor)
    store.run("DELETE FROM rpg_armor WHERE user_id=? AND armor=?", user, item);
}
module.exports = { WEAPONS, ARMORS, unequipIfMissing };
