import {
  deleteState,
  loadState,
  saveState,
} from '@pillowfort/web-kit/platform';
import { PARTY_KIDS } from './party';
import { computeStatsAtLevel, MAX_LEVEL } from './progression';
import { createInitialGearTiers, MAX_GEAR_TIER } from './shops';
import { createInitialQuests } from './story';
import { PLAYER_SPAWN } from './townMap';
import {
  GearTiersMap,
  KidId,
  MapId,
  MusicMode,
  ParkSideQuestStage,
  QuestItem,
  SavedKidProgress,
  SaveSlotSummary,
  SignalBreakSaveData,
} from '../types';

export const SAVE_STORAGE_KEY = 'signal_break_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

const VALID_KIDS: KidId[] = ['leo', 'maya', 'toby', 'chloe', 'sam'];
const VALID_MAPS: MapId[] = ['oakridge', 'arcade', 'rooftop', 'subway'];
const VALID_PARK_STAGES: ParkSideQuestStage[] = [
  'not_started',
  'collecting',
  'ready_to_turn_in',
  'completed',
];
const VALID_MUSIC_MODES: MusicMode[] = [
  'auto',
  'calm_town',
  'glitch_tension',
  'boss_theme',
];

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

export function hydrateSaveData(raw: unknown): SignalBreakSaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.savedAt !== 'string' || !r.savedAt) return null;

  const currentMap: MapId = VALID_MAPS.includes(r.currentMap as MapId)
    ? (r.currentMap as MapId)
    : 'oakridge';

  const activeKidId: KidId = VALID_KIDS.includes(r.activeKidId as KidId)
    ? (r.activeKidId as KidId)
    : 'leo';

  const rawOrder = Array.isArray(r.partyOrder)
    ? (r.partyOrder.filter((id) => VALID_KIDS.includes(id as KidId)) as KidId[])
    : [];
  const partyOrder: KidId[] = [activeKidId];
  for (const id of rawOrder) {
    if (!partyOrder.includes(id)) partyOrder.push(id);
  }
  for (const id of VALID_KIDS) {
    if (!partyOrder.includes(id)) partyOrder.push(id);
  }

  const rawGear =
    r.gearTiers && typeof r.gearTiers === 'object'
      ? (r.gearTiers as Record<string, unknown>)
      : {};
  const initGear = createInitialGearTiers();
  const gearTiers: GearTiersMap = {
    weighted_backpack: Math.round(
      clampNum(rawGear.weighted_backpack, initGear.weighted_backpack, 0, MAX_GEAR_TIER)
    ),
    custom_sneakers: Math.round(
      clampNum(rawGear.custom_sneakers, initGear.custom_sneakers, 0, MAX_GEAR_TIER)
    ),
    reinforced_lunchbox: Math.round(
      clampNum(
        rawGear.reinforced_lunchbox,
        initGear.reinforced_lunchbox,
        0,
        MAX_GEAR_TIER
      )
    ),
    modded_phone: Math.round(
      clampNum(rawGear.modded_phone, initGear.modded_phone, 0, MAX_GEAR_TIER)
    ),
  };

  const rawParty = Array.isArray(r.party) ? r.party : [];
  const party: SavedKidProgress[] = PARTY_KIDS.map((kid) => {
    const found = rawParty.find(
      (p) => p && typeof p === 'object' && (p as Record<string, unknown>).id === kid.id
    ) as Record<string, unknown> | undefined;
    const level = Math.round(clampNum(found?.level, 1, 1, MAX_LEVEL));
    const base = computeStatsAtLevel(kid.id, level);
    const maxEn = base.maxEnergy + 120;
    const maxFoc = base.maxFocus + 80;
    return {
      id: kid.id,
      level,
      xp: Math.round(clampNum(found?.xp, 0, 0, 999999)),
      totalXp: Math.round(clampNum(found?.totalXp, 0, 0, 9999999)),
      energy: clampNum(found?.energy, base.maxEnergy, 0, maxEn),
      focus: clampNum(found?.focus, base.maxFocus, 0, maxFoc),
      ko: Boolean(found?.ko),
    };
  });

  const baseQuests = createInitialQuests();
  const rawQuests = Array.isArray(r.quests) ? r.quests : [];
  const quests: QuestItem[] = baseQuests.map((bq) => {
    const fq = rawQuests.find(
      (q) => q && typeof q === 'object' && (q as Record<string, unknown>).id === bq.id
    ) as Record<string, unknown> | undefined;
    if (!fq) return { ...bq };
    const st = fq.status;
    const validStatus =
      st === 'locked' || st === 'active' || st === 'completed' ? st : bq.status;
    return {
      ...bq,
      status: validStatus,
      detail: typeof fq.detail === 'string' ? fq.detail : bq.detail,
      progress:
        typeof fq.progress === 'number' && Number.isFinite(fq.progress)
          ? fq.progress
          : bq.progress,
    };
  });

  const facing =
    r.facing === 'up' ||
    r.facing === 'down' ||
    r.facing === 'left' ||
    r.facing === 'right'
      ? r.facing
      : 'down';

  const musicMode: MusicMode = VALID_MUSIC_MODES.includes(r.musicMode as MusicMode)
    ? (r.musicMode as MusicMode)
    : 'auto';

  const collectedArcadeTokens = Array.isArray(r.collectedArcadeTokens)
    ? r.collectedArcadeTokens.filter((t): t is string => typeof t === 'string')
    : [];
  const collectedSubwayPickups = Array.isArray(r.collectedSubwayPickups)
    ? r.collectedSubwayPickups.filter((t): t is string => typeof t === 'string')
    : [];
  const collectedParkRelays = Array.isArray(r.collectedParkRelays)
    ? r.collectedParkRelays.filter((t): t is string => typeof t === 'string')
    : [];
  const parkQuestStage: ParkSideQuestStage = VALID_PARK_STAGES.includes(
    r.parkQuestStage as ParkSideQuestStage
  )
    ? (r.parkQuestStage as ParkSideQuestStage)
    : 'not_started';

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: r.savedAt,
    kioskName:
      typeof r.kioskName === 'string' && r.kioskName
        ? r.kioskName
        : 'Oakridge Payphone Kiosk',
    currentMap,
    zone: typeof r.zone === 'string' && r.zone ? r.zone : "LEO'S CORNER STORE",
    playerX: clampNum(r.playerX, PLAYER_SPAWN.x, 48, 2192),
    playerY: clampNum(r.playerY, PLAYER_SPAWN.y, 48, 1712),
    facing,
    activeKidId,
    partyOrder,
    score: Math.round(clampNum(r.score, 0, 0, 99999999)),
    defeatedCount: Math.round(clampNum(r.defeatedCount, 0, 0, 999999)),
    pocketChange: Math.round(clampNum(r.pocketChange, 25, 0, 999999)),
    juiceBoxes: Math.round(clampNum(r.juiceBoxes, 5, 0, 9)),
    batteryPacks: Math.round(clampNum(r.batteryPacks, 3, 0, 9)),
    energyBars: Math.round(clampNum(r.energyBars, 1, 0, 9)),
    cocoaThermoses: Math.round(clampNum(r.cocoaThermoses, 0, 0, 9)),
    scrapParts: Math.round(clampNum(r.scrapParts, 2, 0, 9999)),
    gearTiers,
    party,
    quests,
    arcadePuzzleSolved: Boolean(r.arcadePuzzleSolved),
    arcadeNodeRecovered: Boolean(r.arcadeNodeRecovered),
    collectedArcadeTokens,
    subwayNodeRecovered: Boolean(r.subwayNodeRecovered),
    collectedSubwayPickups,
    subwayIntroPlayed: Boolean(r.subwayIntroPlayed),
    parkQuestStage,
    collectedParkRelays,
    parkDiscountBonusPct: Math.round(clampNum(r.parkDiscountBonusPct, 0, 0, 15)),
    rooftopBossDefeated: Boolean(r.rooftopBossDefeated),
    epilogueCompleted: Boolean(r.epilogueCompleted),
    scene2IntroPlayed: Boolean(r.scene2IntroPlayed),
    scene3IntroPlayed: Boolean(r.scene3IntroPlayed),
    musicMode,
  };
}

export async function loadSaveData(): Promise<SignalBreakSaveData | null> {
  try {
    const raw = await loadState<SignalBreakSaveData | null>(
      SAVE_STORAGE_KEY,
      null
    );
    return hydrateSaveData(raw);
  } catch {
    return null;
  }
}

export async function writeSaveData(data: SignalBreakSaveData): Promise<boolean> {
  try {
    await saveState(SAVE_STORAGE_KEY, data);
    return true;
  } catch {
    return false;
  }
}

export async function clearSaveData(): Promise<void> {
  try {
    await deleteState(SAVE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function extractSaveSummary(data: SignalBreakSaveData): SaveSlotSummary {
  const totalLv = data.party.reduce((sum, k) => sum + k.level, 0);
  const avgLevel = Math.max(1, Math.round(totalLv / Math.max(1, data.party.length)));
  const questsCompleted = data.quests.filter((q) => q.status === 'completed').length;
  return {
    savedAt: data.savedAt,
    kioskName: data.kioskName,
    currentMap: data.currentMap,
    zone: data.zone,
    avgLevel,
    coins: data.pocketChange,
    scrapParts: data.scrapParts,
    questsCompleted,
    questsTotal: data.quests.length,
    arcadeNodeRecovered: data.arcadeNodeRecovered,
    rooftopBossDefeated: data.rooftopBossDefeated,
    score: data.score,
  };
}

export function formatSaveTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
