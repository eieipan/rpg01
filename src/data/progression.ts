import {
  KidId,
  KidStats,
  PassiveTrait,
  StatGrowthRates,
  StatKey,
} from '../types';
import { PARTY_BY_ID } from './party';

export const MAX_LEVEL = 30;

/**
 * XP required to advance from `level` to `level + 1`.
 * Balanced retro-modern JRPG curve from Level 1 to Level 30:
 *   Lv 1->2: 35 XP  | Lv 5->6: 251 XP  | Lv 10->11: 750 XP
 *   Lv 20->21: 2376 | Lv 29->30: 4724  | Lv 30: 0 (MAX)
 */
export function getXpForNextLevel(level: number): number {
  if (level >= MAX_LEVEL) return 0;
  const n = Math.max(0, level - 1);
  return Math.round(35 + n * 24 + Math.pow(n, 1.78) * 10);
}

/**
 * Unique per-level stat growth rates per kid based on their neighborhood role.
 * Deterministic floor accumulation ensures every level-up awards exact,
 * role-authentic integer gains without RNG skew.
 */
export const KID_GROWTH_RATES: Record<KidId, StatGrowthRates> = {
  // Supplier / Brawler: High Hustle & Vibe, solid Energy & Grit
  leo: {
    energy: 9.2,
    focus: 3.0,
    hustle: 3.6,
    grit: 2.2,
    tech: 1.2,
    reflex: 1.6,
    vibe: 3.5,
  },
  // Strategist / Debuffer: High Tech & Focus, good Vibe
  maya: {
    energy: 6.2,
    focus: 6.0,
    hustle: 1.2,
    grit: 1.6,
    tech: 3.6,
    reflex: 2.0,
    vibe: 2.6,
  },
  // Gadgeteer / Zap Mage: High Tech & Reflex, good Focus
  toby: {
    energy: 6.0,
    focus: 5.0,
    hustle: 1.5,
    grit: 1.3,
    tech: 3.7,
    reflex: 3.5,
    vibe: 2.0,
  },
  // Healer / Support: High Energy & Grit, good Focus & Vibe
  chloe: {
    energy: 11.0,
    focus: 5.2,
    hustle: 1.1,
    grit: 3.5,
    tech: 2.1,
    reflex: 1.4,
    vibe: 2.5,
  },
  // Scout / Speedster: High Reflex & Hustle, good Vibe
  sam: {
    energy: 7.4,
    focus: 3.4,
    hustle: 3.1,
    grit: 1.6,
    tech: 1.5,
    reflex: 4.0,
    vibe: 2.6,
  },
};

/**
 * Passive traits unlocked every 5 levels (Lv 5, 10, 15, 20, 25, 30) per kid.
 */
export const KID_PASSIVE_TRAITS: Record<KidId, PassiveTrait[]> = {
  leo: [
    {
      id: 'leo_bulk_discount',
      name: 'Bulk Discount',
      unlockLevel: 5,
      description:
        '+25% bonus Coins from defeated glitches & +15% Snack drop chance.',
    },
    {
      id: 'leo_crate_slammer',
      name: 'Crate Slammer',
      unlockLevel: 10,
      description:
        "Leo's basic attacks and Restock Toss deal +18% Hustle damage.",
    },
    {
      id: 'leo_bargain_hunter',
      name: 'Bargain Hunter',
      unlockLevel: 15,
      description:
        'Visiting Corner Store or Bakery grants +2 bonus Snacks (up to 9) and +20 Coins.',
    },
    {
      id: 'leo_heavy_scanner',
      name: 'Heavy Scanner',
      unlockLevel: 20,
      description:
        'Barcode Bonk gains +20% Crit chance and heavier knockback.',
    },
    {
      id: 'leo_neighborhood_vip',
      name: 'Neighborhood VIP',
      unlockLevel: 25,
      description:
        'Whole crew gains +15% bonus Coins and +5% Crit chance.',
    },
    {
      id: 'leo_cornerstore_legend',
      name: 'Cornerstore Legend',
      unlockLevel: 30,
      description:
        "Leo's Hustle surges +20% in combat, and Crits restore +4 Focus.",
    },
  ],
  maya: [
    {
      id: 'maya_extra_credit',
      name: 'Extra Credit',
      unlockLevel: 5,
      description:
        'Whole crew earns +20% bonus XP from all defeated glitches.',
    },
    {
      id: 'maya_weak_point_scan',
      name: 'Weak Point Scan',
      unlockLevel: 10,
      description:
        "Maya's attacks and Red Pen Strike deal +20% damage to debuffed foes.",
    },
    {
      id: 'maya_pop_quiz_master',
      name: 'Pop Quiz Master',
      unlockLevel: 15,
      description:
        'Pop Quiz lasts 4s longer and cuts enemy Grit & Tech even further.',
    },
    {
      id: 'maya_study_group',
      name: 'Study Group',
      unlockLevel: 20,
      description:
        'Whole crew earns an extra +15% XP and +10% Tech damage.',
    },
    {
      id: 'maya_honor_roll',
      name: 'Honor Roll',
      unlockLevel: 25,
      description:
        "Maya's skills cost 2 less Focus (min 1) and Red Pen Strike gains +15% Crit.",
    },
    {
      id: 'maya_valedictorian',
      name: 'Valedictorian',
      unlockLevel: 30,
      description:
        'Whole crew deals +15% bonus damage against debuffed enemies.',
    },
  ],
  toby: [
    {
      id: 'toby_fast_charge',
      name: 'Fast Charge',
      unlockLevel: 5,
      description:
        'Toby passively regenerates +2.5 Focus/sec during combat.',
    },
    {
      id: 'toby_overclocked',
      name: 'Overclocked',
      unlockLevel: 10,
      description:
        "Toby's Tech attacks and Overclock Zap deal +20% damage.",
    },
    {
      id: 'toby_crt_afterglow',
      name: 'CRT Afterglow',
      unlockLevel: 15,
      description:
        'Flash Screen lasts 3.5s longer and delays enemy attacks further.',
    },
    {
      id: 'toby_power_bank',
      name: 'Power Bank',
      unlockLevel: 20,
      description:
        'Whole crew regenerates +1.2 Focus/sec during combat.',
    },
    {
      id: 'toby_turbo_solder',
      name: 'Turbo Solder',
      unlockLevel: 25,
      description: "Toby's ATB gauge charges 18% faster in combat.",
    },
    {
      id: 'toby_high_score_surge',
      name: 'High-Score Surge',
      unlockLevel: 30,
      description:
        'Overclock Zap arcs 45% shock damage to another engaged glitch.',
    },
  ],
  chloe: [
    {
      id: 'chloe_warm_oven',
      name: 'Warm Oven',
      unlockLevel: 5,
      description:
        'Fresh Bun & Snack Heals restore +25% Energy; crew regens +1.5 Energy/sec in combat.',
    },
    {
      id: 'chloe_morale_boost',
      name: 'Morale Boost',
      unlockLevel: 10,
      description:
        'Sugar Rush lasts 4s longer and also restores +15 Energy to standing allies.',
    },
    {
      id: 'chloe_second_wind',
      name: 'Second Wind',
      unlockLevel: 15,
      description:
        'Fresh Bun heals +30% extra Energy on allies below 50% Energy.',
    },
    {
      id: 'chloe_bakery_aroma',
      name: 'Bakery Aroma',
      unlockLevel: 20,
      description: 'Whole crew takes 12% less static damage from glitches.',
    },
    {
      id: 'chloe_cocoa_thermos',
      name: 'Cocoa Thermos',
      unlockLevel: 25,
      description: 'Fresh Bun also restores +10 Focus to the healed ally.',
    },
    {
      id: 'chloe_heart_of_oakridge',
      name: 'Heart of Oakridge',
      unlockLevel: 30,
      description:
        'Crew regens +3 Energy/sec in combat and Snacks heal +40% more.',
    },
  ],
  sam: [
    {
      id: 'sam_chain_oil',
      name: 'Chain Oil',
      unlockLevel: 5,
      description:
        "Sam starts combat at 75% ATB and charges ATB 15% faster.",
    },
    {
      id: 'sam_slipstream',
      name: 'Slipstream',
      unlockLevel: 10,
      description: 'Sam gains +12% dodge chance against incoming attacks.',
    },
    {
      id: 'sam_torque_wrench',
      name: 'Torque Wrench',
      unlockLevel: 15,
      description:
        'Wrench Spin deals +22% Hustle damage with heavier knockback.',
    },
    {
      id: 'sam_drafting_pack',
      name: 'Drafting Pack',
      unlockLevel: 20,
      description: 'Whole crew charges ATB 10% faster in combat.',
    },
    {
      id: 'sam_turbo_pedal',
      name: 'Turbo Pedal',
      unlockLevel: 25,
      description: "Quick Pedal also boosts Sam's Hustle by +30% for 8.5s.",
    },
    {
      id: 'sam_street_phantom',
      name: 'Street Phantom',
      unlockLevel: 30,
      description:
        'Sam gains +22% total dodge chance and +15% Crit chance.',
    },
  ],
};

export function computeStatsAtLevel(kidId: KidId, level: number): KidStats {
  const base = PARTY_BY_ID[kidId].stats;
  const rates = KID_GROWTH_RATES[kidId];
  const lvlGain = Math.max(0, Math.min(MAX_LEVEL, level) - 1);

  const maxEnergy = base.maxEnergy + Math.floor(lvlGain * rates.energy);
  const maxFocus = base.maxFocus + Math.floor(lvlGain * rates.focus);
  return {
    energy: maxEnergy,
    maxEnergy,
    focus: maxFocus,
    maxFocus,
    hustle: base.hustle + Math.floor(lvlGain * rates.hustle),
    grit: base.grit + Math.floor(lvlGain * rates.grit),
    tech: base.tech + Math.floor(lvlGain * rates.tech),
    reflex: base.reflex + Math.floor(lvlGain * rates.reflex),
    vibe: base.vibe + Math.floor(lvlGain * rates.vibe),
  };
}

export function computeStatDelta(
  kidId: KidId,
  oldLevel: number,
  newLevel: number
): Partial<Record<StatKey, number>> {
  const prev = computeStatsAtLevel(kidId, oldLevel);
  const next = computeStatsAtLevel(kidId, newLevel);
  const gains: Partial<Record<StatKey, number>> = {};

  const pairs: Array<[StatKey, number]> = [
    ['energy', next.maxEnergy - prev.maxEnergy],
    ['focus', next.maxFocus - prev.maxFocus],
    ['hustle', next.hustle - prev.hustle],
    ['grit', next.grit - prev.grit],
    ['tech', next.tech - prev.tech],
    ['reflex', next.reflex - prev.reflex],
    ['vibe', next.vibe - prev.vibe],
  ];

  for (const [k, diff] of pairs) {
    if (diff > 0) gains[k] = diff;
  }
  return gains;
}

export function getUnlockedTraits(kidId: KidId, level: number): PassiveTrait[] {
  return KID_PASSIVE_TRAITS[kidId].filter((t) => level >= t.unlockLevel);
}

export function getNewlyUnlockedTraits(
  kidId: KidId,
  oldLevel: number,
  newLevel: number
): PassiveTrait[] {
  return KID_PASSIVE_TRAITS[kidId].filter(
    (t) => t.unlockLevel > oldLevel && t.unlockLevel <= newLevel
  );
}

export function getAllTraits(kidId: KidId): PassiveTrait[] {
  return KID_PASSIVE_TRAITS[kidId];
}

export function getStatBarScale(key: StatKey, currentVal: number): number {
  if (key === 'energy') return Math.max(120, Math.ceil(currentVal / 40) * 40);
  if (key === 'focus') return Math.max(80, Math.ceil(currentVal / 30) * 30);
  return Math.max(30, Math.ceil(currentVal / 20) * 20);
}
