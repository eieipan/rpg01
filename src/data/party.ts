import { KidId, KidProfile, StatMeta } from '../types';

export const MODERN_STATS: StatMeta[] = [
  {
    key: 'energy',
    label: 'Energy',
    classicEquiv: 'HP',
    color: '#34d399',
    maxScale: 120,
    description:
      'Battery & stamina. If Energy hits zero, you are knocked out and need a quick nap.',
  },
  {
    key: 'focus',
    label: 'Focus',
    classicEquiv: 'MP',
    color: '#38bdf8',
    maxScale: 80,
    description:
      'Mental bandwidth & data. Spent to power special skills, gadgets, and scans.',
  },
  {
    key: 'hustle',
    label: 'Hustle',
    classicEquiv: 'ATK',
    color: '#fb7185',
    maxScale: 30,
    description:
      'Physical & everyday tool impact power for crates, wrenches, and swings.',
  },
  {
    key: 'grit',
    label: 'Grit',
    classicEquiv: 'DEF',
    color: '#f59e0b',
    maxScale: 30,
    description:
      'Neighborhood toughness & resilience that reduces incoming static damage.',
  },
  {
    key: 'tech',
    label: 'Tech',
    classicEquiv: 'MAG',
    color: '#a78bfa',
    maxScale: 30,
    description:
      'IQ, gadgetry & coding power for elemental zaps, debugging, and hacks.',
  },
  {
    key: 'reflex',
    label: 'Reflex',
    classicEquiv: 'SPD',
    color: '#2dd4bf',
    maxScale: 30,
    description:
      'Quick footwork, dodge timing, and action rate around Oakridge.',
  },
  {
    key: 'vibe',
    label: 'Vibe',
    classicEquiv: 'LUK',
    color: '#facc15',
    maxScale: 30,
    description:
      'Neighborhood clout & charm—boosts crit odds, rare drops, and bakery discounts.',
  },
];

export const PARTY_KIDS: KidProfile[] = [
  {
    id: 'leo',
    index: 1,
    name: 'Leo',
    title: "Store Owner's Son",
    role: 'Supplier / Brawler',
    accentColor: '#f97316',
    portraitPath: 'assets/portraits/leo.png',
    spriteKey: 'kid_leo',
    spritePath: 'assets/sprites/leo_sheet_4x4.png',
    frameSize: 512,
    highlightStats: ['hustle', 'vibe'],
    skills: [
      {
        name: 'Barcode Bonk',
        tag: 'ATK',
        focusCost: 0,
        description:
          'Swings his heavy handheld scanner for crisp Hustle damage with extra Vibe crit odds.',
      },
      {
        name: 'Restock Toss',
        tag: 'ATK',
        focusCost: 6,
        description:
          'Hurls a flying snack-crate lid that ricochets across glitched targets.',
      },
    ],
    traits: ['Street-Smart', 'Bargain Hunter'],
    tools: ['Barcode Scanner', 'Rolling Crate Lid'],
    bio: 'Knows every shortcut behind the Corner Store. Brings unmatched Hustle and neighborhood Vibe to lead the Oakridge crew.',
    stats: {
      energy: 104,
      maxEnergy: 104,
      focus: 44,
      maxFocus: 44,
      hustle: 27,
      grit: 20,
      tech: 14,
      reflex: 18,
      vibe: 28,
    },
  },
  {
    id: 'maya',
    index: 2,
    name: 'Maya',
    title: "Teacher's Niece",
    role: 'Strategist / Debuffer',
    accentColor: '#14b8a6',
    portraitPath: 'assets/portraits/maya.png',
    spriteKey: 'kid_maya',
    spritePath: 'assets/sprites/maya_sheet_4x4.png',
    frameSize: 512,
    highlightStats: ['tech', 'focus'],
    skills: [
      {
        name: 'Pop Quiz',
        tag: 'DEBUFF',
        focusCost: 8,
        description:
          'Stumps a glitched foe with a surprise quiz, sharply lowering their Grit and Tech.',
      },
      {
        name: 'Red Pen Strike',
        tag: 'TECH',
        focusCost: 6,
        description:
          'Marks an anomaly’s weak point with a razor-sharp red pen precision slash.',
      },
    ],
    traits: ['Organized', 'Weak-Point Spotter'],
    tools: ['Red Grading Pen', 'Laser Pointer', 'Flashcard Deck'],
    bio: 'Maps every glitch anomaly in her color-coded binder. High Tech and deep Focus let her dissect static puzzles fast.',
    stats: {
      energy: 88,
      maxEnergy: 88,
      focus: 76,
      maxFocus: 76,
      hustle: 14,
      grit: 16,
      tech: 27,
      reflex: 18,
      vibe: 19,
    },
  },
  {
    id: 'toby',
    index: 3,
    name: 'Toby',
    title: 'Arcade Kid',
    role: 'Gadgeteer / Zap Mage',
    accentColor: '#eab308',
    portraitPath: 'assets/portraits/toby.png',
    spriteKey: 'kid_toby',
    spritePath: 'assets/sprites/toby_sheet_4x4.png',
    frameSize: 512,
    highlightStats: ['tech', 'reflex'],
    skills: [
      {
        name: 'Overclock Zap',
        tag: 'TECH',
        focusCost: 9,
        description:
          'Fires a high-voltage arcade static bolt from his custom modded handheld rig.',
      },
      {
        name: 'Flash Screen',
        tag: 'DEBUFF',
        focusCost: 7,
        description:
          'Blinds nearby glitches with a blinding CRT screen flash, disrupting their Reflex.',
      },
    ],
    traits: ['Fast Thinker', 'High-Voltage Modder'],
    tools: ['Modded Handheld Rig', 'Overclocked Battery Pack'],
    bio: 'Grew up soldering joysticks at the Rooftop Arcade. Combines top-tier Tech with twitchy Reflex to out-zap static surges.',
    stats: {
      energy: 84,
      maxEnergy: 84,
      focus: 68,
      maxFocus: 68,
      hustle: 15,
      grit: 14,
      tech: 28,
      reflex: 27,
      vibe: 18,
    },
  },
  {
    id: 'chloe',
    index: 4,
    name: 'Chloe',
    title: 'Bakery Daughter',
    role: 'Healer / Support',
    accentColor: '#f472b6',
    portraitPath: 'assets/portraits/chloe.png',
    spriteKey: 'kid_chloe',
    spritePath: 'assets/sprites/chloe_sheet_4x4.png',
    frameSize: 512,
    highlightStats: ['energy', 'grit'],
    skills: [
      {
        name: 'Fresh Bun',
        tag: 'HEAL',
        focusCost: 8,
        description:
          'Shares a warm oven-fresh cinnamon bun to restore an ally’s Energy.',
      },
      {
        name: 'Sugar Rush',
        tag: 'BUFF',
        focusCost: 10,
        description:
          'Supercharges a teammate’s Hustle and Reflex with frosted pastry hype.',
      },
    ],
    traits: ['Calming Presence', 'Morale Booster'],
    tools: ['Warm Cinnamon Buns', 'Cocoa Thermos'],
    bio: 'Up at 5 AM helping at the bakery every morning. Packed with unmatched Energy and steady Grit to keep the whole crew standing.',
    stats: {
      energy: 118,
      maxEnergy: 118,
      focus: 62,
      maxFocus: 62,
      hustle: 14,
      grit: 27,
      tech: 17,
      reflex: 15,
      vibe: 24,
    },
  },
  {
    id: 'sam',
    index: 5,
    name: 'Sam',
    title: 'Bike Shop Kid',
    role: 'Scout / Speedster',
    accentColor: '#fb923c',
    portraitPath: 'assets/portraits/sam.png',
    spriteKey: 'kid_sam',
    spritePath: 'assets/sprites/sam_sheet_4x4.png',
    frameSize: 512,
    highlightStats: ['reflex', 'hustle'],
    skills: [
      {
        name: 'Wrench Spin',
        tag: 'ATK',
        focusCost: 7,
        description:
          'Whirls a heavy socket wrench in a rapid 360-degree sweep for heavy Hustle impact.',
      },
      {
        name: 'Quick Pedal',
        tag: 'BUFF',
        focusCost: 6,
        description:
          'Shifts into high gear for an instant burst of Reflex and dodge momentum.',
      },
    ],
    traits: ['Agile', 'First-Strike Scout'],
    tools: ['Socket Wrench', 'Bike Chain Whip', 'Skate Shoes'],
    bio: 'Fastest kid on Oakridge sidewalks. Pairs blazing Reflex with gritty Bike Shop Hustle to strike first and dodge static.',
    stats: {
      energy: 94,
      maxEnergy: 94,
      focus: 48,
      maxFocus: 48,
      hustle: 26,
      grit: 17,
      tech: 16,
      reflex: 29,
      vibe: 20,
    },
  },
];

export const PARTY_BY_ID: Record<KidId, KidProfile> = PARTY_KIDS.reduce(
  (acc, kid) => {
    acc[kid.id] = kid;
    return acc;
  },
  {} as Record<KidId, KidProfile>
);
