export type KidId = 'leo' | 'maya' | 'toby' | 'chloe' | 'sam';

export type StatKey =
  | 'energy'
  | 'focus'
  | 'hustle'
  | 'grit'
  | 'tech'
  | 'reflex'
  | 'vibe';

export type StatusEffectId = 'low_battery' | 'distracted' | 'caffeinated' | 'muted';

export interface StatusEffectMeta {
  id: StatusEffectId;
  label: string;
  shortLabel: string;
  color: string;
  colorHex: number;
  isBuff: boolean;
  description: string;
}

export type LootType = 'pocket_change' | 'juice_box' | 'battery_pack' | 'scrap_parts';

export type ShopId = 'corner_store' | 'bike_shop';

export type ShopItemId =
  | 'juice_box'
  | 'battery_pack'
  | 'energy_bar'
  | 'cocoa_thermos';

export type GearSlotId =
  | 'weighted_backpack'
  | 'custom_sneakers'
  | 'reinforced_lunchbox'
  | 'modded_phone';

export type GearTiersMap = Record<GearSlotId, number>;

export interface ShopItemDef {
  id: ShopItemId;
  name: string;
  badge: string;
  badgeColor: string;
  basePrice: number;
  maxStack: number;
  effectTags: string[];
  description: string;
  hotkeyHint?: string;
  usableInModal?: boolean;
}

export interface GearTierDef {
  tier: number;
  name: string;
  bonus: number;
  costCoins: number;
  costScrap: number;
}

export interface GearSlotDef {
  id: GearSlotId;
  slotLabel: string;
  replacesLabel: string;
  stat: StatKey;
  accentColor: string;
  description: string;
  stockName: string;
  tiers: GearTierDef[];
}

export interface StatMeta {
  key: StatKey;
  label: string;
  classicEquiv: string;
  color: string;
  maxScale: number;
  description: string;
}

export interface KidStats {
  energy: number;
  maxEnergy: number;
  focus: number;
  maxFocus: number;
  hustle: number;
  grit: number;
  tech: number;
  reflex: number;
  vibe: number;
}

export interface StatGrowthRates {
  energy: number;
  focus: number;
  hustle: number;
  grit: number;
  tech: number;
  reflex: number;
  vibe: number;
}

export interface PassiveTrait {
  id: string;
  name: string;
  unlockLevel: number;
  description: string;
}

export interface LevelUpEvent {
  kidId: KidId;
  kidName: string;
  portraitPath: string;
  accentColor: string;
  oldLevel: number;
  newLevel: number;
  statGains: Partial<Record<StatKey, number>>;
  unlockedTraits: PassiveTrait[];
}

export interface KidSkill {
  name: string;
  tag: 'ATK' | 'TECH' | 'DEBUFF' | 'HEAL' | 'BUFF';
  focusCost: number;
  description: string;
}

export interface KidProfile {
  id: KidId;
  index: number;
  name: string;
  title: string;
  role: string;
  accentColor: string;
  portraitPath: string;
  spriteKey: string;
  spritePath: string;
  frameSize: number;
  highlightStats: [StatKey, StatKey];
  skills: KidSkill[];
  traits: string[];
  tools: string[];
  bio: string;
  stats: KidStats;
}

export type EnemyArchetypeId =
  | 'buffer_slime'
  | 'rogue_drone'
  | 'popup_gremlin'
  | 'cable_hound';

export interface EnemyArchetype {
  id: EnemyArchetypeId;
  name: string;
  roleTag: string;
  spriteKey: string;
  spritePath: string;
  scale: number;
  hover: boolean;
  maxHp: number;
  hustle: number;
  tech: number;
  grit: number;
  reflex: number;
  attackType: 'hustle' | 'tech';
  ranged: boolean;
  idealDist: number;
  triggerRadius: number;
  attackRange: number;
  moveSpeed: number;
  inflictsStatus?: StatusEffectId;
  statusChance?: number;
  statusDuration?: number;
  stealsCoins?: [number, number];
  rewardCoins: number;
  rewardXp: number;
  rewardScore: number;
  scrapRange: [number, number];
  accentColor: number;
}

export type MapId = 'oakridge' | 'arcade' | 'rooftop' | 'subway';

export type ParkSideQuestStage =
  | 'not_started'
  | 'collecting'
  | 'ready_to_turn_in'
  | 'completed';

export interface EnemySpawnDef {
  id: string;
  archetype: EnemyArchetypeId;
  x: number;
  y: number;
  zoneLabel: string;
  mapId?: MapId;
}

export interface SolidRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LandmarkZone {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  radius: number;
  isGlitch?: boolean;
  shopId?: ShopId;
  enterMap?: MapId;
  inspectPrompt: string;
  dialogueSpeaker: string;
  dialogueLines: string[];
}

export interface BuildingPlacement {
  id: string;
  key: string;
  path: string;
  x: number;
  y: number;
  scale: number;
  collider: {
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  };
  depthOffsetY?: number;
}

export interface PropPlacement {
  id: string;
  sheetKey: string;
  frame: number;
  x: number;
  y: number;
  scale: number;
  flipX?: boolean;
  collider?: {
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  };
}

export interface ZoneRegion {
  id: string;
  label: string;
  isGlitch?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ActiveStatusView {
  id: StatusEffectId;
  remaining: number;
}

export interface PartyMemberHudState {
  id: KidId;
  level: number;
  xp: number;
  xpToNext: number;
  totalXp: number;
  energy: number;
  maxEnergy: number;
  focus: number;
  maxFocus: number;
  stats: KidStats;
  unlockedTraits: PassiveTrait[];
  ko: boolean;
  buffed: boolean;
  statuses: ActiveStatusView[];
}

export interface CombatHudSnapshot {
  inCombat: boolean;
  engagedCount: number;
  targetName: string | null;
  targetHp: number;
  targetMaxHp: number;
  targetStatuses: ActiveStatusView[];
  coins: number;
  pocketChange: number;
  snacks: number;
  juiceBoxes: number;
  batteryPacks: number;
  energyBars: number;
  cocoaThermoses: number;
  scrapParts: number;
  gearTiers: GearTiersMap;
  gearBonuses: Partial<Record<StatKey, number>>;
  leoVibe: number;
  familyDiscountPct: number;
  defeatedCount: number;
  skillCooldowns: [number, number];
  healCooldown: number;
  batteryCooldown: number;
  party: PartyMemberHudState[];
}

export interface BossHudSnapshot {
  visible: boolean;
  name: string;
  subtitle: string;
  phase: 1 | 2;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldBroken: boolean;
  shieldWeakenedTimer: number;
  antennaNodesAlive: number;
  antennaNodesTotal: number;
  hintText: string;
  defeated: boolean;
}

export type SpeakerId =
  | KidId
  | 'leos_dad'
  | 'aunt_teacher'
  | 'boss_404_golem'
  | 'park_kid';

export interface SpeakerProfile {
  id: SpeakerId;
  name: string;
  roleTag: string;
  portraitPath: string;
  accentColor: string;
  blipPitch: number;
  isGlitched?: boolean;
}

export type MusicTrackId = 'calm_town' | 'glitch_tension' | 'boss_theme';
export type MusicMode = 'auto' | MusicTrackId;

export interface PayphoneKioskDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  radius: number;
}

export interface SaveSlotSummary {
  savedAt: string;
  kioskName: string;
  currentMap: MapId;
  zone: string;
  avgLevel: number;
  coins: number;
  scrapParts: number;
  questsCompleted: number;
  questsTotal: number;
  arcadeNodeRecovered: boolean;
  rooftopBossDefeated: boolean;
  score: number;
}

export interface SavedKidProgress {
  id: KidId;
  level: number;
  xp: number;
  totalXp: number;
  energy: number;
  focus: number;
  ko: boolean;
}

export interface SignalBreakSaveData {
  schemaVersion: number;
  savedAt: string;
  kioskName: string;
  currentMap: MapId;
  zone: string;
  playerX: number;
  playerY: number;
  facing: 'down' | 'left' | 'right' | 'up';
  activeKidId: KidId;
  partyOrder: KidId[];
  score: number;
  defeatedCount: number;
  pocketChange: number;
  juiceBoxes: number;
  batteryPacks: number;
  energyBars: number;
  cocoaThermoses: number;
  scrapParts: number;
  gearTiers: GearTiersMap;
  party: SavedKidProgress[];
  quests: QuestItem[];
  arcadePuzzleSolved: boolean;
  arcadeNodeRecovered: boolean;
  collectedArcadeTokens: string[];
  subwayNodeRecovered?: boolean;
  collectedSubwayPickups?: string[];
  subwayIntroPlayed?: boolean;
  parkQuestStage?: ParkSideQuestStage;
  collectedParkRelays?: string[];
  parkDiscountBonusPct?: number;
  rooftopBossDefeated: boolean;
  epilogueCompleted: boolean;
  scene2IntroPlayed: boolean;
  scene3IntroPlayed: boolean;
  musicMode: MusicMode;
}

export interface EpilogueSummary {
  avgLevel: number;
  score: number;
  defeatedEnemies: number;
  coins: number;
  scrapParts: number;
  arcadeNodeRecovered: boolean;
  questsCompleted: number;
  questsTotal: number;
}

export type CutsceneCue =
  | 'dad_beep'
  | 'maya_rush_in'
  | 'glitch_pulse'
  | 'kids_gather'
  | 'boss_roar'
  | 'tower_power_on'
  | 'epilogue_tower_pulse'
  | 'epilogue_dad_unfreeze'
  | 'epilogue_aunt_unfreeze'
  | 'epilogue_bakery_party';

export interface DialogueLine {
  speakerId: SpeakerId;
  emotion?: string;
  text: string;
  cue?: CutsceneCue;
}

export interface WorldNpcDef {
  id: string;
  speakerId: SpeakerId;
  name: string;
  spriteKey: string;
  spritePath: string;
  x: number;
  y: number;
  scale: number;
  radius: number;
  floatingTag: string;
  unfrozenTag?: string;
  hasPriceGun?: boolean;
  restocksShop?: boolean;
  isSideQuestNpc?: boolean;
  inspectPrompt: string;
  dialogueLines: DialogueLine[];
  unfrozenDialogueLines?: DialogueLine[];
}

export type QuestStatus = 'locked' | 'active' | 'completed';

export interface QuestItem {
  id: string;
  title: string;
  detail: string;
  status: QuestStatus;
  progress?: number;
  goal?: number;
}

export interface GameStateSnapshot {
  screen: 'title' | 'playing' | 'gameover';
  score: number;
  lives: number;
  coins: number;
  pocketChange: number;
  snacks: number;
  juiceBoxes: number;
  batteryPacks: number;
  energyBars: number;
  cocoaThermoses: number;
  scrapParts: number;
  gearTiers: GearTiersMap;
  familyDiscountPct: number;
  lootDropsCount: number;
  inCombat: boolean;
  engagedEnemies: number;
  defeatedEnemies: number;
  activeKid: KidId;
  partyOrder: KidId[];
  currentMap: MapId;
  zone: string;
  arcadePuzzleSolved: boolean;
  arcadeSwitchesLit: number;
  arcadeTokensCollected: number;
  arcadeNodeRecovered: boolean;
  subwayNodeRecovered: boolean;
  subwayPickupsCollected: number;
  subwayTurnstileHits: number;
  parkQuestStage: ParkSideQuestStage;
  parkRelaysCollected: number;
  rooftopBossPhase: 0 | 1 | 2;
  rooftopBossHp: number;
  rooftopBossMaxHp: number;
  rooftopBossShield: number;
  rooftopBossShieldBroken: boolean;
  rooftopAntennaNodesAlive: number;
  rooftopBossDefeated: boolean;
  partyModalOpen: boolean;
  shopOpen: ShopId | null;
  kioskOpen: boolean;
  levelUpOpen: boolean;
  dialogueOpen: boolean;
  cutsceneActive: boolean;
  epilogueCompleted: boolean;
  creditsOpen: boolean;
  hasSaveData: boolean;
  activeQuestTitle: string | null;
  quests: QuestItem[];
  muted: boolean;
  musicMode: MusicMode;
  currentMusicTrack: MusicTrackId;
  party: Array<{
    id: KidId;
    level: number;
    xp: number;
    xpToNext: number;
    energy: number;
    maxEnergy: number;
    focus: number;
    maxFocus: number;
    hustle: number;
    grit: number;
    tech: number;
    reflex: number;
    vibe: number;
    unlockedTraits: string[];
    statuses: StatusEffectId[];
  }>;
  player: {
    x: number;
    y: number;
    facing: 'down' | 'left' | 'right' | 'up';
    moving: boolean;
  };
  followers: Array<{
    id: KidId;
    x: number;
    y: number;
    facing: 'down' | 'left' | 'right' | 'up';
    moving: boolean;
  }>;
  enemies: Array<{
    id: string;
    mapId: MapId;
    archetype: EnemyArchetypeId;
    name: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    engaged: boolean;
    alive: boolean;
    statuses: StatusEffectId[];
  }>;
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startGame(): void;
  switchKid(id: KidId): void;
  togglePartyModal(force?: boolean): void;
  openShop(shopId: ShopId): void;
  closeShop(): void;
  buyShopItem(itemId: ShopItemId): boolean;
  useShopConsumable(itemId: 'energy_bar' | 'cocoa_thermos'): boolean;
  upgradeGear(slotId: GearSlotId): boolean;
  useSkill(slot: 0 | 1): boolean;
  useHealItem(): boolean;
  useBatteryPack(): boolean;
  grantXp(amount: number): LevelUpEvent[];
  dismissLevelUp(): void;
  advanceDialogue(): void;
  skipCutscene(): void;
  interact(): void;
  toggleQuestLog(force?: boolean): void;
  enterArcade(): void;
  exitArcade(): void;
  enterSubway(): void;
  exitSubway(): void;
  enterRooftop(): void;
  exitRooftop(): void;
  setMusicMode(mode: MusicMode): void;
  openKiosk(kioskId?: string): void;
  closeKiosk(): void;
  saveGame(): Promise<boolean>;
  loadGame(): Promise<boolean>;
  triggerEpilogue(): void;
  closeCredits(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
