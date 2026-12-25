import { SolidRect } from '../types';

export const ROOFTOP_WIDTH = 1120;
export const ROOFTOP_HEIGHT = 860;

// Player spawns on the south rooftop deck near the access hatch facing the 404 Golem
export const ROOFTOP_PLAYER_SPAWN = { x: 560, y: 678 };

// Where the player returns in Oakridge after descending from the Relay Tower Rooftop
export const OAKRIDGE_TOWER_EXIT_POS = { x: 1120, y: 1445 };

// Walkable concrete rooftop deck rectangle
export const ROOFTOP_DECK = {
  x: 112,
  y: 140,
  w: 896,
  h: 604,
};

// Wi-Fi Relay Dish landmark at the north edge of the rooftop
export const ROOFTOP_RELAY_DISH_POS = { x: 560, y: 192 };

// The 404 Golem boss arena anchor
export const BOSS_HOME_POS = { x: 560, y: 386 };

// Three exposed Antenna Nodes flanking The 404 Golem during Phase 1
export interface AntennaNodeDef {
  id: string;
  label: string;
  x: number;
  y: number;
  maxHp: number;
}

export const ANTENNA_NODE_DEFS: AntennaNodeDef[] = [
  { id: 'antenna_west', label: 'WEST ANTENNA NODE', x: 312, y: 462, maxHp: 135 },
  { id: 'antenna_east', label: 'EAST ANTENNA NODE', x: 808, y: 462, maxHp: 135 },
  { id: 'antenna_south', label: 'SOUTH ANTENNA NODE', x: 560, y: 548, maxHp: 145 },
];

export interface RooftopInteractableDef {
  id: 'rooftop_exit' | 'rooftop_relay_dish';
  name: string;
  x: number;
  y: number;
  radius: number;
  prompt: string;
}

export const ROOFTOP_INTERACTABLES: RooftopInteractableDef[] = [
  {
    id: 'rooftop_exit',
    name: 'Rooftop Access Hatch',
    x: 560,
    y: 726,
    radius: 76,
    prompt: 'Descend to Oakridge',
  },
  {
    id: 'rooftop_relay_dish',
    name: 'Oakridge Wi-Fi Relay Dish',
    x: 560,
    y: 235,
    radius: 100,
    prompt: 'Inspect Wi-Fi Relay Dish',
  },
];

// Perimeter rooftop railings & relay dish base solids
export const ROOFTOP_SOLIDS: SolidRect[] = [
  // North, South, West, East rooftop parapet railings
  { id: 'roof_rail_n', x: 0, y: 0, w: ROOFTOP_WIDTH, h: 144 },
  { id: 'roof_rail_s', x: 0, y: 744, w: ROOFTOP_WIDTH, h: ROOFTOP_HEIGHT - 744 },
  { id: 'roof_rail_w', x: 0, y: 0, w: 112, h: ROOFTOP_HEIGHT },
  { id: 'roof_rail_e', x: 1008, y: 0, w: ROOFTOP_WIDTH - 1008, h: ROOFTOP_HEIGHT },
  // Relay dish steel platform base
  { id: 'roof_dish_base', x: 478, y: 152, w: 164, h: 72 },
  // Corner AC/junction units for rooftop cover & silhouette variety
  { id: 'roof_unit_nw', x: 132, y: 164, w: 72, h: 52 },
  { id: 'roof_unit_ne', x: 916, y: 164, w: 72, h: 52 },
];
