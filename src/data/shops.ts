import {
  GearSlotDef,
  GearSlotId,
  GearTiersMap,
  ShopItemDef,
  ShopItemId,
  StatKey,
} from '../types';

export const MAX_GEAR_TIER = 3;

export const CORNER_STORE_ITEMS: ShopItemDef[] = [
  {
    id: 'juice_box',
    name: 'Juice Box',
    badge: 'DRINK',
    badgeColor: '#34d399',
    basePrice: 12,
    maxStack: 9,
    effectTags: ['+62 EN', 'CAFFEINATED 7s'],
    description:
      'Chilled fruit punch box. Restores Energy to the most injured kid (or revives a napping teammate) and grants Caffeinated haste.',
    hotkeyHint: 'F',
  },
  {
    id: 'battery_pack',
    name: 'Battery Pack',
    badge: 'TECH',
    badgeColor: '#38bdf8',
    basePrice: 16,
    maxStack: 9,
    effectTags: ['+36 FOC', 'CLEANSE DEBUFFS'],
    description:
      'Pocket USB power bank. Restores Focus and immediately clears Low Battery, Muted, and Distracted glitches.',
    hotkeyHint: 'G',
  },
  {
    id: 'energy_bar',
    name: 'Crunchy Energy Bar',
    badge: 'CREW SNACK',
    badgeColor: '#facc15',
    basePrice: 22,
    maxStack: 9,
    effectTags: ['PARTY +45 EN', 'PARTY +18 FOC'],
    description:
      'Oat-and-chocolate trail bar split five ways. Restores Energy and Focus to every standing member of the Oakridge crew.',
    usableInModal: true,
  },
  {
    id: 'cocoa_thermos',
    name: 'Hot Cocoa Thermos',
    badge: 'FULL CREW',
    badgeColor: '#f472b6',
    basePrice: 30,
    maxStack: 9,
    effectTags: ['100% EN & FOC', 'REVIVE + CLEANSE'],
    description:
      "Chloe's bakery cocoa recipe stocked in the corner cooler. Fully restores Energy & Focus, wakes KO'd kids, and clears all negative statuses.",
    usableInModal: true,
  },
];

export const SHOP_ITEM_BY_ID: Record<ShopItemId, ShopItemDef> =
  CORNER_STORE_ITEMS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<ShopItemId, ShopItemDef>);

/**
 * Leo's Family Discount at the Corner Store:
 * Starts at 10% at Leo's base Vibe (28) and scales +1% for every +3 Vibe above 28,
 * up to a maximum 30% family discount.
 */
export function getFamilyDiscountPercent(leoVibe: number): number {
  const extraVibe = Math.max(0, leoVibe - 28);
  return Math.min(30, 10 + Math.floor(extraVibe / 3));
}

export function getDiscountedPrice(
  basePrice: number,
  discountPct: number
): number {
  return Math.max(1, Math.round(basePrice * (1 - discountPct / 100)));
}

export const MODERN_GEAR_SLOTS: GearSlotDef[] = [
  {
    id: 'weighted_backpack',
    slotLabel: 'Weighted Backpacks',
    replacesLabel: 'ARMOR SLOT',
    stat: 'grit',
    accentColor: '#f59e0b',
    description:
      'Reinforced school packs lined with foam pads and textbook plates. Boosts Grit (DEF) for the whole 5-kid party.',
    stockName: 'Stock Bookbags',
    tiers: [
      { tier: 1, name: 'Padded Bookbags', bonus: 4, costCoins: 15, costScrap: 2 },
      { tier: 2, name: 'Weighted Backpacks', bonus: 9, costCoins: 32, costScrap: 5 },
      { tier: 3, name: 'Alloy-Frame Packs', bonus: 16, costCoins: 60, costScrap: 9 },
    ],
  },
  {
    id: 'custom_sneakers',
    slotLabel: 'Custom Sneakers',
    replacesLabel: 'BOOTS SLOT',
    stat: 'reflex',
    accentColor: '#2dd4bf',
    description:
      'Grip-treaded skate kicks tuned with spring insoles. Boosts Reflex (SPD) for faster movement and ATB combat rate.',
    stockName: 'Worn Canvas Kicks',
    tiers: [
      { tier: 1, name: 'Grip-Sole High-Tops', bonus: 4, costCoins: 15, costScrap: 2 },
      { tier: 2, name: 'Custom Sneakers', bonus: 9, costCoins: 32, costScrap: 5 },
      { tier: 3, name: 'Turbo-Tread Kicks', bonus: 16, costCoins: 60, costScrap: 9 },
    ],
  },
  {
    id: 'reinforced_lunchbox',
    slotLabel: 'Reinforced Lunchboxes',
    replacesLabel: 'SHIELD SLOT',
    stat: 'energy',
    accentColor: '#34d399',
    description:
      'Heavy-duty insulated snack tins riveted in Sam’s garage. Boosts Max Energy (HP) for every kid in the crew.',
    stockName: 'Paper Lunch Bags',
    tiers: [
      { tier: 1, name: 'Insulated Tins', bonus: 18, costCoins: 15, costScrap: 2 },
      { tier: 2, name: 'Reinforced Lunchboxes', bonus: 38, costCoins: 32, costScrap: 5 },
      { tier: 3, name: 'Titanium Bento Cases', bonus: 64, costCoins: 60, costScrap: 9 },
    ],
  },
  {
    id: 'modded_phone',
    slotLabel: 'Modded Phones',
    replacesLabel: 'WEAPON / GADGET SLOT',
    stat: 'tech',
    accentColor: '#a78bfa',
    description:
      'Custom-soldered antennas and overclocked signal chips. Boosts Tech (MAG) power for zaps, scans, and debuffs.',
    stockName: 'Stock Flip Phones',
    tiers: [
      { tier: 1, name: 'Overclocked Burners', bonus: 4, costCoins: 15, costScrap: 2 },
      { tier: 2, name: 'Modded Phones', bonus: 9, costCoins: 32, costScrap: 5 },
      { tier: 3, name: 'Signal-Breaker Rigs', bonus: 16, costCoins: 60, costScrap: 9 },
    ],
  },
];

export const GEAR_SLOT_BY_ID: Record<GearSlotId, GearSlotDef> =
  MODERN_GEAR_SLOTS.reduce((acc, slot) => {
    acc[slot.id] = slot;
    return acc;
  }, {} as Record<GearSlotId, GearSlotDef>);

export function createInitialGearTiers(): GearTiersMap {
  return {
    weighted_backpack: 0,
    custom_sneakers: 0,
    reinforced_lunchbox: 0,
    modded_phone: 0,
  };
}

export function getGearTierBonus(slotId: GearSlotId, tier: number): number {
  if (tier <= 0) return 0;
  const def = GEAR_SLOT_BY_ID[slotId];
  const found = def.tiers.find((t) => t.tier === tier);
  return found ? found.bonus : 0;
}

export function getGearCurrentName(slotId: GearSlotId, tier: number): string {
  const def = GEAR_SLOT_BY_ID[slotId];
  if (tier <= 0) return def.stockName;
  const found = def.tiers.find((t) => t.tier === tier);
  return found ? found.name : def.stockName;
}

export function computeGearStatBonuses(
  tiers: GearTiersMap
): Partial<Record<StatKey, number>> {
  const bonuses: Partial<Record<StatKey, number>> = {};
  for (const slot of MODERN_GEAR_SLOTS) {
    const val = getGearTierBonus(slot.id, tiers[slot.id] ?? 0);
    if (val > 0) {
      bonuses[slot.stat] = (bonuses[slot.stat] ?? 0) + val;
    }
  }
  return bonuses;
}
