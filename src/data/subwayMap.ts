import { EnemySpawnDef, SolidRect } from '../types';

export const SUBWAY_WIDTH = 1280;
export const SUBWAY_HEIGHT = 960;

// Player spawns at the foot of the south concourse stairs facing north into the station
export const SUBWAY_PLAYER_SPAWN = { x: 640, y: 804 };

// Where the player exits back onto the Subway Underpass plaza in SE Oakridge
export const OAKRIDGE_SUBWAY_EXIT_POS = { x: 1870, y: 1584 };

export interface RogueTurnstileDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  idleDuration: number;
  telegraphDuration: number;
  activeDuration: number;
  phaseOffset: number;
  damage: number;
}

export interface SubwayLightDef {
  id: string;
  x: number;
  y: number;
  width: number;
  flickerSpeed: number;
  phase: number;
}

export interface SubwayPickupDef {
  id: string;
  type: 'pocket_change' | 'scrap_parts';
  x: number;
  y: number;
  amount: number;
}

export interface SubwayInteractableDef {
  id: 'subway_exit' | 'subway_ticket_booth' | 'subway_signal_node';
  name: string;
  x: number;
  y: number;
  radius: number;
  isGlitch?: boolean;
  prompt: string;
}

// Signal Node #2 (Subway Relay) perched at the north end of the underground platform
export const SUBWAY_SIGNAL_NODE_POS = { x: 640, y: 192 };

// Static tiled walls, ticket booths, turnstile gate dividers, and station pillars
export const SUBWAY_SOLIDS: SolidRect[] = [
  // Outer tiled tunnel walls
  { id: 'sub_wall_n', x: 0, y: 0, w: SUBWAY_WIDTH, h: 88 },
  { id: 'sub_wall_s_left', x: 0, y: 896, w: 556, h: 64 },
  { id: 'sub_wall_s_right', x: 724, y: 896, w: 556, h: 64 },
  { id: 'sub_wall_s_cap', x: 556, y: 924, w: 168, h: 36 },
  { id: 'sub_wall_w', x: 0, y: 0, w: 112, h: SUBWAY_HEIGHT },
  { id: 'sub_wall_e', x: SUBWAY_WIDTH - 112, y: 0, w: 112, h: SUBWAY_HEIGHT },

  // Ticket booths flanking the south concourse
  { id: 'sub_booth_west', x: 140, y: 718, w: 164, h: 74 },
  { id: 'sub_booth_east', x: 976, y: 718, w: 164, h: 74 },

  // South turnstile barrier row (y: 608..644) leaving 3 turnstile lanes at x=340, 640, 940
  { id: 'sub_gate_s1', x: 112, y: 608, w: 174, h: 36 },
  { id: 'sub_gate_s2', x: 394, y: 608, w: 192, h: 36 },
  { id: 'sub_gate_s3', x: 694, y: 608, w: 192, h: 36 },
  { id: 'sub_gate_s4', x: 994, y: 608, w: 174, h: 36 },

  // Mid-station tiled support columns
  { id: 'sub_pillar_w', x: 432, y: 454, w: 40, h: 48 },
  { id: 'sub_pillar_e', x: 808, y: 454, w: 40, h: 48 },

  // North turnstile barrier row (y: 318..354) leaving 2 turnstile lanes at x=480, 800
  { id: 'sub_gate_n1', x: 112, y: 318, w: 312, h: 36 },
  { id: 'sub_gate_n2', x: 536, y: 318, w: 208, h: 36 },
  { id: 'sub_gate_n3', x: 856, y: 318, w: 312, h: 36 },

  // North Signal Chamber side alcoves framing Signal Node #2
  { id: 'sub_chamber_w', x: 112, y: 88, w: 184, h: 164 },
  { id: 'sub_chamber_e', x: 984, y: 88, w: 184, h: 164 },
];

// 5 Rogue Turnstiles that periodically telegraph, spark, and spin — draining Battery (Energy) on contact
export const SUBWAY_TURNSTILES: RogueTurnstileDef[] = [
  // South concourse gate row (3 lanes, staggered phases so there is always a fair window)
  {
    id: 'ts_south_w',
    x: 340,
    y: 626,
    radius: 34,
    idleDuration: 2.0,
    telegraphDuration: 0.85,
    activeDuration: 1.45,
    phaseOffset: 0.0,
    damage: 14,
  },
  {
    id: 'ts_south_mid',
    x: 640,
    y: 626,
    radius: 34,
    idleDuration: 2.0,
    telegraphDuration: 0.85,
    activeDuration: 1.45,
    phaseOffset: 1.45,
    damage: 14,
  },
  {
    id: 'ts_south_e',
    x: 940,
    y: 626,
    radius: 34,
    idleDuration: 2.0,
    telegraphDuration: 0.85,
    activeDuration: 1.45,
    phaseOffset: 2.9,
    damage: 14,
  },
  // North platform gate row (2 lanes, tighter rhythm guarding Signal Node #2)
  {
    id: 'ts_north_w',
    x: 480,
    y: 336,
    radius: 34,
    idleDuration: 1.75,
    telegraphDuration: 0.8,
    activeDuration: 1.5,
    phaseOffset: 0.5,
    damage: 16,
  },
  {
    id: 'ts_north_e',
    x: 800,
    y: 336,
    radius: 34,
    idleDuration: 1.75,
    telegraphDuration: 0.8,
    activeDuration: 1.5,
    phaseOffset: 2.35,
    damage: 16,
  },
];

// Overhead flickering fluorescent light tubes casting pools onto the tiled floor
export const SUBWAY_LIGHTS: SubwayLightDef[] = [
  { id: 'fl_1', x: 340, y: 816, width: 140, flickerSpeed: 13.0, phase: 0.4 },
  { id: 'fl_2', x: 640, y: 742, width: 170, flickerSpeed: 9.5, phase: 1.7 },
  { id: 'fl_3', x: 940, y: 816, width: 140, flickerSpeed: 15.2, phase: 3.1 },
  { id: 'fl_4', x: 280, y: 485, width: 160, flickerSpeed: 11.8, phase: 2.3 },
  { id: 'fl_5', x: 640, y: 485, width: 180, flickerSpeed: 17.5, phase: 0.9 },
  { id: 'fl_6', x: 1000, y: 485, width: 160, flickerSpeed: 10.4, phase: 4.2 },
  { id: 'fl_7', x: 480, y: 218, width: 130, flickerSpeed: 14.3, phase: 1.1 },
  { id: 'fl_8', x: 800, y: 218, width: 130, flickerSpeed: 12.1, phase: 3.8 },
];

// Collectible Scrap Parts & Pocket Change scattered through the underpass
export const SUBWAY_PICKUPS: SubwayPickupDef[] = [
  { id: 'sub_pick_1', type: 'pocket_change', x: 410, y: 772, amount: 8 },
  { id: 'sub_pick_2', type: 'scrap_parts', x: 870, y: 772, amount: 1 },
  { id: 'sub_pick_3', type: 'scrap_parts', x: 188, y: 540, amount: 1 },
  { id: 'sub_pick_4', type: 'pocket_change', x: 1092, y: 540, amount: 10 },
  { id: 'sub_pick_5', type: 'scrap_parts', x: 216, y: 398, amount: 2 },
  { id: 'sub_pick_6', type: 'pocket_change', x: 1064, y: 398, amount: 12 },
  { id: 'sub_pick_7', type: 'scrap_parts', x: 432, y: 196, amount: 2 },
  { id: 'sub_pick_8', type: 'pocket_change', x: 848, y: 196, amount: 15 },
];

// Interactive points inside the Subway Underpass
export const SUBWAY_INTERACTABLES: SubwayInteractableDef[] = [
  {
    id: 'subway_exit',
    name: 'Exit to Oakridge',
    x: 640,
    y: 872,
    radius: 78,
    prompt: 'Exit to Oakridge',
  },
  {
    id: 'subway_ticket_booth',
    name: 'Subway Ticket Booth',
    x: 222,
    y: 786,
    radius: 92,
    prompt: 'Inspect Ticket Booth',
  },
  {
    id: 'subway_signal_node',
    name: 'Signal Node #2 (Subway Relay)',
    x: SUBWAY_SIGNAL_NODE_POS.x,
    y: SUBWAY_SIGNAL_NODE_POS.y + 18,
    radius: 88,
    isGlitch: true,
    prompt: 'Stabilize Subway Signal Node',
  },
];

// Glitch enemies patrolling the Subway Underpass tunnel & platform
export const SUBWAY_ENEMY_SPAWNS: EnemySpawnDef[] = [
  {
    id: 'slime_subway_w',
    archetype: 'buffer_slime',
    x: 275,
    y: 492,
    zoneLabel: 'Subway Underpass',
    mapId: 'subway',
  },
  {
    id: 'hound_subway_mid',
    archetype: 'cable_hound',
    x: 640,
    y: 472,
    zoneLabel: 'Subway Underpass',
    mapId: 'subway',
  },
  {
    id: 'drone_subway_e',
    archetype: 'rogue_drone',
    x: 995,
    y: 488,
    zoneLabel: 'Subway Underpass',
    mapId: 'subway',
  },
  {
    id: 'gremlin_subway_n',
    archetype: 'popup_gremlin',
    x: 640,
    y: 268,
    zoneLabel: 'Subway Underpass',
    mapId: 'subway',
  },
];
