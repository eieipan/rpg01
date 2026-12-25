import { EnemySpawnDef, SolidRect } from '../types';

export const ARCADE_WIDTH = 1120;
export const ARCADE_HEIGHT = 960;

// Player spawns just inside the south neon entrance mat
export const ARCADE_PLAYER_SPAWN = { x: 560, y: 786 };

// Where the player exits back onto the Rooftop Arcade plaza in Oakridge
export const OAKRIDGE_ARCADE_EXIT_POS = { x: 1890, y: 1005 };

export interface ArcadeCabinetPlacement {
  id: string;
  key: 'prop_arcade_cabinets' | 'prop_claw_machine' | 'prop_highscore_cabinet';
  frame?: number;
  x: number;
  y: number;
  scale: number;
  flipX?: boolean;
  isHero?: 'claw' | 'highscore';
  buzzColor: number;
  collider: {
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  };
}

export interface ArcadeNeonSignDef {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  colorHex: number;
  flickerSpeed: number;
  isBackRoomSign?: boolean;
}

export interface ArcadeTokenDef {
  id: string;
  x: number;
  y: number;
  value: number;
}

export interface PressureSwitchDef {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface ArcadeInteractableDef {
  id: 'arcade_exit' | 'arcade_claw' | 'arcade_highscore' | 'arcade_backroom_door' | 'arcade_signal_node';
  name: string;
  x: number;
  y: number;
  radius: number;
  isGlitch?: boolean;
  prompt: string;
}

// Back Room interior region (north wing behind the locked security door)
export const ARCADE_BACK_ROOM = {
  x: 340,
  y: 84,
  w: 440,
  h: 226,
};

// Locked security door rect in the partition wall between Main Floor and Back Room
export const ARCADE_BACK_DOOR_RECT: SolidRect = {
  id: 'arcade_backroom_door_solid',
  x: 500,
  y: 306,
  w: 120,
  h: 46,
};

// Static walls & partition dividers inside the Frozen Arcade
export const ARCADE_SOLIDS: SolidRect[] = [
  // Outer perimeter walls
  { id: 'arc_wall_n', x: 0, y: 0, w: ARCADE_WIDTH, h: 84 },
  { id: 'arc_wall_s_left', x: 0, y: 896, w: 484, h: 64 },
  { id: 'arc_wall_s_right', x: 636, y: 896, w: 484, h: 64 },
  { id: 'arc_wall_s_cap', x: 484, y: 924, w: 152, h: 36 },
  { id: 'arc_wall_w', x: 0, y: 0, w: 64, h: ARCADE_HEIGHT },
  { id: 'arc_wall_e', x: ARCADE_WIDTH - 64, y: 0, w: 64, h: ARCADE_HEIGHT },

  // North wing side walls framing the Back Room
  { id: 'arc_back_w', x: 64, y: 84, w: 276, h: 268 },
  { id: 'arc_back_e', x: 780, y: 84, w: 276, h: 268 },

  // Partition wall separating Main Floor from Back Room (leaves 120px doorway at x: 500..620)
  { id: 'arc_part_l', x: 340, y: 306, w: 160, h: 46 },
  { id: 'arc_part_r', x: 620, y: 306, w: 160, h: 46 },

  // Token exchange counter in SW corner
  { id: 'arc_counter_sw', x: 96, y: 778, w: 132, h: 52 },
];

// Buzzing retro arcade cabinets + the 2 story centerpiece machines
export const ARCADE_CABINETS: ArcadeCabinetPlacement[] = [
  // Hero prop: Old Claw Machine (west alcove)
  {
    id: 'cab_claw_machine',
    key: 'prop_claw_machine',
    x: 210,
    y: 486,
    scale: 0.44,
    isHero: 'claw',
    buzzColor: 0xe879f9,
    collider: { offsetX: 0, offsetY: -22, width: 64, height: 42 },
  },
  // Hero prop: High-Score Cabinet (east alcove, flipped so "HIGH SCORE" reads left-to-right)
  {
    id: 'cab_highscore',
    key: 'prop_highscore_cabinet',
    x: 910,
    y: 486,
    scale: 0.44,
    flipX: true,
    isHero: 'highscore',
    buzzColor: 0x22d3ee,
    collider: { offsetX: 0, offsetY: -22, width: 64, height: 42 },
  },

  // West wall cabinet row
  {
    id: 'cab_w1',
    key: 'prop_arcade_cabinets',
    frame: 0,
    x: 118,
    y: 590,
    scale: 0.25,
    flipX: true,
    buzzColor: 0xf43f5e,
    collider: { offsetX: 0, offsetY: -18, width: 52, height: 38 },
  },
  {
    id: 'cab_w2',
    key: 'prop_arcade_cabinets',
    frame: 1,
    x: 118,
    y: 684,
    scale: 0.25,
    buzzColor: 0x38bdf8,
    collider: { offsetX: 0, offsetY: -18, width: 52, height: 38 },
  },

  // East wall cabinet row
  {
    id: 'cab_e1',
    key: 'prop_arcade_cabinets',
    frame: 2,
    x: 1002,
    y: 590,
    scale: 0.25,
    flipX: true,
    buzzColor: 0xfacc15,
    collider: { offsetX: 0, offsetY: -18, width: 52, height: 38 },
  },
  {
    id: 'cab_e2',
    key: 'prop_arcade_cabinets',
    frame: 3,
    x: 1002,
    y: 684,
    scale: 0.25,
    flipX: true,
    buzzColor: 0xc084fc,
    collider: { offsetX: 0, offsetY: -18, width: 52, height: 38 },
  },

  // Center-south twin island cabinets (leaving wide aisles on left, center, and right)
  {
    id: 'cab_mid_l',
    key: 'prop_arcade_cabinets',
    frame: 1,
    x: 378,
    y: 695,
    scale: 0.24,
    buzzColor: 0x22d3ee,
    collider: { offsetX: 0, offsetY: -18, width: 50, height: 36 },
  },
  {
    id: 'cab_mid_r',
    key: 'prop_arcade_cabinets',
    frame: 2,
    x: 742,
    y: 695,
    scale: 0.24,
    flipX: true,
    buzzColor: 0xfacc15,
    collider: { offsetX: 0, offsetY: -18, width: 50, height: 36 },
  },

  // Back-room decorative server/pinball cabinet tucked on the side
  {
    id: 'cab_back_l',
    key: 'prop_arcade_cabinets',
    frame: 3,
    x: 396,
    y: 196,
    scale: 0.22,
    buzzColor: 0xc084fc,
    collider: { offsetX: 0, offsetY: -16, width: 46, height: 34 },
  },
  {
    id: 'cab_back_r',
    key: 'prop_arcade_cabinets',
    frame: 0,
    x: 724,
    y: 196,
    scale: 0.22,
    flipX: true,
    buzzColor: 0x38bdf8,
    collider: { offsetX: 0, offsetY: -16, width: 46, height: 34 },
  },
];

// Flickering environmental storytelling neon signs
export const ARCADE_NEON_SIGNS: ArcadeNeonSignDef[] = [
  {
    id: 'neon_claw',
    text: 'CLAW PRIZES',
    x: 205,
    y: 332,
    color: '#f472b6',
    colorHex: 0xf472b6,
    flickerSpeed: 11.5,
  },
  {
    id: 'neon_backroom',
    text: 'BACK ROOM • LOCKED',
    x: 560,
    y: 292,
    color: '#fb7185',
    colorHex: 0xfb7185,
    flickerSpeed: 7.5,
    isBackRoomSign: true,
  },
  {
    id: 'neon_highscore',
    text: 'HIGH SCORE 999990',
    x: 915,
    y: 332,
    color: '#22d3ee',
    colorHex: 0x22d3ee,
    flickerSpeed: 14.0,
  },
  {
    id: 'neon_tokens',
    text: 'TOKENS',
    x: 162,
    y: 758,
    color: '#fde047',
    colorHex: 0xfde047,
    flickerSpeed: 9.0,
  },
];

// Scattered collectible arcade tokens on the carpet
export const ARCADE_TOKENS: ArcadeTokenDef[] = [
  { id: 'tok_1', x: 460, y: 785, value: 5 },
  { id: 'tok_2', x: 660, y: 785, value: 5 },
  { id: 'tok_3', x: 255, y: 560, value: 5 },
  { id: 'tok_4', x: 865, y: 560, value: 5 },
  { id: 'tok_5', x: 470, y: 530, value: 5 },
  { id: 'tok_6', x: 650, y: 530, value: 5 },
  { id: 'tok_7', x: 465, y: 245, value: 10 },
  { id: 'tok_8', x: 655, y: 245, value: 10 },
];

// 3 linked floor pressure switches spaced 44px apart so the 5-kid caterpillar party activates all 3 together!
export const ARCADE_PRESSURE_SWITCHES: PressureSwitchDef[] = [
  { id: 'sw_left', x: 514, y: 438, radius: 28 },
  { id: 'sw_mid', x: 560, y: 438, radius: 28 },
  { id: 'sw_right', x: 606, y: 438, radius: 28 },
];

// Signal Node #1 position inside the Back Room
export const ARCADE_SIGNAL_NODE_POS = { x: 560, y: 214 };

// Interactive points inside the Frozen Arcade
export const ARCADE_INTERACTABLES: ArcadeInteractableDef[] = [
  {
    id: 'arcade_exit',
    name: 'Exit to Oakridge',
    x: 560,
    y: 874,
    radius: 76,
    prompt: 'Exit to Oakridge',
  },
  {
    id: 'arcade_claw',
    name: 'Old Claw Machine',
    x: 210,
    y: 506,
    radius: 86,
    isGlitch: true,
    prompt: 'Inspect Old Claw Machine',
  },
  {
    id: 'arcade_highscore',
    name: 'High-Score Cabinet',
    x: 910,
    y: 506,
    radius: 86,
    isGlitch: true,
    prompt: 'Inspect High-Score Cabinet',
  },
  {
    id: 'arcade_backroom_door',
    name: 'Locked Back Room Door',
    x: 560,
    y: 358,
    radius: 66,
    isGlitch: true,
    prompt: 'Check Back Room Door',
  },
  {
    id: 'arcade_signal_node',
    name: 'Signal Node #1 (Arcade Core)',
    x: ARCADE_SIGNAL_NODE_POS.x,
    y: ARCADE_SIGNAL_NODE_POS.y + 18,
    radius: 86,
    isGlitch: true,
    prompt: 'Stabilize Arcade Signal Node',
  },
];

// Glitch enemies patrolling the Frozen Arcade dungeon floor
export const ARCADE_ENEMY_SPAWNS: EnemySpawnDef[] = [
  {
    id: 'slime_arcade_w',
    archetype: 'buffer_slime',
    x: 255,
    y: 665,
    zoneLabel: 'The Frozen Arcade',
    mapId: 'arcade',
  },
  {
    id: 'gremlin_arcade_e',
    archetype: 'popup_gremlin',
    x: 865,
    y: 665,
    zoneLabel: 'The Frozen Arcade',
    mapId: 'arcade',
  },
  {
    id: 'drone_arcade_mid',
    archetype: 'rogue_drone',
    x: 560,
    y: 610,
    zoneLabel: 'The Frozen Arcade',
    mapId: 'arcade',
  },
  {
    id: 'hound_arcade_nw',
    archetype: 'cable_hound',
    x: 356,
    y: 500,
    zoneLabel: 'The Frozen Arcade',
    mapId: 'arcade',
  },
];
