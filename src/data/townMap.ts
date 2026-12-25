import {
  BuildingPlacement,
  LandmarkZone,
  PayphoneKioskDef,
  PropPlacement,
  SolidRect,
  ZoneRegion,
} from '../types';

export const WORLD_WIDTH = 2240;
export const WORLD_HEIGHT = 1760;
export const TILE_SIZE = 32;

// Player starts on the sunny sidewalk right outside Leo's Corner Store
export const PLAYER_SPAWN = { x: 540, y: 500 };

// Road geometry used by both the ground canvas painter and zone detection
export const ROADS = {
  northAveY: 544, // horizontal road south of Corner Store & Bakery
  northAveH: 128,
  southAveY: 1184, // horizontal road south of Central Park
  southAveH: 128,
  westStX: 608, // vertical road west of Central Park
  westStW: 128,
  eastStX: 1504, // vertical road east of Central Park
  eastStW: 128,
};

// Central Park rectangle inside the road loop
export const CENTRAL_PARK = {
  x: 768,
  y: 704,
  w: 704,
  h: 448,
};

// Back Alleyway Glitch Zone (NE block behind Bakery & North of Rooftop Arcade)
export const ALLEYWAY_ZONE = {
  x: 1664,
  y: 128,
  w: 464,
  h: 356,
};

// Pond inside Central Park (solid water boundary)
export const PARK_POND = {
  x: 928,
  y: 800,
  w: 224,
  h: 128,
};

// Schoolyard basketball court (west block, south of school building)
export const SCHOOL_COURT = {
  x: 128,
  y: 1008,
  w: 384,
  h: 224,
};

// Glitch Zone visual anchors (Park Glitch, Alleyway Glitch, Wi-Fi Relay Tower, Subway Underpass)
export const GLITCH_ZONES = [
  { id: 'park_glitch', x: 1320, y: 940, radius: 145, intensity: 0.78 },
  { id: 'alley_glitch', x: 1895, y: 300, radius: 160, intensity: 0.9 },
  { id: 'tower_glitch', x: 1120, y: 1510, radius: 175, intensity: 1.0 },
  { id: 'subway_glitch', x: 1850, y: 1470, radius: 145, intensity: 0.72 },
];

export const BUILDINGS: BuildingPlacement[] = [
  {
    id: 'corner_store',
    key: 'bldg_cornerstore',
    path: 'assets/sprites/bldg_cornerstore.png',
    x: 340,
    y: 455,
    scale: 0.74,
    // Solid footprint covers the lower building wall so player can walk slightly behind the roofline
    collider: { offsetX: 0, offsetY: -62, width: 320, height: 124 },
  },
  {
    id: 'bakery',
    key: 'bldg_bakery',
    path: 'assets/sprites/bldg_bakery.png',
    x: 1120,
    y: 460,
    scale: 0.74,
    collider: { offsetX: 0, offsetY: -66, width: 244, height: 132 },
  },
  {
    id: 'arcade',
    key: 'bldg_arcade',
    path: 'assets/sprites/bldg_arcade.png',
    x: 1890,
    y: 950,
    scale: 0.76,
    collider: { offsetX: 0, offsetY: -68, width: 274, height: 136 },
  },
  {
    id: 'school',
    key: 'bldg_school',
    path: 'assets/sprites/bldg_school.png',
    x: 320,
    y: 945,
    scale: 0.82,
    collider: { offsetX: 0, offsetY: -64, width: 356, height: 128 },
  },
  {
    id: 'subway',
    key: 'bldg_subway',
    path: 'assets/sprites/bldg_subway.png',
    x: 1870,
    y: 1525,
    scale: 0.76,
    collider: { offsetX: 0, offsetY: -56, width: 244, height: 112 },
  },
  {
    id: 'bike_shop',
    key: 'bldg_bikeshop',
    path: 'assets/sprites/bldg_bikeshop.png',
    x: 330,
    y: 1525,
    scale: 0.74,
    collider: { offsetX: 0, offsetY: -62, width: 316, height: 124 },
  },
  {
    id: 'wifi_tower',
    key: 'prop_wifi_tower',
    path: 'assets/sprites/prop_wifi_tower.png',
    x: 1120,
    y: 1560,
    scale: 0.76,
    collider: { offsetX: 0, offsetY: -34, width: 116, height: 68 },
  },
];

export const PROPS: PropPlacement[] = [
  // Central Park trees & hedges
  { id: 'tree_p1', sheetKey: 'prop_trees', frame: 0, x: 830, y: 785, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_p2', sheetKey: 'prop_trees', frame: 1, x: 1390, y: 790, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_p3', sheetKey: 'prop_trees', frame: 0, x: 840, y: 1095, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_p4', sheetKey: 'prop_trees', frame: 1, x: 1380, y: 1090, scale: 0.44, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'bush_p1', sheetKey: 'prop_trees', frame: 2, x: 880, y: 735, scale: 0.3, collider: { offsetX: 0, offsetY: -12, width: 44, height: 24 } },
  { id: 'bush_p2', sheetKey: 'prop_trees', frame: 2, x: 1330, y: 735, scale: 0.3, collider: { offsetX: 0, offsetY: -12, width: 44, height: 24 } },
  { id: 'bush_p3', sheetKey: 'prop_trees', frame: 2, x: 1215, y: 895, scale: 0.3, collider: { offsetX: 0, offsetY: -12, width: 44, height: 24 } },

  // Perimeter neighborhood trees
  { id: 'tree_nw1', sheetKey: 'prop_trees', frame: 0, x: 110, y: 260, scale: 0.44, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_nw2', sheetKey: 'prop_trees', frame: 1, x: 110, y: 450, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_n1', sheetKey: 'prop_trees', frame: 0, x: 840, y: 310, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_n2', sheetKey: 'prop_trees', frame: 1, x: 1410, y: 310, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_ne1', sheetKey: 'prop_trees', frame: 0, x: 2170, y: 185, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_ne2', sheetKey: 'prop_trees', frame: 1, x: 2170, y: 430, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_sw1', sheetKey: 'prop_trees', frame: 0, x: 110, y: 1520, scale: 0.44, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_sw2', sheetKey: 'prop_trees', frame: 1, x: 545, y: 1540, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_s1', sheetKey: 'prop_trees', frame: 0, x: 860, y: 1590, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },
  { id: 'tree_s2', sheetKey: 'prop_trees', frame: 1, x: 1380, y: 1590, scale: 0.42, collider: { offsetX: 0, offsetY: -18, width: 42, height: 32 } },

  // Parked cars along curbs
  { id: 'car_red', sheetKey: 'prop_cars', frame: 0, x: 430, y: 584, scale: 0.34, collider: { offsetX: 0, offsetY: -20, width: 96, height: 42 } },
  { id: 'car_van', sheetKey: 'prop_cars', frame: 2, x: 1320, y: 584, scale: 0.34, flipX: true, collider: { offsetX: 0, offsetY: -22, width: 104, height: 46 } },
  { id: 'car_blue', sheetKey: 'prop_cars', frame: 1, x: 1750, y: 1222, scale: 0.34, flipX: true, collider: { offsetX: 0, offsetY: -20, width: 98, height: 42 } },
  { id: 'car_red2', sheetKey: 'prop_cars', frame: 0, x: 900, y: 1280, scale: 0.34, collider: { offsetX: 0, offsetY: -20, width: 96, height: 42 } },
];

// Additional static collision rectangles (pond, schoolyard fence, tower perimeter fence, benches, alleyway dumpsters)
export const EXTRA_SOLIDS: SolidRect[] = [
  // Central Park pond water
  { id: 'pond_water', x: PARK_POND.x + 12, y: PARK_POND.y + 12, w: PARK_POND.w - 24, h: PARK_POND.h - 24 },

  // Schoolyard chain-link fence (left, bottom, right with wide opening on top-east side)
  { id: 'fence_school_w', x: 96, y: 988, w: 16, h: 276 },
  { id: 'fence_school_s', x: 96, y: 1248, w: 448, h: 16 },
  { id: 'fence_school_e_bottom', x: 528, y: 1128, w: 16, h: 136 },
  { id: 'fence_school_e_top', x: 528, y: 988, w: 16, h: 64 },

  // Wi-Fi Relay Tower utility fence (leaves front gate open so player can approach & inspect)
  { id: 'fence_tower_w', x: 984, y: 1410, w: 14, h: 200 },
  { id: 'fence_tower_e', x: 1242, y: 1410, w: 14, h: 200 },
  { id: 'fence_tower_s', x: 984, y: 1598, w: 272, h: 14 },

  // Back Alleyway perimeter walls & dumpsters (wide paths left open for sneaking around enemies)
  { id: 'fence_alley_n', x: 1664, y: 118, w: 464, h: 16 },
  { id: 'fence_alley_e', x: 2116, y: 128, w: 16, h: 356 },
  { id: 'dumpster_alley_1', x: 1848, y: 150, w: 72, h: 36 },
  { id: 'dumpster_alley_2', x: 2028, y: 396, w: 72, h: 36 },

  // Park benches
  { id: 'bench_1', x: 1216, y: 808, w: 68, h: 24 },
  { id: 'bench_2', x: 1004, y: 1036, w: 68, h: 24 },
];

// Named neighborhood regions for the dynamic top-center Zone Banner
export const ZONE_REGIONS: ZoneRegion[] = [
  { id: 'wifi_tower', label: 'WI-FI RELAY TOWER — GLITCH ZONE', isGlitch: true, x: 930, y: 1340, w: 380, h: 340 },
  { id: 'subway', label: 'SUBWAY UNDERPASS — STATIC ALERT', isGlitch: true, x: 1640, y: 1320, w: 500, h: 360 },
  { id: 'alleyway', label: 'BACK ALLEYWAY — GLITCH ZONE', isGlitch: true, x: 1640, y: 100, w: 510, h: 400 },
  { id: 'park_glitch', label: 'CENTRAL PARK — GLITCH ZONE', isGlitch: true, x: 1160, y: 700, w: 320, h: 460 },
  { id: 'park', label: 'OAKRIDGE CENTRAL PARK', x: 750, y: 690, w: 740, h: 480 },
  { id: 'corner_store', label: "LEO'S CORNER STORE", x: 64, y: 100, w: 540, h: 460 },
  { id: 'bike_shop', label: "SAM'S BIKE SHOP", x: 64, y: 1320, w: 540, h: 380 },
  { id: 'bakery', label: "CHLOE'S FAMILY BAKERY", x: 760, y: 100, w: 720, h: 460 },
  { id: 'schoolyard', label: 'OAKRIDGE SCHOOLYARD', x: 64, y: 680, w: 530, h: 640 },
  { id: 'arcade', label: 'ROOFTOP ARCADE PLAZA', x: 1630, y: 680, w: 520, h: 500 },
];

// Interactive Landmark inspection points (E / Space / Tap)
export const LANDMARKS: LandmarkZone[] = [
  {
    id: 'lm_cornerstore',
    name: "Leo's Corner Store",
    subtitle: 'Snacks, Drinks & Family Discount',
    x: 318,
    y: 486,
    radius: 92,
    shopId: 'corner_store',
    inspectPrompt: "Shop at Leo's Corner Store",
    dialogueSpeaker: 'Leo',
    dialogueLines: [
      "Welcome to Leo's Corner Store! Grab Juice Boxes, Battery Packs, and crew snacks with my Family Discount.",
    ],
  },
  {
    id: 'lm_bikeshop',
    name: "Sam's Bike Shop",
    subtitle: 'Modern Gear & Crafting Bench',
    x: 330,
    y: 1556,
    radius: 96,
    shopId: 'bike_shop',
    inspectPrompt: "Upgrade Gear at Sam's Bike Shop",
    dialogueSpeaker: 'Sam',
    dialogueLines: [
      "Welcome to Sam's Bike Shop! Bring Pocket Change and Scrap Parts to upgrade our backpacks, sneakers, lunchboxes, and phones!",
    ],
  },
  {
    id: 'lm_bakery',
    name: "Chloe's Bakery",
    subtitle: 'Warm Buns & Cocoa',
    x: 1120,
    y: 486,
    radius: 85,
    inspectPrompt: 'Inspect Bakery Window',
    dialogueSpeaker: 'Chloe',
    dialogueLines: [
      'Fresh cinnamon buns are still warm in the display case! My Sugar Rush skill gets the whole crew Caffeinated for faster Reflex and Crits.',
      'Grab a Juice Box [F] anytime our Energy dips, or a Battery Pack [G] to clear Low Battery and Muted!',
    ],
  },
  {
    id: 'lm_alleyway',
    name: 'Back Alleyway Glitch Zone',
    subtitle: 'Tangled Cables & Rogue Drones',
    x: 1895,
    y: 265,
    radius: 95,
    isGlitch: true,
    inspectPrompt: 'Inspect Back Alleyway',
    dialogueSpeaker: 'Sam',
    dialogueLines: [
      'Whoa—this back alley is crawling with Tangled Cable Hounds, Buffer Slimes, Pop-Up Gremlins, and Rogue Delivery Drones!',
      'Stay outside their glowing aggro rings to sneak by, or jump in to farm Pocket Change, Juice Boxes, Battery Packs, and Scrap Parts.',
    ],
  },
  {
    id: 'lm_park',
    name: 'Oakridge Central Park',
    subtitle: 'Park Glitch Zone',
    x: 1120,
    y: 960,
    radius: 95,
    inspectPrompt: 'Look Around Central Park',
    dialogueSpeaker: 'Maya',
    dialogueLines: [
      'Glitch anomalies have spilled into Central Park! Buffer Slimes cause Low Battery, while Pop-Up Gremlins steal Pocket Change and Distract us.',
      'Open our Party & Stats menu [TAB] to inspect our modern stats, Scrap Parts, and active status effects.',
    ],
  },
  {
    id: 'lm_schoolyard',
    name: 'Oakridge Schoolyard',
    subtitle: 'Fenced Court & Classrooms',
    x: 320,
    y: 976,
    radius: 95,
    inspectPrompt: 'Inspect Schoolyard',
    dialogueSpeaker: 'Maya',
    dialogueLines: [
      'Even during summer break, the school clock froze at 2:14 PM when the static hit. Rumor says a Signal Node drifted near the gym.',
      'My laser pointer and flashcard deck are ready whenever we track down the next Glitch Zone.',
    ],
  },
  {
    id: 'lm_arcade',
    name: 'The Frozen Arcade',
    subtitle: 'Scene 2 Dungeon • Neon Static',
    x: 1890,
    y: 980,
    radius: 96,
    isGlitch: true,
    enterMap: 'arcade',
    inspectPrompt: 'Enter The Frozen Arcade',
    dialogueSpeaker: 'Toby',
    dialogueLines: [
      'Whoa—the arcade marquees are flickering in sync with the Wi-Fi Relay Tower! Let’s head inside!',
    ],
  },
  {
    id: 'lm_subway',
    name: 'Subway Underpass',
    subtitle: 'Subway Dungeon • Rogue Turnstiles',
    x: 1870,
    y: 1555,
    radius: 98,
    isGlitch: true,
    enterMap: 'subway',
    inspectPrompt: 'Enter Subway Underpass',
    dialogueSpeaker: 'Sam',
    dialogueLines: [
      'Careful down there—the metro turnstiles are spinning on their own and sparking with digital static! Let’s head in!',
    ],
  },
  {
    id: 'lm_wifi_tower',
    name: 'Oakridge Wi-Fi Relay Tower',
    subtitle: 'Scene 3 Climax • Rooftop Boss Arena',
    x: 1120,
    y: 1470,
    radius: 120,
    isGlitch: true,
    enterMap: 'rooftop',
    inspectPrompt: 'Ascend to Relay Tower Rooftop',
    dialogueSpeaker: 'Toby',
    dialogueLines: [
      'SIGNAL ERROR // BOSS SIGNATURE DETECTED ON THE ROOFTOP! Let’s climb up and reboot the Wi-Fi Relay Tower!',
    ],
  },
];

// Payphone / Charging Station Save Kiosks placed across Oakridge
export const PAYPHONE_KIOSKS: PayphoneKioskDef[] = [
  {
    id: 'kiosk_cornerstore',
    name: 'Corner Store Payphone',
    subtitle: 'North Ave • Quick Charge & Save',
    x: 548,
    y: 462,
    radius: 78,
  },
  {
    id: 'kiosk_park',
    name: 'Central Park Charging Kiosk',
    subtitle: 'West Park Gate • Quick Charge & Save',
    x: 788,
    y: 936,
    radius: 78,
  },
  {
    id: 'kiosk_plaza',
    name: 'Arcade & Relay Plaza Kiosk',
    subtitle: 'East Ave • Quick Charge & Save',
    x: 1458,
    y: 1140,
    radius: 78,
  },
];

export interface ParkRelayDef {
  id: string;
  label: string;
  x: number;
  y: number;
}

// 3 Lost Signal Relays scattered around Oakridge Central Park for Benny's side quest
export const PARK_LOST_RELAYS: ParkRelayDef[] = [
  {
    id: 'park_relay_pond',
    label: 'Pondside Relay',
    x: 1040,
    y: 766,
  },
  {
    id: 'park_relay_bench',
    label: 'East Bench Relay',
    x: 1296,
    y: 822,
  },
  {
    id: 'park_relay_grove',
    label: 'South Grove Relay',
    x: 1218,
    y: 1094,
  },
];


