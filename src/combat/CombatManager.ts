import Phaser from 'phaser';
import { GameAudio } from '../audio';
import {
  ENEMY_ARCHETYPES,
  ENEMY_SPAWNS,
  STATUS_EFFECT_META,
} from '../data/enemies';
import { PARTY_BY_ID, PARTY_KIDS } from '../data/party';
import {
  computeStatDelta,
  computeStatsAtLevel,
  getNewlyUnlockedTraits,
  getUnlockedTraits,
  getXpForNextLevel,
  MAX_LEVEL,
} from '../data/progression';
import {
  computeGearStatBonuses,
  createInitialGearTiers,
  GEAR_SLOT_BY_ID,
  getDiscountedPrice,
  getFamilyDiscountPercent,
  MAX_GEAR_TIER,
  SHOP_ITEM_BY_ID,
} from '../data/shops';
import { ARCADE_ENEMY_SPAWNS } from '../data/arcadeMap';
import { SUBWAY_ENEMY_SPAWNS } from '../data/subwayMap';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../data/townMap';
import {
  BossDamageHitParty,
  BossTargetProxy,
  RooftopBossLayer,
} from '../scenes/RooftopBossLayer';
import {
  ActiveStatusView,
  CombatHudSnapshot,
  EnemyArchetype,
  EnemyArchetypeId,
  EnemySpawnDef,
  GearSlotId,
  GearTiersMap,
  KidId,
  KidStats,
  LevelUpEvent,
  LootType,
  MapId,
  PartyMemberHudState,
  ShopItemId,
  StatusEffectId,
} from '../types';

export interface PartyUnitRef {
  id: KidId;
  sprite: Phaser.GameObjects.Sprite;
  isLeader: boolean;
}

const ALL_STATUS_IDS: StatusEffectId[] = [
  'caffeinated',
  'low_battery',
  'distracted',
  'muted',
];

function createEmptyStatuses(): Record<StatusEffectId, number> {
  return {
    low_battery: 0,
    distracted: 0,
    caffeinated: 0,
    muted: 0,
  };
}

function getActiveStatusesList(
  map: Record<StatusEffectId, number>
): ActiveStatusView[] {
  const out: ActiveStatusView[] = [];
  for (const id of ALL_STATUS_IDS) {
    if (map[id] > 0.05) {
      out.push({ id, remaining: Math.ceil(map[id]) });
    }
  }
  return out;
}

interface PartyCombatState {
  id: KidId;
  level: number;
  xp: number;
  totalXp: number;
  stats: KidStats;
  energy: number;
  maxEnergy: number;
  focus: number;
  maxFocus: number;
  ko: boolean;
  atb: number;
  hustleBuffTimer: number;
  reflexBuffTimer: number;
  statuses: Record<StatusEffectId, number>;
  flashTimer: number;
  koLabel: Phaser.GameObjects.Text;
  statusLabel: Phaser.GameObjects.Text;
  barsGfx: Phaser.GameObjects.Graphics;
}

interface EnemyRuntime {
  def: EnemySpawnDef;
  archetype: EnemyArchetype;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  triggerRing: Phaser.GameObjects.Arc;
  barsGfx: Phaser.GameObjects.Graphics;
  nameText: Phaser.GameObjects.Text;
  alertText: Phaser.GameObjects.Text;
  statusText: Phaser.GameObjects.Text;
  hp: number;
  maxHp: number;
  alive: boolean;
  engaged: boolean;
  respawnTimer: number;
  attackTimer: number;
  attackInterval: number;
  flashTimer: number;
  knockVx: number;
  knockVy: number;
  gritDebuffTimer: number;
  techDebuffTimer: number;
  reflexDebuffTimer: number;
  statuses: Record<StatusEffectId, number>;
  stolenCoins: number;
  bobPhase: number;
  homeX: number;
  homeY: number;
}

interface LootDropRuntime {
  id: number;
  type: LootType;
  amount: number;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  baseY: number;
  bobPhase: number;
  age: number;
  collectibleAt: number;
}

export interface CombatCallbacks {
  onAutoSwitchLead: (nextKidId: KidId) => void;
  onPartyWipeRespawn: () => void;
  onToast: (message: string, tone?: 'info' | 'combat' | 'loot' | 'warn') => void;
  onLevelUp: (events: LevelUpEvent[]) => void;
}

const LOOT_FRAME_BY_TYPE: Record<LootType, number> = {
  pocket_change: 0,
  juice_box: 1,
  battery_pack: 2,
  scrap_parts: 3,
};

export class CombatManager {
  private scene: Phaser.Scene;
  private audio: GameAudio;
  private callbacks: CombatCallbacks;

  private partyState: Record<KidId, PartyCombatState>;
  private lastUnits: PartyUnitRef[] = [];
  private enemies: EnemyRuntime[] = [];
  private lootDrops: LootDropRuntime[] = [];
  private nextLootId = 1;
  private targetReticle!: Phaser.GameObjects.Arc;
  private primaryTarget: EnemyRuntime | null = null;
  private rooftopBoss: RooftopBossLayer | null = null;
  private primaryBossTarget: BossTargetProxy | null = null;

  private inCombat = false;
  private pocketChange = 25;
  private juiceBoxes = 5;
  private batteryPacks = 3;
  private energyBars = 1;
  private cocoaThermoses = 0;
  private scrapParts = 2;
  private gearTiers: GearTiersMap = createInitialGearTiers();
  private score = 0;
  private defeatedCount = 0;
  private skillCooldowns: [number, number] = [0, 0];
  private healCooldown = 0;
  private batteryCooldown = 0;
  private parkDiscountBonusPct = 0;
  private activeMap: MapId = 'oakridge';
  private mapWidth = WORLD_WIDTH;
  private mapHeight = WORLD_HEIGHT;
  private elapsed = 0;

  constructor(
    scene: Phaser.Scene,
    audio: GameAudio,
    callbacks: CombatCallbacks
  ) {
    this.scene = scene;
    this.audio = audio;
    this.callbacks = callbacks;

    this.partyState = {} as Record<KidId, PartyCombatState>;
    for (const kid of PARTY_KIDS) {
      const barsGfx = this.scene.add.graphics().setDepth(3500);
      const koLabel = this.scene.add
        .text(0, 0, 'Zzz', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '11px',
          color: '#fde047',
          stroke: '#0f172a',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(3600)
        .setVisible(false);

      const statusLabel = this.scene.add
        .text(0, 0, '', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '9px',
          color: '#22d3ee',
          stroke: '#0f172a',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(3620)
        .setVisible(false);

      const initStats = computeStatsAtLevel(kid.id, 1);
      this.partyState[kid.id] = {
        id: kid.id,
        level: 1,
        xp: 0,
        totalXp: 0,
        stats: initStats,
        energy: initStats.maxEnergy,
        maxEnergy: initStats.maxEnergy,
        focus: initStats.maxFocus,
        maxFocus: initStats.maxFocus,
        ko: false,
        atb: Math.random() * 0.25,
        hustleBuffTimer: 0,
        reflexBuffTimer: 0,
        statuses: createEmptyStatuses(),
        flashTimer: 0,
        koLabel,
        statusLabel,
        barsGfx,
      };
    }

    this.targetReticle = this.scene.add
      .circle(0, 0, 26, 0xf43f5e, 0.08)
      .setStrokeStyle(2.5, 0xfde047, 0.92)
      .setVisible(false)
      .setDepth(12);

    this.spawnAllEnemies();
  }

  private computeEffectiveStats(kidId: KidId, level: number): KidStats {
    const base = computeStatsAtLevel(kidId, level);
    const bonuses = computeGearStatBonuses(this.gearTiers);
    const maxEnergy = base.maxEnergy + (bonuses.energy ?? 0);
    const maxFocus = base.maxFocus + (bonuses.focus ?? 0);
    return {
      energy: maxEnergy,
      maxEnergy,
      focus: maxFocus,
      maxFocus,
      hustle: base.hustle + (bonuses.hustle ?? 0),
      grit: base.grit + (bonuses.grit ?? 0),
      tech: base.tech + (bonuses.tech ?? 0),
      reflex: base.reflex + (bonuses.reflex ?? 0),
      vibe: base.vibe + (bonuses.vibe ?? 0),
    };
  }

  private recomputeAllPartyStats(healMaxEnergyDelta = false): void {
    for (const kid of PARTY_KIDS) {
      const st = this.partyState[kid.id];
      const prevMaxEnergy = st.maxEnergy;
      const prevMaxFocus = st.maxFocus;
      const next = this.computeEffectiveStats(kid.id, st.level);
      st.stats = next;
      st.maxEnergy = next.maxEnergy;
      st.maxFocus = next.maxFocus;
      if (healMaxEnergyDelta && !st.ko) {
        const energyGain = Math.max(0, next.maxEnergy - prevMaxEnergy);
        const focusGain = Math.max(0, next.maxFocus - prevMaxFocus);
        st.energy = Math.min(st.maxEnergy, st.energy + energyGain);
        st.focus = Math.min(st.maxFocus, st.focus + focusGain);
      } else {
        st.energy = Math.min(st.maxEnergy, st.energy);
        st.focus = Math.min(st.maxFocus, st.focus);
      }
    }
  }

  private hasTrait(kidId: KidId, traitId: string): boolean {
    const level = this.partyState[kidId].level;
    return getUnlockedTraits(kidId, level).some((t) => t.id === traitId);
  }

  private spawnAllEnemies(): void {
    const allSpawns: EnemySpawnDef[] = [
      ...ENEMY_SPAWNS,
      ...ARCADE_ENEMY_SPAWNS,
      ...SUBWAY_ENEMY_SPAWNS,
    ];
    for (const def of allSpawns) {
      const arch = ENEMY_ARCHETYPES[def.archetype];
      const onActiveMap = (def.mapId ?? 'oakridge') === this.activeMap;

      const triggerRing = this.scene.add
        .circle(def.x, def.y, arch.triggerRadius, arch.accentColor, 0.04)
        .setStrokeStyle(2, arch.accentColor, 0.25)
        .setDepth(-3)
        .setAlpha(0)
        .setVisible(onActiveMap);

      const shadow = this.scene.add
        .ellipse(def.x, def.y + 4, 34, 14, 0x0f172a, 0.34)
        .setDepth(def.y - 2)
        .setVisible(onActiveMap);

      const sprite = this.scene.add
        .sprite(def.x, def.y, arch.spriteKey)
        .setOrigin(0.5, 0.9)
        .setScale(arch.scale)
        .setDepth(def.y)
        .setVisible(onActiveMap);

      const barsGfx = this.scene.add.graphics().setDepth(3500);
      const nameText = this.scene.add
        .text(def.x, def.y - 58, arch.name, {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '10px',
          color: '#f8fafc',
          stroke: '#0f172a',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(3550)
        .setVisible(false);

      const alertText = this.scene.add
        .text(def.x, def.y - 68, '!', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#f43f5e',
          stroke: '#0f172a',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 1)
        .setDepth(3650)
        .setVisible(false);

      const statusText = this.scene.add
        .text(def.x, def.y - 72, '', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '9px',
          color: '#fde047',
          stroke: '#0f172a',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(3560)
        .setVisible(false);

      this.enemies.push({
        def,
        archetype: arch,
        sprite,
        shadow,
        triggerRing,
        barsGfx,
        nameText,
        alertText,
        statusText,
        hp: arch.maxHp,
        maxHp: arch.maxHp,
        alive: true,
        engaged: false,
        respawnTimer: 0,
        attackTimer: 0.45 + Math.random() * 0.45,
        attackInterval: this.computeEnemyAttackInterval(arch.reflex),
        flashTimer: 0,
        knockVx: 0,
        knockVy: 0,
        gritDebuffTimer: 0,
        techDebuffTimer: 0,
        reflexDebuffTimer: 0,
        statuses: createEmptyStatuses(),
        stolenCoins: 0,
        bobPhase: Math.random() * Math.PI * 2,
        homeX: def.x,
        homeY: def.y,
      });
    }
  }

  setRooftopBossLayer(boss: RooftopBossLayer): void {
    this.rooftopBoss = boss;
  }

  setActiveMap(mapId: MapId, width: number, height: number): void {
    this.activeMap = mapId;
    this.mapWidth = width;
    this.mapHeight = height;
    this.inCombat = false;
    this.primaryTarget = null;
    this.primaryBossTarget = null;
    this.targetReticle.setVisible(false);

    for (const enemy of this.enemies) {
      const onMap = (enemy.def.mapId ?? 'oakridge') === mapId;
      enemy.engaged = false;
      enemy.barsGfx.clear();
      enemy.nameText.setVisible(false);
      enemy.alertText.setVisible(false);
      enemy.statusText.setVisible(false);
      enemy.triggerRing.setAlpha(0).setVisible(onMap);
      enemy.sprite.setVisible(onMap && enemy.alive);
      enemy.shadow.setVisible(onMap && enemy.alive);
    }

    // Clear uncollected floor loot drops from previous map
    for (const drop of this.lootDrops) {
      drop.sprite.destroy();
      drop.shadow.destroy();
    }
    this.lootDrops = [];
  }

  private computeEnemyAttackInterval(reflex: number): number {
    return Math.max(1.3, 2.8 - reflex * 0.045);
  }

  private computeKidAttackInterval(kidId: KidId): number {
    const st = this.partyState[kidId];
    let mult = st.reflexBuffTimer > 0 ? 1.25 : 1.0;
    if (st.statuses.caffeinated > 0) mult *= 1.45;
    if (st.statuses.low_battery > 0) mult *= 0.62;

    const effReflex = st.stats.reflex * mult;
    let interval = Math.max(0.52, 2.35 - Math.min(effReflex, 75) * 0.025);

    // Passive ATB speed traits
    if (kidId === 'sam' && this.hasTrait('sam', 'sam_chain_oil')) {
      interval /= 1.15;
    }
    if (kidId === 'toby' && this.hasTrait('toby', 'toby_turbo_solder')) {
      interval /= 1.18;
    }
    if (this.hasTrait('sam', 'sam_drafting_pack')) {
      interval /= 1.1;
    }
    return Math.max(0.45, interval);
  }

  private applyStatusToParty(
    kidId: KidId,
    statusId: StatusEffectId,
    duration: number,
    sprite?: Phaser.GameObjects.Sprite
  ): void {
    const st = this.partyState[kidId];
    if (st.ko) return;
    st.statuses[statusId] = Math.max(st.statuses[statusId], duration);

    const meta = STATUS_EFFECT_META[statusId];
    if (sprite) {
      this.spawnFloatingText(
        sprite.x,
        sprite.y - 62,
        `${meta.label.toUpperCase()}!`,
        meta.color,
        11
      );
      this.spawnRingVfx(sprite.x, sprite.y - 20, meta.colorHex, 34);
    }
  }

  private applyStatusToEnemy(
    enemy: EnemyRuntime,
    statusId: StatusEffectId,
    duration: number
  ): void {
    if (!enemy.alive) return;
    enemy.statuses[statusId] = Math.max(enemy.statuses[statusId], duration);
    const meta = STATUS_EFFECT_META[statusId];
    this.spawnFloatingText(
      enemy.sprite.x,
      enemy.sprite.y - 68,
      `${meta.shortLabel}!`,
      meta.color,
      11
    );
  }

  restockSnacksFromShop(shopName: string): boolean {
    const hasBargainHunter = this.hasTrait('leo', 'leo_bargain_hunter');
    const targetJuice = hasBargainHunter ? 7 : 5;
    const targetBatteries = hasBargainHunter ? 5 : 3;
    const needRestock =
      this.juiceBoxes < targetJuice || this.batteryPacks < targetBatteries;

    let refreshedAny = false;
    for (const kid of PARTY_KIDS) {
      const st = this.partyState[kid.id];
      const hasDebuff =
        st.statuses.low_battery > 0 ||
        st.statuses.distracted > 0 ||
        st.statuses.muted > 0;
      if (st.energy < st.maxEnergy || st.focus < st.maxFocus || st.ko || hasDebuff) {
        st.energy = st.maxEnergy;
        st.focus = st.maxFocus;
        st.ko = false;
        st.statuses.low_battery = 0;
        st.statuses.distracted = 0;
        st.statuses.muted = 0;
        refreshedAny = true;
      }
    }

    if (!needRestock) {
      if (refreshedAny) {
        this.audio.playHeal();
        this.callbacks.onToast(
          `Refreshed Energy, Focus & cleared statuses at ${shopName}!`,
          'loot'
        );
      }
      return refreshedAny;
    }

    this.juiceBoxes = Math.min(9, Math.max(this.juiceBoxes, targetJuice));
    this.batteryPacks = Math.min(9, Math.max(this.batteryPacks, targetBatteries));
    if (hasBargainHunter) {
      this.pocketChange += 20;
    }
    this.audio.playHeal();
    this.callbacks.onToast(
      hasBargainHunter
        ? `Bargain Hunter! Restocked ${this.juiceBoxes} Juice Boxes, ${this.batteryPacks} Battery Packs & +20¢ at ${shopName}!`
        : `Restocked ${this.juiceBoxes} Juice Boxes & ${this.batteryPacks} Battery Packs at ${shopName}!`,
      'loot'
    );
    return true;
  }

  update(
    dt: number,
    units: PartyUnitRef[],
    activeKidId: KidId,
    paused: boolean
  ): void {
    this.elapsed += dt;

    // Tick cooldowns
    if (!paused) {
      this.skillCooldowns[0] = Math.max(0, this.skillCooldowns[0] - dt);
      this.skillCooldowns[1] = Math.max(0, this.skillCooldowns[1] - dt);
      this.healCooldown = Math.max(0, this.healCooldown - dt);
      this.batteryCooldown = Math.max(0, this.batteryCooldown - dt);
    }

    const unitById = new Map<KidId, PartyUnitRef>();
    for (const u of units) {
      unitById.set(u.id, u);
    }

    const standingUnits = units.filter((u) => !this.partyState[u.id].ko);
    const leaderUnit = unitById.get(activeKidId) ?? units[0];

    // 1. Update enemies (aggro radius sneaking, movement, knockback, timers, status effects, respawns)
    const engagedList: EnemyRuntime[] = [];

    for (const enemy of this.enemies) {
      if ((enemy.def.mapId ?? 'oakridge') !== this.activeMap) {
        continue;
      }
      if (!enemy.alive) {
        enemy.barsGfx.clear();
        enemy.nameText.setVisible(false);
        enemy.alertText.setVisible(false);
        enemy.statusText.setVisible(false);
        enemy.triggerRing.setAlpha(0);
        if (!paused) {
          enemy.respawnTimer -= dt;
          if (enemy.respawnTimer <= 0 && leaderUnit) {
            const distFromLeader = Phaser.Math.Distance.Between(
              leaderUnit.sprite.x,
              leaderUnit.sprite.y,
              enemy.homeX,
              enemy.homeY
            );
            if (distFromLeader > enemy.archetype.triggerRadius + 95) {
              this.respawnEnemy(enemy);
            }
          }
        }
        continue;
      }

      // Tick enemy flash
      if (enemy.flashTimer > 0) {
        enemy.flashTimer -= dt;
        if (enemy.flashTimer <= 0) {
          enemy.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }

      // Tick enemy debuffs & modern statuses
      if (!paused) {
        enemy.gritDebuffTimer = Math.max(0, enemy.gritDebuffTimer - dt);
        enemy.techDebuffTimer = Math.max(0, enemy.techDebuffTimer - dt);
        enemy.reflexDebuffTimer = Math.max(0, enemy.reflexDebuffTimer - dt);
        for (const sid of ALL_STATUS_IDS) {
          enemy.statuses[sid] = Math.max(0, enemy.statuses[sid] - dt);
        }
      }

      // Apply knockback decay
      if (Math.hypot(enemy.knockVx, enemy.knockVy) > 4) {
        enemy.sprite.x = Phaser.Math.Clamp(
          enemy.sprite.x + enemy.knockVx * dt,
          72,
          this.mapWidth - 72
        );
        enemy.sprite.y = Phaser.Math.Clamp(
          enemy.sprite.y + enemy.knockVy * dt,
          72,
          this.mapHeight - 72
        );
        const decay = Math.pow(0.0015, dt);
        enemy.knockVx *= decay;
        enemy.knockVy *= decay;
      } else {
        enemy.knockVx = 0;
        enemy.knockVy = 0;
      }

      // Compute leader distance & nearest standing party member
      const leaderDist = leaderUnit
        ? Phaser.Math.Distance.Between(
            leaderUnit.sprite.x,
            leaderUnit.sprite.y,
            enemy.sprite.x,
            enemy.sprite.y
          )
        : Infinity;

      let nearestUnit: PartyUnitRef | null = null;
      let nearestDist = Infinity;
      for (const u of standingUnits) {
        const d = Phaser.Math.Distance.Between(
          u.sprite.x,
          u.sprite.y,
          enemy.sprite.x,
          enemy.sprite.y
        );
        if (d < nearestDist) {
          nearestDist = d;
          nearestUnit = u;
        }
      }

      // Fair sneaking aggro check:
      // Leader triggers at full triggerRadius; trailing followers only trigger at 0.8x radius
      // so careful players can sneak right along the outer edge of an aggro ring!
      const sneakTriggered =
        leaderDist <= enemy.archetype.triggerRadius ||
        nearestDist <= enemy.archetype.triggerRadius * 0.8;

      if (!paused && nearestUnit) {
        if (!enemy.engaged && sneakTriggered) {
          enemy.engaged = true;
          enemy.attackTimer = 0.65;
          this.audio.playProximityAlert();
          this.spawnFloatingText(
            enemy.sprite.x,
            enemy.sprite.y - 68,
            'ALERT!',
            '#fb7185',
            11
          );
        } else if (
          enemy.engaged &&
          nearestDist > enemy.archetype.triggerRadius * 2.0
        ) {
          enemy.engaged = false;
        }
      }

      // Subtle aggro radius ring + alert indicator (? near edge, ! when engaged)
      enemy.triggerRing.setPosition(enemy.sprite.x, enemy.sprite.y);
      const showRadiusDist = enemy.archetype.triggerRadius * 1.8;
      if (enemy.engaged) {
        const pulse = 0.55 + Math.sin(this.elapsed * 7) * 0.2;
        enemy.triggerRing
          .setStrokeStyle(2.5, 0xf43f5e, pulse)
          .setFillStyle(0xf43f5e, 0.07)
          .setAlpha(1);
        enemy.alertText
          .setText('!')
          .setColor('#f43f5e')
          .setPosition(
            enemy.sprite.x + 26,
            enemy.sprite.y - 52 + Math.sin(this.elapsed * 10) * 2
          )
          .setVisible(true);
      } else if (leaderDist < showRadiusDist) {
        const fade = Phaser.Math.Clamp(
          1 -
            (leaderDist - enemy.archetype.triggerRadius) /
              (enemy.archetype.triggerRadius * 0.8),
          0.16,
          0.7
        );
        enemy.triggerRing
          .setStrokeStyle(2, enemy.archetype.accentColor, fade)
          .setFillStyle(enemy.archetype.accentColor, 0.035)
          .setAlpha(fade);

        if (leaderDist < enemy.archetype.triggerRadius * 1.42) {
          enemy.alertText
            .setText('?')
            .setColor('#fde047')
            .setPosition(enemy.sprite.x, enemy.sprite.y - 54)
            .setVisible(true);
        } else {
          enemy.alertText.setVisible(false);
        }
      } else {
        enemy.triggerRing.setAlpha(0);
        enemy.alertText.setVisible(false);
      }

      // Enemy movement & idle bob
      enemy.bobPhase += dt * (enemy.archetype.hover ? 4.8 : 3.4);
      const bobY = enemy.archetype.hover
        ? Math.sin(enemy.bobPhase) * 5.0
        : Math.abs(Math.sin(enemy.bobPhase)) * -3.0;

      if (!paused) {
        if (enemy.engaged && nearestUnit) {
          engagedList.push(enemy);
          const idealDist = enemy.archetype.idealDist;
          const dx = nearestUnit.sprite.x - enemy.sprite.x;
          const dy = nearestUnit.sprite.y - enemy.sprite.y;
          const dist = Math.hypot(dx, dy);

          // Face target horizontally
          if (Math.abs(dx) > 6) {
            // Cable Hound default sprite faces right; flip when target is left
            if (enemy.archetype.id === 'cable_hound') {
              enemy.sprite.setFlipX(dx < 0);
            } else {
              enemy.sprite.setFlipX(dx < 0);
            }
          }

          const isSlowed =
            enemy.reflexDebuffTimer > 0 || enemy.statuses.low_battery > 0;
          const speed = enemy.archetype.moveSpeed * (isSlowed ? 0.62 : 1);

          if (dist > idealDist) {
            enemy.sprite.x = Phaser.Math.Clamp(
              enemy.sprite.x + (dx / dist) * speed * dt,
              72,
              this.mapWidth - 72
            );
            enemy.sprite.y = Phaser.Math.Clamp(
              enemy.sprite.y + (dy / dist) * speed * dt,
              72,
              this.mapHeight - 72
            );
          } else if (enemy.archetype.ranged && dist < idealDist * 0.62 && dist > 1) {
            // Ranged aerial drone & pop-up gremlin kite back slightly if crowded
            enemy.sprite.x = Phaser.Math.Clamp(
              enemy.sprite.x - (dx / dist) * (speed * 0.55) * dt,
              72,
              this.mapWidth - 72
            );
            enemy.sprite.y = Phaser.Math.Clamp(
              enemy.sprite.y - (dy / dist) * (speed * 0.55) * dt,
              72,
              this.mapHeight - 72
            );
          } else if (dist < 40 && dist > 1) {
            enemy.sprite.x -= (dx / dist) * 38 * dt;
            enemy.sprite.y -= (dy / dist) * 38 * dt;
          }

          // Enemy turn-timed counter-attack
          const slowMult = isSlowed ? 0.6 : 1.0;
          enemy.attackTimer -= dt * slowMult;
          if (enemy.attackTimer <= 0 && dist <= enemy.archetype.attackRange + 28) {
            enemy.attackTimer =
              enemy.attackInterval * (0.88 + Math.random() * 0.24);
            this.performEnemyAttack(enemy, nearestUnit);
          }
        } else {
          // Gentle tether back toward spawn patrol spot
          const hdx = enemy.homeX - enemy.sprite.x;
          const hdy = enemy.homeY - enemy.sprite.y;
          const hdist = Math.hypot(hdx, hdy);
          if (hdist > 8) {
            enemy.sprite.x += (hdx / hdist) * 36 * dt;
            enemy.sprite.y += (hdy / hdist) * 36 * dt;
          }
        }
      }

      // Sync shadow, depth, squash/stretch, and world-space HP bar
      enemy.shadow.setPosition(enemy.sprite.x, enemy.sprite.y + 4);
      enemy.shadow.setDepth(enemy.sprite.y - 2);
      enemy.sprite.setDepth(enemy.sprite.y);
      enemy.sprite.setScale(
        enemy.archetype.scale *
          (enemy.archetype.hover ? 1 : 1 + Math.sin(enemy.bobPhase * 2) * 0.035),
        enemy.archetype.scale *
          (enemy.archetype.hover ? 1 : 1 - Math.sin(enemy.bobPhase * 2) * 0.035)
      );
      enemy.sprite.setOrigin(0.5, 0.9 - bobY * 0.004);

      this.drawEnemyBar(enemy);
    }

    // 2. Update physical loot drops (bob, magnetize, collect)
    if (!paused && leaderUnit) {
      this.updateLootDrops(dt, leaderUnit);
    }

    // 3. Combat state transition & primary target selection
    this.lastUnits = units;
    const wasInCombat = this.inCombat;
    const bossFightActive =
      this.activeMap === 'rooftop' && Boolean(this.rooftopBoss?.isFightActive());

    if (bossFightActive && leaderUnit && this.rooftopBoss) {
      this.primaryBossTarget = this.rooftopBoss.getPrimaryTarget(
        leaderUnit.sprite.x,
        leaderUnit.sprite.y
      );
      this.primaryTarget = null;
      this.inCombat = Boolean(this.primaryBossTarget);
    } else {
      this.primaryBossTarget = null;
      this.inCombat = engagedList.length > 0;
    }

    // Sam Lv 5 "Chain Oil": start combat at 75% ATB
    if (!wasInCombat && this.inCombat && this.hasTrait('sam', 'sam_chain_oil')) {
      const samSt = this.partyState.sam;
      if (!samSt.ko) {
        samSt.atb = Math.max(samSt.atb, 0.75);
      }
    }

    if (!bossFightActive) {
      if (this.inCombat && leaderUnit) {
        let closest: EnemyRuntime | null = null;
        let bestDist = Infinity;
        for (const e of engagedList) {
          const d = Phaser.Math.Distance.Between(
            leaderUnit.sprite.x,
            leaderUnit.sprite.y,
            e.sprite.x,
            e.sprite.y
          );
          if (d < bestDist) {
            bestDist = d;
            closest = e;
          }
        }
        this.primaryTarget = closest;
      } else {
        this.primaryTarget = null;
      }
    }

    if (this.primaryBossTarget && bossFightActive) {
      const pulse = 1 + Math.sin(this.elapsed * 9) * 0.08;
      this.targetReticle
        .setPosition(this.primaryBossTarget.x, this.primaryBossTarget.y + 4)
        .setScale(this.primaryBossTarget.isAntennaNode ? pulse * 1.15 : pulse * 1.85)
        .setVisible(true);
    } else if (this.primaryTarget && this.primaryTarget.alive) {
      const pulse = 1 + Math.sin(this.elapsed * 9) * 0.08;
      this.targetReticle
        .setPosition(this.primaryTarget.sprite.x, this.primaryTarget.sprite.y + 2)
        .setScale(pulse)
        .setVisible(true);
    } else {
      this.targetReticle.setVisible(false);
    }

    // Wake up napping kids when combat ends!
    if (wasInCombat && !this.inCombat) {
      for (const u of units) {
        const st = this.partyState[u.id];
        if (st.ko) {
          st.ko = false;
          st.energy = Math.round(st.maxEnergy * 0.35);
          this.spawnFloatingText(
            u.sprite.x,
            u.sprite.y - 54,
            'AWAKE!',
            '#34d399',
            12
          );
        }
      }
    }

    // 4. Party member ATB auto-attacks, buffs, status timers, passive regen, hit flashes, & on-map bars
    const hasPowerBank = this.hasTrait('toby', 'toby_power_bank');
    const hasWarmOven = this.hasTrait('chloe', 'chloe_warm_oven');
    const hasHeartOfOakridge = this.hasTrait('chloe', 'chloe_heart_of_oakridge');
    const partyCombatEnergyRegen =
      (hasWarmOven ? 1.5 : 0) + (hasHeartOfOakridge ? 3.0 : 0);

    for (const u of units) {
      const st = this.partyState[u.id];

      if (st.flashTimer > 0) {
        st.flashTimer -= dt;
        if (st.flashTimer <= 0) {
          u.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }

      if (!paused) {
        st.hustleBuffTimer = Math.max(0, st.hustleBuffTimer - dt);
        st.reflexBuffTimer = Math.max(0, st.reflexBuffTimer - dt);
        for (const sid of ALL_STATUS_IDS) {
          st.statuses[sid] = Math.max(0, st.statuses[sid] - dt);
        }

        if (st.ko) {
          u.sprite.setAlpha(0.55);
          st.koLabel
            .setPosition(
              u.sprite.x + Math.sin(this.elapsed * 3) * 4,
              u.sprite.y - 52 + Math.cos(this.elapsed * 3) * 3
            )
            .setVisible(true);
        } else {
          u.sprite.setAlpha(1);
          st.koLabel.setVisible(false);

          const hasLiveTarget =
            (this.primaryTarget && this.primaryTarget.alive) ||
            (bossFightActive && Boolean(this.primaryBossTarget));

          if (this.inCombat && hasLiveTarget) {
            // Passive in-combat Focus & Energy regen traits
            if (u.id === 'toby' && this.hasTrait('toby', 'toby_fast_charge')) {
              st.focus = Math.min(st.maxFocus, st.focus + dt * 2.5);
            }
            if (hasPowerBank) {
              st.focus = Math.min(st.maxFocus, st.focus + dt * 1.2);
            }
            if (partyCombatEnergyRegen > 0) {
              st.energy = Math.min(
                st.maxEnergy,
                st.energy + dt * partyCombatEnergyRegen
              );
            }

            // Fill ATB based on Reflex stat + Caffeinated / Low Battery modifiers
            const interval = this.computeKidAttackInterval(u.id);
            st.atb = Math.min(1, st.atb + dt / interval);

            if (st.atb >= 1) {
              st.atb = 0;
              if (bossFightActive && this.primaryBossTarget) {
                this.performPartyAutoAttackOnBoss(u, this.primaryBossTarget);
              } else if (this.primaryTarget) {
                this.performPartyAutoAttack(u, this.primaryTarget);
              }
            }
          } else {
            // Out of combat: smooth neighborhood recovery & gently reset ATB
            st.atb = Math.max(0.15, st.atb - dt * 0.4);
            st.energy = Math.min(st.maxEnergy, st.energy + dt * 6.5);
            st.focus = Math.min(st.maxFocus, st.focus + dt * 5.0);
          }
        }
      }

      this.drawPartyUnitBars(u, st);
    }

    // Check party wipe
    if (!paused && this.inCombat) {
      const anyStanding = PARTY_KIDS.some((k) => !this.partyState[k.id].ko);
      if (!anyStanding) {
        this.handlePartyWipe();
      }
    }
  }

  private performPartyAutoAttackOnBoss(
    unit: PartyUnitRef,
    target: BossTargetProxy
  ): void {
    if (!this.rooftopBoss || !this.rooftopBoss.isFightActive()) return;
    const profile = PARTY_BY_ID[unit.id];
    const st = this.partyState[unit.id];

    // Distracted miss chance
    if (st.statuses.distracted > 0 && Math.random() < 0.35) {
      this.playUnitLunge(unit.sprite, target.x, target.y);
      this.spawnFloatingText(
        unit.sprite.x,
        unit.sprite.y - 48,
        'MISS! (DISTRACTED)',
        '#e879f9',
        11
      );
      this.audio.playClick();
      return;
    }

    const isTechAttacker = unit.id === 'maya' || unit.id === 'toby';
    const hustleBoost = st.hustleBuffTimer > 0 ? 1.3 : 1.0;
    let atkStat = isTechAttacker
      ? st.stats.tech
      : st.stats.hustle * hustleBoost;

    if (unit.id === 'leo' && this.hasTrait('leo', 'leo_crate_slammer')) atkStat *= 1.18;
    if (unit.id === 'leo' && this.hasTrait('leo', 'leo_cornerstore_legend')) atkStat *= 1.2;
    if (unit.id === 'toby' && this.hasTrait('toby', 'toby_overclocked')) atkStat *= 1.2;
    if (isTechAttacker && this.hasTrait('maya', 'maya_study_group')) atkStat *= 1.1;

    let baseDmg = Math.max(5, atkStat * 0.96 - target.grit * 0.35);
    if (target.gritDebuffed || target.distracted) {
      if (unit.id === 'maya' && this.hasTrait('maya', 'maya_weak_point_scan')) baseDmg *= 1.2;
      if (this.hasTrait('maya', 'maya_valedictorian')) baseDmg *= 1.15;
    }

    const variance = 0.9 + Math.random() * 0.2;
    let critChance = 0.08 + Math.min(0.45, (st.stats.vibe / 45) * 0.28);
    if (st.statuses.caffeinated > 0) critChance += 0.25;
    if (this.hasTrait('leo', 'leo_neighborhood_vip')) critChance += 0.05;
    if (unit.id === 'sam' && this.hasTrait('sam', 'sam_street_phantom')) critChance += 0.15;
    const isCrit = Math.random() < critChance;
    const dmg = Math.max(4, Math.round(baseDmg * variance * (isCrit ? 1.65 : 1)));

    // Restore Focus on auto-attack so Maya/party can reliably cast Pop Quiz & skills
    st.focus = Math.min(st.maxFocus, st.focus + 4);

    this.playUnitLunge(unit.sprite, target.x, target.y);
    const boltColor = Phaser.Display.Color.HexStringToColor(profile.accentColor).color;
    this.fireProjectileVfx(
      unit.sprite.x,
      unit.sprite.y - 26,
      target.x,
      target.y - 24,
      boltColor,
      isCrit ? 7 : 5
    );

    this.rooftopBoss.applyPartyDamage(
      target.id,
      dmg,
      isCrit,
      isTechAttacker ? '#c4b5fd' : '#ffffff'
    );
  }

  applyBossHitToParty(hit: BossDamageHitParty): void {
    const unit = this.lastUnits.find((u) => u.id === hit.kidId);
    const st = this.partyState[hit.kidId];
    if (!unit || !st || st.ko) return;
    const kid = PARTY_BY_ID[hit.kidId];

    // Sam dodge passive
    if (hit.kidId === 'sam') {
      const dodgeChance = this.hasTrait('sam', 'sam_street_phantom')
        ? 0.22
        : this.hasTrait('sam', 'sam_slipstream')
        ? 0.12
        : 0;
      if (dodgeChance > 0 && Math.random() < dodgeChance) {
        this.spawnFloatingText(unit.sprite.x, unit.sprite.y - 46, 'DODGE!', '#2dd4bf', 13);
        return;
      }
    }

    let dmg = Math.max(3, Math.round(hit.damage - st.stats.grit * 0.22));
    if (this.hasTrait('chloe', 'chloe_bakery_aroma')) {
      dmg = Math.max(2, Math.round(dmg * 0.88));
    }

    if (hit.isBeam) {
      this.fireElectricZapVfx(hit.sourceX, hit.sourceY, unit.sprite.x, unit.sprite.y - 24);
    } else {
      this.spawnRingVfx(unit.sprite.x, unit.sprite.y - 20, hit.color, 36);
    }

    st.energy = Math.max(0, st.energy - dmg);
    st.flashTimer = 0.14;
    unit.sprite.setTint(0xfb7185).setTintMode(Phaser.TintModes.FILL);
    this.audio.playEnemyHit();

    this.spawnFloatingText(
      unit.sprite.x + Phaser.Math.Between(-10, 10),
      unit.sprite.y - 44,
      `-${dmg}`,
      '#fb7185',
      14
    );

    if (st.energy > 0 && hit.inflictStatus) {
      this.applyStatusToParty(
        hit.kidId,
        hit.inflictStatus,
        hit.statusDuration ?? 5.5,
        unit.sprite
      );
    }

    if (st.energy <= 0 && !st.ko) {
      st.ko = true;
      st.atb = 0;
      this.spawnFloatingText(unit.sprite.x, unit.sprite.y - 62, 'NAPPING!', '#fde047', 12);
      this.callbacks.onToast(`${kid.name} ran out of Energy and is napping!`, 'warn');
      if (unit.isLeader) {
        const nextStanding = PARTY_KIDS.find((k) => !this.partyState[k.id].ko);
        if (nextStanding) {
          this.callbacks.onAutoSwitchLead(nextStanding.id);
        }
      }
    }
  }

  applyHazardDamage(opts: {
    kidId: KidId;
    damage: number;
    sourceX: number;
    sourceY: number;
    label?: string;
    colorHex?: number;
  }): number {
    const unit = this.lastUnits.find((u) => u.id === opts.kidId);
    const st = this.partyState[opts.kidId];
    if (!unit || !st || st.ko) return 0;
    const kid = PARTY_BY_ID[opts.kidId];

    let dmg = Math.max(4, Math.round(opts.damage - st.stats.grit * 0.14));
    if (this.hasTrait('chloe', 'chloe_bakery_aroma')) {
      dmg = Math.max(3, Math.round(dmg * 0.88));
    }

    this.fireElectricZapVfx(
      opts.sourceX,
      opts.sourceY,
      unit.sprite.x,
      unit.sprite.y - 22
    );
    this.spawnRingVfx(
      unit.sprite.x,
      unit.sprite.y - 18,
      opts.colorHex ?? 0xf43f5e,
      32
    );

    st.energy = Math.max(0, st.energy - dmg);
    st.flashTimer = 0.18;
    unit.sprite.setTint(0xfb7185).setTintMode(Phaser.TintModes.FILL);
    this.audio.playEnemyHit();

    this.spawnFloatingText(
      unit.sprite.x + Phaser.Math.Between(-10, 10),
      unit.sprite.y - 46,
      `-${dmg} ${opts.label ?? '⚡'}`,
      '#fb7185',
      14
    );

    if (st.energy <= 0 && !st.ko) {
      st.ko = true;
      st.atb = 0;
      this.spawnFloatingText(
        unit.sprite.x,
        unit.sprite.y - 62,
        'NAPPING!',
        '#fde047',
        12
      );
      this.callbacks.onToast(
        `${kid.name} got drained by a rogue turnstile and is napping!`,
        'warn'
      );
      if (unit.isLeader) {
        const nextStanding = PARTY_KIDS.find((k) => !this.partyState[k.id].ko);
        if (nextStanding) {
          this.callbacks.onAutoSwitchLead(nextStanding.id);
        } else {
          this.callbacks.onPartyWipeRespawn();
        }
      }
    }
    return dmg;
  }

  fullRestoreParty(): void {
    for (const kid of PARTY_KIDS) {
      const st = this.partyState[kid.id];
      st.energy = st.maxEnergy;
      st.focus = st.maxFocus;
      st.ko = false;
      st.statuses = createEmptyStatuses();
      st.koLabel.setVisible(false);
    }
  }

  private performPartyAutoAttack(
    unit: PartyUnitRef,
    target: EnemyRuntime
  ): void {
    if (!target.alive) return;
    const profile = PARTY_BY_ID[unit.id];
    const st = this.partyState[unit.id];

    // Distracted status: 38% chance to miss auto-attacks!
    if (st.statuses.distracted > 0 && Math.random() < 0.38) {
      this.playUnitLunge(unit.sprite, target.sprite.x, target.sprite.y);
      this.spawnFloatingText(
        unit.sprite.x,
        unit.sprite.y - 48,
        'MISS! (DISTRACTED)',
        '#e879f9',
        11
      );
      this.audio.playClick();
      return;
    }

    const isTechAttacker = unit.id === 'maya' || unit.id === 'toby';
    const hustleBoost = st.hustleBuffTimer > 0 ? 1.3 : 1.0;
    let atkStat = isTechAttacker
      ? st.stats.tech
      : st.stats.hustle * hustleBoost;

    // Passive offensive multipliers
    if (unit.id === 'leo' && this.hasTrait('leo', 'leo_crate_slammer')) {
      atkStat *= 1.18;
    }
    if (unit.id === 'leo' && this.hasTrait('leo', 'leo_cornerstore_legend')) {
      atkStat *= 1.2;
    }
    if (unit.id === 'toby' && this.hasTrait('toby', 'toby_overclocked')) {
      atkStat *= 1.2;
    }
    if (isTechAttacker && this.hasTrait('maya', 'maya_study_group')) {
      atkStat *= 1.1;
    }

    const gritDebuffFactor = this.hasTrait('maya', 'maya_pop_quiz_master')
      ? 0.5
      : 0.65;
    const effGrit =
      target.archetype.grit *
      (target.gritDebuffTimer > 0 ? gritDebuffFactor : 1.0);

    let baseDmg = Math.max(4, atkStat * 0.92 - effGrit * 0.42);
    const enemyDebuffed =
      target.gritDebuffTimer > 0 ||
      target.techDebuffTimer > 0 ||
      target.reflexDebuffTimer > 0 ||
      target.statuses.low_battery > 0 ||
      target.statuses.distracted > 0;
    if (enemyDebuffed) {
      if (unit.id === 'maya' && this.hasTrait('maya', 'maya_weak_point_scan')) {
        baseDmg *= 1.2;
      }
      if (this.hasTrait('maya', 'maya_valedictorian')) {
        baseDmg *= 1.15;
      }
    }

    const variance = 0.88 + Math.random() * 0.24;
    let critChance = 0.06 + Math.min(0.45, (st.stats.vibe / 45) * 0.28);
    if (st.statuses.caffeinated > 0) critChance += 0.25;
    if (this.hasTrait('leo', 'leo_neighborhood_vip')) critChance += 0.05;
    if (unit.id === 'sam' && this.hasTrait('sam', 'sam_street_phantom')) {
      critChance += 0.15;
    }
    const isCrit = Math.random() < critChance;
    const dmg = Math.max(
      3,
      Math.round(baseDmg * variance * (isCrit ? 1.65 : 1))
    );

    // Restore a bit of Focus on basic auto-attack (+4 bonus on Leo Lv30 crit)
    const critFocusBonus =
      isCrit &&
      unit.id === 'leo' &&
      this.hasTrait('leo', 'leo_cornerstore_legend')
        ? 4
        : 0;
    st.focus = Math.min(st.maxFocus, st.focus + 4 + critFocusBonus);

    // Visual lunge & projectile bolt
    this.playUnitLunge(unit.sprite, target.sprite.x, target.sprite.y);
    const boltColor = Phaser.Display.Color.HexStringToColor(
      profile.accentColor
    ).color;
    this.fireProjectileVfx(
      unit.sprite.x,
      unit.sprite.y - 26,
      target.sprite.x,
      target.sprite.y - 24,
      boltColor,
      isCrit ? 7 : 5
    );

    this.applyDamageToEnemy(
      target,
      dmg,
      unit.sprite.x,
      unit.sprite.y,
      isCrit,
      isTechAttacker ? '#c4b5fd' : '#ffffff',
      isCrit ? 190 : 125
    );
  }

  private performEnemyAttack(
    enemy: EnemyRuntime,
    targetUnit: PartyUnitRef
  ): void {
    const st = this.partyState[targetUnit.id];
    if (st.ko) return;
    const kid = PARTY_BY_ID[targetUnit.id];

    // Enemy Distracted miss chance
    if (enemy.statuses.distracted > 0 && Math.random() < 0.35) {
      this.playUnitLunge(enemy.sprite, targetUnit.sprite.x, targetUnit.sprite.y);
      this.spawnFloatingText(
        enemy.sprite.x,
        enemy.sprite.y - 54,
        'MISS!',
        '#e879f9',
        12
      );
      return;
    }

    // Sam dodge passives: Slipstream (+12%) & Street Phantom (+22% total)
    if (targetUnit.id === 'sam') {
      const dodgeChance = this.hasTrait('sam', 'sam_street_phantom')
        ? 0.22
        : this.hasTrait('sam', 'sam_slipstream')
        ? 0.12
        : 0;
      if (dodgeChance > 0 && Math.random() < dodgeChance) {
        this.playUnitLunge(enemy.sprite, targetUnit.sprite.x, targetUnit.sprite.y);
        this.spawnFloatingText(
          targetUnit.sprite.x,
          targetUnit.sprite.y - 46,
          'DODGE!',
          '#2dd4bf',
          13
        );
        return;
      }
    }

    const techDebuffFactor = this.hasTrait('maya', 'maya_pop_quiz_master')
      ? 0.58
      : 0.72;
    const techPenalty = enemy.techDebuffTimer > 0 ? techDebuffFactor : 1.0;
    const rawStat =
      enemy.archetype.attackType === 'tech'
        ? enemy.archetype.tech * techPenalty
        : enemy.archetype.hustle;

    let baseDmg = Math.max(3, rawStat * 0.85 - st.stats.grit * 0.36);
    if (this.hasTrait('chloe', 'chloe_bakery_aroma')) {
      baseDmg *= 0.88;
    }
    const dmg = Math.max(
      2,
      Math.round(baseDmg * (0.88 + Math.random() * 0.24))
    );

    // Distinct per-archetype attack VFX!
    this.playUnitLunge(enemy.sprite, targetUnit.sprite.x, targetUnit.sprite.y);
    if (enemy.archetype.id === 'rogue_drone') {
      // Ranged aerial electric zap beam + bolt
      this.fireElectricZapVfx(
        enemy.sprite.x,
        enemy.sprite.y - 28,
        targetUnit.sprite.x,
        targetUnit.sprite.y - 24
      );
    } else if (enemy.archetype.id === 'cable_hound') {
      // High-Hustle melee orange spark bite ring
      this.spawnRingVfx(
        targetUnit.sprite.x,
        targetUnit.sprite.y - 20,
        0xf97316,
        38
      );
    } else {
      this.fireProjectileVfx(
        enemy.sprite.x,
        enemy.sprite.y - 24,
        targetUnit.sprite.x,
        targetUnit.sprite.y - 24,
        enemy.archetype.accentColor,
        6
      );
    }

    st.energy = Math.max(0, st.energy - dmg);
    st.flashTimer = 0.12;
    targetUnit.sprite.setTint(0xfb7185).setTintMode(Phaser.TintModes.FILL);
    this.audio.playEnemyHit();

    this.spawnFloatingText(
      targetUnit.sprite.x + Phaser.Math.Between(-10, 10),
      targetUnit.sprite.y - 44,
      `-${dmg}`,
      '#fb7185',
      14
    );

    // Archetype special modern mechanics!
    if (st.energy > 0) {
      // 1. Status effect infliction (Buffer Slime -> Low Battery, Pop-Up Gremlin -> Distracted, Rogue Drone -> Muted)
      if (
        enemy.archetype.inflictsStatus &&
        enemy.archetype.statusChance &&
        Math.random() < enemy.archetype.statusChance
      ) {
        this.applyStatusToParty(
          targetUnit.id,
          enemy.archetype.inflictsStatus,
          enemy.archetype.statusDuration ?? 6.5,
          targetUnit.sprite
        );
      }

      // 2. Pop-Up Gremlin steals Pocket Change on hit!
      if (enemy.archetype.stealsCoins && this.pocketChange > 0) {
        const [minS, maxS] = enemy.archetype.stealsCoins;
        const stolen = Math.min(
          this.pocketChange,
          Phaser.Math.Between(minS, maxS)
        );
        if (stolen > 0) {
          this.pocketChange -= stolen;
          enemy.stolenCoins += stolen;
          this.spawnFloatingText(
            targetUnit.sprite.x,
            targetUnit.sprite.y - 74,
            `-${stolen}¢ STOLEN!`,
            '#facc15',
            11
          );
        }
      }
    }

    if (st.energy <= 0 && !st.ko) {
      st.ko = true;
      st.atb = 0;
      this.spawnFloatingText(
        targetUnit.sprite.x,
        targetUnit.sprite.y - 62,
        'NAPPING!',
        '#fde047',
        12
      );
      this.callbacks.onToast(
        `${kid.name} ran out of Energy and is napping!`,
        'warn'
      );

      if (targetUnit.isLeader) {
        const nextStanding = PARTY_KIDS.find((k) => !this.partyState[k.id].ko);
        if (nextStanding) {
          this.callbacks.onAutoSwitchLead(nextStanding.id);
        }
      }
    }
  }

  private applyDamageToEnemy(
    enemy: EnemyRuntime,
    dmg: number,
    srcX: number,
    srcY: number,
    isCrit: boolean,
    colorHex: string,
    knockStrength: number
  ): void {
    if (!enemy.alive) return;

    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.engaged = true;
    enemy.flashTimer = 0.11;
    enemy.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);

    // Knockback impulse away from attacker
    const dx = enemy.sprite.x - srcX;
    const dy = enemy.sprite.y - srcY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    enemy.knockVx = (dx / dist) * knockStrength;
    enemy.knockVy = (dy / dist) * knockStrength;

    if (isCrit) {
      this.audio.playCrit();
      this.scene.cameras.main.shake(95, 0.004);
    } else {
      this.audio.playHit();
    }

    this.spawnFloatingText(
      enemy.sprite.x + Phaser.Math.Between(-12, 12),
      enemy.sprite.y - 46,
      isCrit ? `CRIT ${dmg}!` : `${dmg}`,
      isCrit ? '#fde047' : colorHex,
      isCrit ? 17 : 14
    );

    if (enemy.hp <= 0) {
      this.defeatEnemy(enemy);
    }
  }

  private defeatEnemy(enemy: EnemyRuntime): void {
    enemy.alive = false;
    enemy.engaged = false;
    enemy.respawnTimer = 28;
    enemy.sprite.setVisible(false);
    enemy.shadow.setVisible(false);
    enemy.triggerRing.setAlpha(0);
    enemy.barsGfx.clear();
    enemy.nameText.setVisible(false);
    enemy.alertText.setVisible(false);
    enemy.statusText.setVisible(false);

    // Burst pixels on defeat
    for (let i = 0; i < 10; i++) {
      const p = this.scene.add
        .rectangle(
          enemy.sprite.x,
          enemy.sprite.y - 20,
          7,
          7,
          i % 2 === 0 ? enemy.archetype.accentColor : 0xfde047,
          1
        )
        .setDepth(3400);
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const dist = 34 + Math.random() * 26;
      this.scene.tweens.add({
        targets: p,
        x: enemy.sprite.x + Math.cos(ang) * dist,
        y: enemy.sprite.y - 20 + Math.sin(ang) * dist,
        alpha: 0,
        scaleX: 0.2,
        scaleY: 0.2,
        duration: 360,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }

    // Vibe-scaled Pocket Change & Leo passive multipliers
    const avgVibe =
      PARTY_KIDS.reduce((sum, k) => sum + this.partyState[k.id].stats.vibe, 0) /
      PARTY_KIDS.length;
    let coinMult = 1 + avgVibe / 65;
    if (this.hasTrait('leo', 'leo_bulk_discount')) coinMult *= 1.25;
    if (this.hasTrait('leo', 'leo_neighborhood_vip')) coinMult *= 1.15;
    const coinDrop =
      Math.round(enemy.archetype.rewardCoins * coinMult) + enemy.stolenCoins;
    enemy.stolenCoins = 0;

    this.score += enemy.archetype.rewardScore;
    this.defeatedCount += 1;
    this.audio.playVictory();

    // Spawn physical loot pickups on the map!
    // 1. Pocket Change (always drops)
    this.spawnLootDrop(enemy.sprite.x, enemy.sprite.y, 'pocket_change', coinDrop);

    // 2. Scrap Parts (always drops 1-3 for upgrades)
    const [minScrap, maxScrap] = enemy.archetype.scrapRange;
    const scrapAmt = Phaser.Math.Between(minScrap, maxScrap);
    this.spawnLootDrop(enemy.sprite.x, enemy.sprite.y, 'scrap_parts', scrapAmt);

    // 3. Juice Box (Energy restore)
    let juiceChance = 0.42 + Math.min(0.28, (avgVibe / 45) * 0.2);
    if (this.hasTrait('leo', 'leo_bulk_discount')) juiceChance += 0.15;
    if (Math.random() < juiceChance) {
      this.spawnLootDrop(enemy.sprite.x, enemy.sprite.y, 'juice_box', 1);
    }

    // 4. Battery Pack (Focus restore + status cleanse)
    const batteryChance = 0.36 + Math.min(0.24, (avgVibe / 45) * 0.18);
    if (Math.random() < batteryChance) {
      this.spawnLootDrop(enemy.sprite.x, enemy.sprite.y, 'battery_pack', 1);
    }

    // Award party XP (with Maya's Extra Credit & Study Group multipliers)
    this.awardPartyXp(
      enemy.archetype.rewardXp,
      enemy.sprite.x,
      enemy.sprite.y - 16
    );
  }

  private spawnLootDrop(
    originX: number,
    originY: number,
    type: LootType,
    amount: number
  ): void {
    // Cap active drops to keep map tidy
    if (this.lootDrops.length >= 42) {
      const oldest = this.lootDrops.shift();
      if (oldest) {
        oldest.sprite.destroy();
        oldest.shadow.destroy();
      }
    }

    const angle = Math.random() * Math.PI * 2;
    const dist = 24 + Math.random() * 34;
    const landX = Phaser.Math.Clamp(
      originX + Math.cos(angle) * dist,
      72,
      WORLD_WIDTH - 72
    );
    const landY = Phaser.Math.Clamp(
      originY + Math.sin(angle) * dist,
      72,
      WORLD_HEIGHT - 72
    );

    const shadow = this.scene.add
      .ellipse(originX, originY + 2, 18, 8, 0x0f172a, 0.35)
      .setDepth(landY - 3);

    const sprite = this.scene.add
      .sprite(originX, originY - 12, 'loot_items', LOOT_FRAME_BY_TYPE[type])
      .setOrigin(0.5, 0.92)
      .setScale(0.085)
      .setDepth(landY);

    // Pop-out bounce tween
    this.scene.tweens.add({
      targets: sprite,
      x: landX,
      y: landY,
      duration: 280,
      ease: 'Back.easeOut',
    });
    this.scene.tweens.add({
      targets: shadow,
      x: landX,
      y: landY + 2,
      duration: 280,
      ease: 'Quad.easeOut',
    });

    this.lootDrops.push({
      id: this.nextLootId++,
      type,
      amount,
      sprite,
      shadow,
      baseY: landY,
      bobPhase: Math.random() * Math.PI * 2,
      age: 0,
      collectibleAt: 0.25,
    });
  }

  private updateLootDrops(dt: number, leaderUnit: PartyUnitRef): void {
    const lx = leaderUnit.sprite.x;
    const ly = leaderUnit.sprite.y;

    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i];
      drop.age += dt;
      drop.bobPhase += dt * 5.2;

      if (drop.age < drop.collectibleAt) continue;

      const dx = lx - drop.sprite.x;
      const dy = ly - drop.sprite.y;
      const dist = Math.hypot(dx, dy);

      // Gentle magnetic pull when walking nearby
      if (dist < 105 && dist > 1) {
        const pull = 240 * dt;
        drop.sprite.x += (dx / dist) * pull;
        drop.baseY += (dy / dist) * pull;
      }

      drop.sprite.y = drop.baseY + Math.sin(drop.bobPhase) * 3.5;
      drop.sprite.setDepth(drop.baseY);
      drop.shadow.setPosition(drop.sprite.x, drop.baseY + 2);
      drop.shadow.setDepth(drop.baseY - 3);

      // Collect pickup
      if (dist <= 44) {
        this.collectLootDrop(drop);
        drop.sprite.destroy();
        drop.shadow.destroy();
        this.lootDrops.splice(i, 1);
      }
    }
  }

  private collectLootDrop(drop: LootDropRuntime): void {
    const x = drop.sprite.x;
    const y = drop.sprite.y - 24;

    if (drop.type === 'pocket_change') {
      this.pocketChange += drop.amount;
      this.audio.playClick();
      this.spawnFloatingText(x, y, `+${drop.amount}¢ CHANGE`, '#fde047', 12);
    } else if (drop.type === 'juice_box') {
      if (this.juiceBoxes < 9) {
        this.juiceBoxes += drop.amount;
        this.audio.playHeal();
        this.spawnFloatingText(x, y, `+${drop.amount} JUICE BOX`, '#34d399', 12);
      } else {
        this.pocketChange += 8;
        this.audio.playClick();
        this.spawnFloatingText(x, y, 'BAG FULL (+8¢)', '#fde047', 11);
      }
    } else if (drop.type === 'battery_pack') {
      if (this.batteryPacks < 9) {
        this.batteryPacks += drop.amount;
        this.audio.playHeal();
        this.spawnFloatingText(
          x,
          y,
          `+${drop.amount} BATTERY PACK`,
          '#38bdf8',
          12
        );
      } else {
        this.pocketChange += 8;
        this.audio.playClick();
        this.spawnFloatingText(x, y, 'BAG FULL (+8¢)', '#fde047', 11);
      }
    } else if (drop.type === 'scrap_parts') {
      this.scrapParts += drop.amount;
      this.audio.playClick();
      this.spawnFloatingText(x, y, `+${drop.amount} SCRAP`, '#fb923c', 12);
    }
  }

  awardPartyXp(baseXp: number, fxX?: number, fxY?: number): LevelUpEvent[] {
    let xpMult = 1.0;
    if (this.hasTrait('maya', 'maya_extra_credit')) xpMult += 0.2;
    if (this.hasTrait('maya', 'maya_study_group')) xpMult += 0.15;
    const gainedXp = Math.max(1, Math.round(baseXp * xpMult));

    if (fxX !== undefined && fxY !== undefined) {
      this.spawnFloatingText(fxX, fxY, `+${gainedXp} XP`, '#38bdf8', 13);
    }

    const levelUps: LevelUpEvent[] = [];

    for (const kid of PARTY_KIDS) {
      const st = this.partyState[kid.id];
      if (st.level >= MAX_LEVEL) continue;

      const oldLevel = st.level;
      st.xp += gainedXp;
      st.totalXp += gainedXp;

      let needed = getXpForNextLevel(st.level);
      while (st.level < MAX_LEVEL && needed > 0 && st.xp >= needed) {
        st.xp -= needed;
        st.level += 1;
        needed = getXpForNextLevel(st.level);
      }

      if (st.level >= MAX_LEVEL) {
        st.level = MAX_LEVEL;
        st.xp = 0;
      }

      if (st.level > oldLevel) {
        const newStats = this.computeEffectiveStats(kid.id, st.level);
        const statGains = computeStatDelta(kid.id, oldLevel, st.level);
        const unlockedTraits = getNewlyUnlockedTraits(
          kid.id,
          oldLevel,
          st.level
        );

        st.stats = newStats;
        st.maxEnergy = newStats.maxEnergy;
        st.maxFocus = newStats.maxFocus;
        // Full Energy & Focus refresh + wake from KO + cleanse debuffs on level-up!
        st.energy = st.maxEnergy;
        st.focus = st.maxFocus;
        st.ko = false;
        st.statuses.low_battery = 0;
        st.statuses.distracted = 0;
        st.statuses.muted = 0;

        // Floating golden LEVEL UP text over the kid's sprite
        const unit = this.lastUnits.find((u) => u.id === kid.id);
        if (unit) {
          this.spawnRingVfx(unit.sprite.x, unit.sprite.y - 20, 0xfacc15, 58);
          this.spawnFloatingText(
            unit.sprite.x,
            unit.sprite.y - 62,
            `LV ${st.level}!`,
            '#fde047',
            15
          );
        }

        levelUps.push({
          kidId: kid.id,
          kidName: kid.name,
          portraitPath: kid.portraitPath,
          accentColor: kid.accentColor,
          oldLevel,
          newLevel: st.level,
          statGains,
          unlockedTraits,
        });
      }
    }

    if (levelUps.length > 0) {
      this.callbacks.onLevelUp(levelUps);
    } else if (fxX !== undefined) {
      this.callbacks.onToast(
        `+${gainedXp} XP earned for the Oakridge crew!`,
        'info'
      );
    }

    return levelUps;
  }

  private respawnEnemy(enemy: EnemyRuntime): void {
    enemy.alive = true;
    enemy.engaged = false;
    enemy.hp = enemy.maxHp;
    enemy.gritDebuffTimer = 0;
    enemy.techDebuffTimer = 0;
    enemy.reflexDebuffTimer = 0;
    enemy.statuses = createEmptyStatuses();
    enemy.stolenCoins = 0;
    enemy.knockVx = 0;
    enemy.knockVy = 0;
    enemy.sprite
      .setPosition(enemy.homeX, enemy.homeY)
      .clearTint()
      .setTintMode(Phaser.TintModes.MULTIPLY)
      .setVisible(true);
    enemy.shadow.setPosition(enemy.homeX, enemy.homeY + 4).setVisible(true);
  }

  private handlePartyWipe(): void {
    for (const enemy of this.enemies) {
      enemy.engaged = false;
      enemy.attackTimer = 1.0;
    }
    this.inCombat = false;
    this.primaryTarget = null;
    this.targetReticle.setVisible(false);

    for (const kid of PARTY_KIDS) {
      const st = this.partyState[kid.id];
      st.energy = st.maxEnergy;
      st.focus = st.maxFocus;
      st.ko = false;
      st.atb = 0;
      st.statuses = createEmptyStatuses();
      st.koLabel.setVisible(false);
    }

    this.callbacks.onToast(
      "Crew wiped out! Regrouping at Leo's Corner Store with full Energy.",
      'warn'
    );
    this.callbacks.onPartyWipeRespawn();
  }

  // ===== MANUAL OVERRIDE SIGNATURE SKILLS =====
  triggerSkill(
    activeKidId: KidId,
    slot: 0 | 1,
    units: PartyUnitRef[]
  ): boolean {
    const kid = PARTY_BY_ID[activeKidId];
    const skill = kid.skills[slot];
    const st = this.partyState[activeKidId];
    const caster = units.find((u) => u.id === activeKidId);
    if (!skill || !caster || st.ko) return false;

    if (this.skillCooldowns[slot] > 0) return false;

    const focusCost =
      activeKidId === 'maya' &&
      skill.focusCost > 0 &&
      this.hasTrait('maya', 'maya_honor_roll')
        ? Math.max(1, skill.focusCost - 2)
        : skill.focusCost;

    // MUTED status blocks any Focus-costing skill!
    if (focusCost > 0 && st.statuses.muted > 0) {
      this.spawnFloatingText(
        caster.sprite.x,
        caster.sprite.y - 54,
        'MUTED! NO FOCUS SKILLS',
        '#fb7185',
        11
      );
      this.audio.playClick();
      return false;
    }

    if (st.focus < focusCost) {
      this.spawnFloatingText(
        caster.sprite.x,
        caster.sprite.y - 52,
        'LOW FOCUS!',
        '#38bdf8',
        12
      );
      this.audio.playClick();
      return false;
    }

    const needsTarget =
      skill.tag === 'ATK' || skill.tag === 'TECH' || skill.tag === 'DEBUFF';

    // Rooftop Boss Fight skill routing (Maya's Pop Quiz strips Static Shield; attacks hit Antenna Nodes / Boss!)
    if (
      needsTarget &&
      this.activeMap === 'rooftop' &&
      this.rooftopBoss &&
      this.rooftopBoss.isFightActive()
    ) {
      const bossTarget =
        this.primaryBossTarget ??
        this.rooftopBoss.getPrimaryTarget(caster.sprite.x, caster.sprite.y);
      if (!bossTarget) {
        this.audio.playClick();
        return false;
      }

      st.focus = Math.max(0, st.focus - focusCost);
      this.skillCooldowns[slot] = 1.15;

      this.spawnFloatingText(
        caster.sprite.x,
        caster.sprite.y - 60,
        `${skill.name.toUpperCase()}!`,
        kid.accentColor,
        12
      );

      const hustleBoost = st.hustleBuffTimer > 0 ? 1.3 : 1.0;
      const caffCritBonus = st.statuses.caffeinated > 0 ? 0.25 : 0;
      const partyTechMult = this.hasTrait('maya', 'maya_study_group') ? 1.1 : 1.0;
      const bossTargets = this.rooftopBoss.getAllTargets();

      if (activeKidId === 'maya' && slot === 0) {
        // Maya's Pop Quiz: lowers/shatters The 404 Golem's Static Shield!
        const debuffDur = this.hasTrait('maya', 'maya_pop_quiz_master') ? 12.5 : 9.0;
        const techDmg = Math.max(12, Math.round(st.stats.tech * partyTechMult * 1.05));
        this.fireProjectileVfx(
          caster.sprite.x,
          caster.sprite.y - 24,
          bossTarget.x,
          bossTarget.y - 24,
          0x14b8a6,
          10
        );
        this.rooftopBoss.applyPopQuiz(techDmg, debuffDur);
        return true;
      }

      if (activeKidId === 'leo' && slot === 0) {
        this.audio.playSkill();
        this.playUnitLunge(caster.sprite, bossTarget.x, bossTarget.y);
        this.fireProjectileVfx(caster.sprite.x, caster.sprite.y - 24, bossTarget.x, bossTarget.y - 24, 0xf97316, 8);
        const isCrit = Math.random() < 0.38 + caffCritBonus;
        const dmg = Math.max(14, Math.round(st.stats.hustle * hustleBoost * 1.45 * (isCrit ? 1.65 : 1)));
        this.rooftopBoss.applyPartyDamage(bossTarget.id, dmg, isCrit, '#fb923c');
      } else if (activeKidId === 'leo' && slot === 1) {
        this.audio.playSkill();
        for (const bt of bossTargets.slice(0, 3)) {
          this.fireProjectileVfx(caster.sprite.x, caster.sprite.y - 24, bt.x, bt.y - 24, 0xfacc15, 9);
          const dmg = Math.max(12, Math.round(st.stats.hustle * hustleBoost * 1.2));
          this.rooftopBoss.applyPartyDamage(bt.id, dmg, false, '#fde047');
        }
      } else if (activeKidId === 'maya' && slot === 1) {
        this.audio.playSkill();
        this.playUnitLunge(caster.sprite, bossTarget.x, bossTarget.y);
        this.fireProjectileVfx(caster.sprite.x, caster.sprite.y - 24, bossTarget.x, bossTarget.y - 24, 0xf43f5e, 7);
        const isCrit = Math.random() < 0.48 + caffCritBonus;
        const dmg = Math.max(16, Math.round(st.stats.tech * partyTechMult * 1.7 * (isCrit ? 1.6 : 1)));
        this.rooftopBoss.applyPartyDamage(bossTarget.id, dmg, isCrit, '#fda4af');
      } else if (activeKidId === 'toby' && slot === 0) {
        this.audio.playSkill();
        this.fireElectricZapVfx(caster.sprite.x, caster.sprite.y - 24, bossTarget.x, bossTarget.y - 24);
        this.spawnRingVfx(bossTarget.x, bossTarget.y - 20, 0x38bdf8, 54);
        const isCrit = Math.random() < 0.3 + caffCritBonus;
        const dmg = Math.max(18, Math.round(st.stats.tech * partyTechMult * 1.9 * (isCrit ? 1.6 : 1)));
        this.rooftopBoss.applyPartyDamage(bossTarget.id, dmg, isCrit, '#38bdf8');
      } else if (activeKidId === 'toby' && slot === 1) {
        this.audio.playSkill();
        this.spawnRingVfx(caster.sprite.x, caster.sprite.y - 20, 0xfef08a, 130);
        for (const bt of bossTargets) {
          const dmg = Math.max(10, Math.round(st.stats.tech * partyTechMult * 0.95));
          this.rooftopBoss.applyPartyDamage(bt.id, dmg, false, '#fef08a');
        }
      } else if (activeKidId === 'sam' && slot === 0) {
        this.audio.playSkill();
        this.spawnRingVfx(caster.sprite.x, caster.sprite.y - 20, 0xfb923c, 120);
        for (const bt of bossTargets) {
          const dmg = Math.max(14, Math.round(st.stats.hustle * hustleBoost * 1.48));
          this.rooftopBoss.applyPartyDamage(bt.id, dmg, false, '#fb923c');
        }
      }
      return true;
    }

    // Determine engaged enemies (or nearest living enemy within generous range)
    const engaged = this.enemies.filter((e) => e.alive && e.engaged);
    const target =
      this.primaryTarget && this.primaryTarget.alive
        ? this.primaryTarget
        : this.findNearestEnemy(caster.sprite.x, caster.sprite.y, 260);

    if (needsTarget && !target) {
      this.spawnFloatingText(
        caster.sprite.x,
        caster.sprite.y - 52,
        'NO TARGET NEARBY',
        '#cbd5e1',
        11
      );
      this.audio.playClick();
      return false;
    }

    // Spend Focus & start short override cooldown
    st.focus = Math.max(0, st.focus - focusCost);
    this.skillCooldowns[slot] = 1.25;

    // Distracted status can cause offensive skills to miss (32% chance)
    if (needsTarget && st.statuses.distracted > 0 && Math.random() < 0.32) {
      this.spawnFloatingText(
        caster.sprite.x,
        caster.sprite.y - 58,
        `${skill.name.toUpperCase()} MISSED!`,
        '#e879f9',
        11
      );
      this.audio.playClick();
      return true;
    }

    this.spawnFloatingText(
      caster.sprite.x,
      caster.sprite.y - 60,
      `${skill.name.toUpperCase()}!`,
      kid.accentColor,
      12
    );

    const hustleBoost = st.hustleBuffTimer > 0 ? 1.3 : 1.0;
    const caffCritBonus = st.statuses.caffeinated > 0 ? 0.25 : 0;
    const allTargets = engaged.length > 0 ? engaged : target ? [target] : [];
    const gritDebuffFactor = this.hasTrait('maya', 'maya_pop_quiz_master')
      ? 0.5
      : 0.65;
    const partyCritBonus =
      (this.hasTrait('leo', 'leo_neighborhood_vip') ? 0.05 : 0) + caffCritBonus;
    const partyTechMult = this.hasTrait('maya', 'maya_study_group') ? 1.1 : 1.0;
    const valedictorian = this.hasTrait('maya', 'maya_valedictorian');

    // Execute signature skill by kid & slot
    if (activeKidId === 'leo' && slot === 0 && target) {
      // Barcode Bonk: high Hustle + huge Vibe crit bonus (0 Focus, works even while Muted!)
      this.audio.playSkill();
      this.playUnitLunge(caster.sprite, target.sprite.x, target.sprite.y);
      this.fireProjectileVfx(
        caster.sprite.x,
        caster.sprite.y - 24,
        target.sprite.x,
        target.sprite.y - 24,
        0xf97316,
        8
      );
      const effGrit =
        target.archetype.grit *
        (target.gritDebuffTimer > 0 ? gritDebuffFactor : 1);
      const scannerBonus = this.hasTrait('leo', 'leo_heavy_scanner') ? 0.2 : 0;
      const legendMult = this.hasTrait('leo', 'leo_cornerstore_legend')
        ? 1.2
        : 1.0;
      const isCrit =
        Math.random() <
        0.35 +
          Math.min(0.45, (st.stats.vibe / 45) * 0.3) +
          scannerBonus +
          partyCritBonus;
      const debuffMult =
        valedictorian &&
        (target.gritDebuffTimer > 0 ||
          target.techDebuffTimer > 0 ||
          target.reflexDebuffTimer > 0)
          ? 1.15
          : 1.0;
      const dmg = Math.max(
        8,
        Math.round(
          (st.stats.hustle * hustleBoost * legendMult * 1.38 - effGrit * 0.35) *
            debuffMult *
            (isCrit ? 1.65 : 1)
        )
      );
      if (isCrit && this.hasTrait('leo', 'leo_cornerstore_legend')) {
        st.focus = Math.min(st.maxFocus, st.focus + 4);
      }
      this.applyDamageToEnemy(
        target,
        dmg,
        caster.sprite.x,
        caster.sprite.y,
        isCrit,
        '#fb923c',
        this.hasTrait('leo', 'leo_heavy_scanner') ? 330 : 260
      );
    } else if (activeKidId === 'leo' && slot === 1 && allTargets.length > 0) {
      // Restock Toss: bouncing crate lid hitting up to 3 enemies
      this.audio.playSkill();
      const hits = allTargets.slice(0, 3);
      const slammerMult = this.hasTrait('leo', 'leo_crate_slammer') ? 1.18 : 1.0;
      const legendMult = this.hasTrait('leo', 'leo_cornerstore_legend')
        ? 1.2
        : 1.0;
      for (const e of hits) {
        this.fireProjectileVfx(
          caster.sprite.x,
          caster.sprite.y - 24,
          e.sprite.x,
          e.sprite.y - 24,
          0xfacc15,
          9
        );
        const effGrit =
          e.archetype.grit * (e.gritDebuffTimer > 0 ? gritDebuffFactor : 1);
        const debuffMult =
          valedictorian &&
          (e.gritDebuffTimer > 0 ||
            e.techDebuffTimer > 0 ||
            e.reflexDebuffTimer > 0)
            ? 1.15
            : 1.0;
        const dmg = Math.max(
          7,
          Math.round(
            (st.stats.hustle * hustleBoost * slammerMult * legendMult * 1.15 -
              effGrit * 0.35) *
              debuffMult
          )
        );
        this.applyDamageToEnemy(
          e,
          dmg,
          caster.sprite.x,
          caster.sprite.y,
          false,
          '#fde047',
          220
        );
      }
    } else if (activeKidId === 'maya' && slot === 0 && allTargets.length > 0) {
      // Pop Quiz: AoE Grit & Tech debuff + Distracted status + Tech chip damage
      this.audio.playSkill();
      const debuffDur = this.hasTrait('maya', 'maya_pop_quiz_master')
        ? 12.5
        : 8.5;
      for (const e of allTargets) {
        e.gritDebuffTimer = debuffDur;
        e.techDebuffTimer = debuffDur;
        this.applyStatusToEnemy(e, 'distracted', debuffDur);
        this.spawnRingVfx(e.sprite.x, e.sprite.y - 20, 0x14b8a6, 44);
        const dmg = Math.max(6, Math.round(st.stats.tech * partyTechMult * 0.85));
        this.applyDamageToEnemy(
          e,
          dmg,
          caster.sprite.x,
          caster.sprite.y,
          false,
          '#5eead4',
          110
        );
      }
    } else if (activeKidId === 'maya' && slot === 1 && target) {
      // Red Pen Strike: razor-sharp high-crit Tech slash
      this.audio.playSkill();
      this.playUnitLunge(caster.sprite, target.sprite.x, target.sprite.y);
      this.fireProjectileVfx(
        caster.sprite.x,
        caster.sprite.y - 24,
        target.sprite.x,
        target.sprite.y - 24,
        0xf43f5e,
        7
      );
      const honorCrit = this.hasTrait('maya', 'maya_honor_roll') ? 0.15 : 0;
      const isCrit = Math.random() < 0.45 + honorCrit + partyCritBonus;
      const isDebuffed =
        target.gritDebuffTimer > 0 ||
        target.techDebuffTimer > 0 ||
        target.reflexDebuffTimer > 0 ||
        target.statuses.distracted > 0;
      let debuffMult = 1.0;
      if (isDebuffed && this.hasTrait('maya', 'maya_weak_point_scan')) {
        debuffMult *= 1.2;
      }
      if (isDebuffed && valedictorian) debuffMult *= 1.15;
      const dmg = Math.max(
        12,
        Math.round(
          st.stats.tech * partyTechMult * debuffMult * 1.65 * (isCrit ? 1.6 : 1)
        )
      );
      this.applyDamageToEnemy(
        target,
        dmg,
        caster.sprite.x,
        caster.sprite.y,
        isCrit,
        '#fda4af',
        200
      );
    } else if (activeKidId === 'toby' && slot === 0 && target) {
      // Overclock Zap: high-voltage Tech lightning bolt
      this.audio.playSkill();
      this.fireProjectileVfx(
        caster.sprite.x,
        caster.sprite.y - 24,
        target.sprite.x,
        target.sprite.y - 24,
        0x38bdf8,
        10
      );
      this.spawnRingVfx(target.sprite.x, target.sprite.y - 20, 0x38bdf8, 52);
      const isCrit =
        Math.random() <
        0.25 + Math.min(0.4, (st.stats.vibe / 45) * 0.22) + partyCritBonus;
      const overclockMult = this.hasTrait('toby', 'toby_overclocked') ? 1.2 : 1.0;
      const debuffMult =
        valedictorian &&
        (target.gritDebuffTimer > 0 ||
          target.techDebuffTimer > 0 ||
          target.reflexDebuffTimer > 0)
          ? 1.15
          : 1.0;
      const dmg = Math.max(
        14,
        Math.round(
          st.stats.tech *
            partyTechMult *
            overclockMult *
            debuffMult *
            1.85 *
            (isCrit ? 1.6 : 1)
        )
      );
      this.applyDamageToEnemy(
        target,
        dmg,
        caster.sprite.x,
        caster.sprite.y,
        isCrit,
        '#38bdf8',
        290
      );

      // Toby Lv 30 "High-Score Surge": arc 45% shock damage to another engaged enemy
      if (this.hasTrait('toby', 'toby_high_score_surge')) {
        const secondary = allTargets.find((e) => e !== target && e.alive);
        if (secondary) {
          this.fireProjectileVfx(
            target.sprite.x,
            target.sprite.y - 24,
            secondary.sprite.x,
            secondary.sprite.y - 24,
            0x7dd3fc,
            7
          );
          const arcDmg = Math.max(6, Math.round(dmg * 0.45));
          this.applyDamageToEnemy(
            secondary,
            arcDmg,
            target.sprite.x,
            target.sprite.y,
            false,
            '#7dd3fc',
            140
          );
        }
      }
    } else if (activeKidId === 'toby' && slot === 1 && allTargets.length > 0) {
      // Flash Screen: blinding CRT flash applying Low Battery & slowing enemy Reflex
      this.audio.playSkill();
      this.spawnRingVfx(caster.sprite.x, caster.sprite.y - 20, 0xfef08a, 130);
      const hasAfterglow = this.hasTrait('toby', 'toby_crt_afterglow');
      const overclockMult = this.hasTrait('toby', 'toby_overclocked') ? 1.2 : 1.0;
      const dur = hasAfterglow ? 12.0 : 8.5;
      for (const e of allTargets) {
        e.reflexDebuffTimer = dur;
        e.attackTimer += hasAfterglow ? 1.5 : 0.9;
        this.applyStatusToEnemy(e, 'low_battery', dur);
        const dmg = Math.max(
          6,
          Math.round(st.stats.tech * partyTechMult * overclockMult * 0.9)
        );
        this.applyDamageToEnemy(
          e,
          dmg,
          caster.sprite.x,
          caster.sprite.y,
          false,
          '#fef08a',
          150
        );
      }
    } else if (activeKidId === 'chloe' && slot === 0) {
      // Fresh Bun: heal lowest-HP / KO'd ally
      this.audio.playHeal();
      const recipient = this.findMostInjuredAlly(units);
      if (recipient) {
        const rst = this.partyState[recipient.id];
        let healAmt = 46 + st.stats.tech;
        if (this.hasTrait('chloe', 'chloe_warm_oven')) {
          healAmt = Math.round(healAmt * 1.25);
        }
        if (
          this.hasTrait('chloe', 'chloe_second_wind') &&
          (rst.ko || rst.energy < rst.maxEnergy * 0.5)
        ) {
          healAmt = Math.round(healAmt * 1.3);
        }
        const wasKo = rst.ko;
        rst.ko = false;
        rst.energy = Math.min(rst.maxEnergy, rst.energy + healAmt);
        if (this.hasTrait('chloe', 'chloe_cocoa_thermos')) {
          rst.focus = Math.min(rst.maxFocus, rst.focus + 10);
        }
        this.spawnRingVfx(recipient.sprite.x, recipient.sprite.y - 20, 0x34d399, 48);
        this.spawnFloatingText(
          recipient.sprite.x,
          recipient.sprite.y - 48,
          wasKo ? `REVIVE +${healAmt}` : `+${healAmt} EN`,
          '#34d399',
          15
        );
      }
    } else if (activeKidId === 'chloe' && slot === 1) {
      // Sugar Rush: party-wide Caffeinated (Haste + Crit boost) & Hustle buff!
      this.audio.playHeal();
      const hasMorale = this.hasTrait('chloe', 'chloe_morale_boost');
      const buffDur = hasMorale ? 13.0 : 10.0;
      for (const u of units) {
        const ust = this.partyState[u.id];
        if (!ust.ko) {
          ust.hustleBuffTimer = buffDur;
          ust.reflexBuffTimer = buffDur;
          ust.statuses.caffeinated = Math.max(ust.statuses.caffeinated, buffDur);
          if (hasMorale) {
            ust.energy = Math.min(ust.maxEnergy, ust.energy + 15);
          }
          this.spawnRingVfx(u.sprite.x, u.sprite.y - 20, 0x22d3ee, 40);
        }
      }
      this.spawnFloatingText(
        caster.sprite.x,
        caster.sprite.y - 44,
        'PARTY CAFFEINATED!',
        '#22d3ee',
        13
      );
    } else if (activeKidId === 'sam' && slot === 0 && allTargets.length > 0) {
      // Wrench Spin: 360-degree AoE Hustle sweep + heavy knockback
      this.audio.playSkill();
      this.spawnRingVfx(caster.sprite.x, caster.sprite.y - 20, 0xfb923c, 120);
      const torqueMult = this.hasTrait('sam', 'sam_torque_wrench') ? 1.22 : 1.0;
      const knock = this.hasTrait('sam', 'sam_torque_wrench') ? 370 : 300;
      for (const e of allTargets) {
        const effGrit =
          e.archetype.grit * (e.gritDebuffTimer > 0 ? gritDebuffFactor : 1);
        const debuffMult =
          valedictorian &&
          (e.gritDebuffTimer > 0 ||
            e.techDebuffTimer > 0 ||
            e.reflexDebuffTimer > 0)
            ? 1.15
            : 1.0;
        const dmg = Math.max(
          10,
          Math.round(
            (st.stats.hustle * hustleBoost * torqueMult * 1.48 - effGrit * 0.35) *
              debuffMult
          )
        );
        this.applyDamageToEnemy(
          e,
          dmg,
          caster.sprite.x,
          caster.sprite.y,
          false,
          '#fb923c',
          knock
        );
      }
    } else if (activeKidId === 'sam' && slot === 1) {
      // Quick Pedal: self Caffeinated (Haste + Crit boost) + instant ATB refill!
      this.audio.playSkill();
      st.reflexBuffTimer = 9.0;
      st.statuses.caffeinated = Math.max(st.statuses.caffeinated, 9.0);
      if (this.hasTrait('sam', 'sam_turbo_pedal')) {
        st.hustleBuffTimer = 9.0;
      }
      st.atb = 1.0;
      this.spawnRingVfx(caster.sprite.x, caster.sprite.y - 20, 0x22d3ee, 46);
      this.spawnFloatingText(
        caster.sprite.x,
        caster.sprite.y - 44,
        'CAFFEINATED!',
        '#22d3ee',
        13
      );
    }

    return true;
  }

  // ===== USABLE LOOT ITEMS: JUICE BOX (ENERGY + CAFFEINATED) & BATTERY PACK (FOCUS + CLEANSE) =====
  triggerHealItem(units: PartyUnitRef[]): boolean {
    if (this.healCooldown > 0) return false;
    const recipient = this.findMostInjuredAlly(units);
    if (!recipient) return false;

    if (this.juiceBoxes <= 0) {
      this.spawnFloatingText(
        recipient.sprite.x,
        recipient.sprite.y - 54,
        'NO JUICE BOXES!',
        '#fb7185',
        12
      );
      this.audio.playClick();
      return false;
    }

    const rst = this.partyState[recipient.id];
    const alreadyCaffeinated = rst.statuses.caffeinated > 2;
    if (!rst.ko && rst.energy >= rst.maxEnergy - 1 && alreadyCaffeinated) {
      this.spawnFloatingText(
        recipient.sprite.x,
        recipient.sprite.y - 54,
        'FULL ENERGY!',
        '#34d399',
        11
      );
      this.audio.playClick();
      return false;
    }

    this.juiceBoxes -= 1;
    this.healCooldown = 1.0;
    const wasKo = rst.ko;
    rst.ko = false;

    let juiceMult = 1.0;
    if (this.hasTrait('chloe', 'chloe_warm_oven')) juiceMult += 0.25;
    if (this.hasTrait('chloe', 'chloe_heart_of_oakridge')) juiceMult += 0.4;
    const healEn = Math.round(62 * juiceMult);

    rst.energy = Math.min(rst.maxEnergy, rst.energy + healEn);
    rst.statuses.caffeinated = Math.max(rst.statuses.caffeinated, 7.0);

    this.audio.playHeal();
    this.spawnRingVfx(recipient.sprite.x, recipient.sprite.y - 20, 0x34d399, 46);
    this.spawnFloatingText(
      recipient.sprite.x,
      recipient.sprite.y - 50,
      wasKo ? `JUICE REVIVE +${healEn}!` : `+${healEn} EN + CAFF!`,
      '#34d399',
      13
    );
    return true;
  }

  triggerBatteryPack(activeKidId: KidId, units: PartyUnitRef[]): boolean {
    if (this.batteryCooldown > 0) return false;
    const recipient = this.findBestBatteryRecipient(activeKidId, units);
    if (!recipient) return false;

    if (this.batteryPacks <= 0) {
      this.spawnFloatingText(
        recipient.sprite.x,
        recipient.sprite.y - 54,
        'NO BATTERY PACKS!',
        '#fb7185',
        12
      );
      this.audio.playClick();
      return false;
    }

    const rst = this.partyState[recipient.id];
    const hasFixableStatus =
      rst.statuses.low_battery > 0 ||
      rst.statuses.muted > 0 ||
      rst.statuses.distracted > 0;

    if (rst.focus >= rst.maxFocus - 1 && !hasFixableStatus) {
      this.spawnFloatingText(
        recipient.sprite.x,
        recipient.sprite.y - 54,
        'FULL FOCUS!',
        '#38bdf8',
        11
      );
      this.audio.playClick();
      return false;
    }

    this.batteryPacks -= 1;
    this.batteryCooldown = 1.0;

    const restoreFoc = 36;
    rst.focus = Math.min(rst.maxFocus, rst.focus + restoreFoc);
    rst.statuses.low_battery = 0;
    rst.statuses.muted = 0;
    rst.statuses.distracted = 0;

    this.audio.playHeal();
    this.spawnRingVfx(recipient.sprite.x, recipient.sprite.y - 20, 0x38bdf8, 46);
    this.spawnFloatingText(
      recipient.sprite.x,
      recipient.sprite.y - 50,
      hasFixableStatus ? `+${restoreFoc} FOC & CLEANSED!` : `+${restoreFoc} FOCUS!`,
      '#38bdf8',
      13
    );
    return true;
  }

  private findBestBatteryRecipient(
    activeKidId: KidId,
    units: PartyUnitRef[]
  ): PartyUnitRef | null {
    // Prioritize active kid if debuffed or low focus, otherwise most debuffed / lowest focus ally
    const activeUnit = units.find((u) => u.id === activeKidId);
    if (activeUnit) {
      const ast = this.partyState[activeKidId];
      if (
        !ast.ko &&
        (ast.statuses.muted > 0 ||
          ast.statuses.low_battery > 0 ||
          ast.statuses.distracted > 0 ||
          ast.focus < ast.maxFocus * 0.75)
      ) {
        return activeUnit;
      }
    }

    let best: PartyUnitRef | null = activeUnit ?? units[0] ?? null;
    let bestScore = -1;
    for (const u of units) {
      const st = this.partyState[u.id];
      if (st.ko) continue;
      let score = 1 - st.focus / st.maxFocus;
      if (st.statuses.muted > 0) score += 2.0;
      if (st.statuses.low_battery > 0) score += 1.5;
      if (st.statuses.distracted > 0) score += 1.0;
      if (score > bestScore) {
        bestScore = score;
        best = u;
      }
    }
    return best;
  }

  private findMostInjuredAlly(units: PartyUnitRef[]): PartyUnitRef | null {
    let best: PartyUnitRef | null = null;
    let lowestRatio = 2;
    for (const u of units) {
      const st = this.partyState[u.id];
      const ratio = st.ko ? -1 : st.energy / st.maxEnergy;
      if (ratio < lowestRatio) {
        lowestRatio = ratio;
        best = u;
      }
    }
    return best;
  }

  private findNearestEnemy(
    x: number,
    y: number,
    maxDist: number
  ): EnemyRuntime | null {
    let best: EnemyRuntime | null = null;
    let bestDist = maxDist;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Phaser.Math.Distance.Between(x, y, e.sprite.x, e.sprite.y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  // ===== WORLD-SPACE BARS, STATUS BADGES & VFX =====
  private drawPartyUnitBars(unit: PartyUnitRef, st: PartyCombatState): void {
    const g = st.barsGfx;
    g.clear();

    const activeStatuses = getActiveStatusesList(st.statuses);
    const damaged =
      st.energy < st.maxEnergy - 0.5 || st.focus < st.maxFocus - 0.5;
    if (!this.inCombat && !damaged && !st.ko && activeStatuses.length === 0) {
      st.statusLabel.setVisible(false);
      return;
    }

    const w = 34;
    const x = Math.round(unit.sprite.x - w / 2);
    const y = Math.round(unit.sprite.y - 50);

    // Backing plate
    g.fillStyle(0x0f172a, 0.85);
    g.fillRect(x - 1, y - 1, w + 2, 11);

    // Energy (HP) bar
    const ePct = Phaser.Math.Clamp(st.energy / st.maxEnergy, 0, 1);
    g.fillStyle(ePct > 0.35 ? 0x34d399 : 0xfb7185, 1);
    g.fillRect(x, y, Math.round(w * ePct), 4);

    // Focus (MP) bar
    const fPct = Phaser.Math.Clamp(st.focus / st.maxFocus, 0, 1);
    g.fillStyle(st.statuses.muted > 0 ? 0xfb7185 : 0x38bdf8, 1);
    g.fillRect(x, y + 5, Math.round(w * fPct), 2);

    // Reflex ATB bar during combat
    if (this.inCombat && !st.ko) {
      const atbColor =
        st.statuses.caffeinated > 0
          ? 0x22d3ee
          : st.statuses.low_battery > 0
          ? 0xf59e0b
          : 0xfacc15;
      g.fillStyle(atbColor, 1);
      g.fillRect(x, y + 8, Math.round(w * st.atb), 2);
    }

    // World-space status badges above bar
    if (activeStatuses.length > 0 && !st.ko) {
      const primary = STATUS_EFFECT_META[activeStatuses[0].id];
      const tags = activeStatuses
        .slice(0, 2)
        .map((s) => STATUS_EFFECT_META[s.id].shortLabel)
        .join(' ');
      st.statusLabel
        .setText(tags)
        .setColor(primary.color)
        .setPosition(unit.sprite.x, y - 3)
        .setVisible(true);
    } else {
      st.statusLabel.setVisible(false);
    }
  }

  private drawEnemyBar(enemy: EnemyRuntime): void {
    const g = enemy.barsGfx;
    g.clear();

    const showBar = enemy.engaged || enemy.hp < enemy.maxHp;
    if (!showBar) {
      enemy.nameText.setVisible(false);
      enemy.statusText.setVisible(false);
      return;
    }

    const w = 44;
    const x = Math.round(enemy.sprite.x - w / 2);
    const y = Math.round(enemy.sprite.y - 54);

    g.fillStyle(0x0f172a, 0.9);
    g.fillRect(x - 1, y - 1, w + 2, 8);

    const hpPct = Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1);
    g.fillStyle(0xf43f5e, 1);
    g.fillRect(x, y, Math.round(w * hpPct), 6);

    // Status / debuff badges
    const activeStatuses = getActiveStatusesList(enemy.statuses);
    const extraTags: string[] = activeStatuses.map(
      (s) => STATUS_EFFECT_META[s.id].shortLabel
    );
    if (enemy.gritDebuffTimer > 0 && extraTags.length < 2) {
      extraTags.push('GRIT↓');
    }

    if (extraTags.length > 0) {
      const badgeColor =
        activeStatuses.length > 0
          ? STATUS_EFFECT_META[activeStatuses[0].id].color
          : '#5eead4';
      enemy.statusText
        .setText(extraTags.slice(0, 2).join(' '))
        .setColor(badgeColor)
        .setPosition(enemy.sprite.x, y - 15)
        .setVisible(true);
    } else {
      enemy.statusText.setVisible(false);
    }

    enemy.nameText.setPosition(enemy.sprite.x, y - 3).setVisible(true);
  }

  private playUnitLunge(
    sprite: Phaser.GameObjects.Sprite,
    targetX: number,
    targetY: number
  ): void {
    const baseScaleX = sprite.scaleX;
    const baseScaleY = sprite.scaleY;

    this.scene.tweens.add({
      targets: sprite,
      scaleX: baseScaleX * 1.12,
      scaleY: baseScaleY * 0.92,
      duration: 65,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    void targetX;
    void targetY;
  }

  private fireElectricZapVfx(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number
  ): void {
    // Jagged electric lightning arc + glowing orb projectile for Rogue Delivery Drone
    const g = this.scene.add.graphics().setDepth(3460);
    g.lineStyle(3, 0x22d3ee, 0.95);
    g.beginPath();
    g.moveTo(fromX, fromY);
    const steps = 4;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const mx = fromX + (toX - fromX) * t + Phaser.Math.Between(-10, 10);
      const my = fromY + (toY - fromY) * t + Phaser.Math.Between(-10, 10);
      g.lineTo(mx, my);
    }
    g.lineTo(toX, toY);
    g.strokePath();

    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 180,
      onComplete: () => g.destroy(),
    });
    this.fireProjectileVfx(fromX, fromY, toX, toY, 0xf43f5e, 6);
  }

  private fireProjectileVfx(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    color: number,
    radius: number
  ): void {
    const bolt = this.scene.add
      .circle(fromX, fromY, radius, color, 0.95)
      .setStrokeStyle(2, 0xffffff, 0.9)
      .setDepth(3450);

    this.scene.tweens.add({
      targets: bolt,
      x: toX,
      y: toY,
      scaleX: 0.4,
      scaleY: 0.4,
      duration: 130,
      ease: 'Quad.easeOut',
      onComplete: () => bolt.destroy(),
    });
  }

  private spawnRingVfx(
    x: number,
    y: number,
    color: number,
    maxRadius: number
  ): void {
    const ring = this.scene.add
      .circle(x, y, 10, color, 0.16)
      .setStrokeStyle(3, color, 0.95)
      .setDepth(3440);
    this.scene.tweens.add({
      targets: ring,
      scaleX: maxRadius / 10,
      scaleY: maxRadius / 10,
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private spawnFloatingText(
    x: number,
    y: number,
    label: string,
    color: string,
    fontSize: number
  ): void {
    const txt = this.scene.add
      .text(x, y, label, {
        fontFamily: 'Silkscreen, monospace',
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color,
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(4000);

    this.scene.tweens.add({
      targets: txt,
      y: y - 34,
      alpha: 0,
      duration: 780,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  // ===== TOWN SHOPS: CORNER STORE & BIKE SHOP CRAFTING =====
  setParkDiscountBonusPct(pct: number): void {
    this.parkDiscountBonusPct = Math.max(0, Math.min(15, Math.round(pct)));
  }

  getParkDiscountBonusPct(): number {
    return this.parkDiscountBonusPct;
  }

  getFamilyDiscountPct(): number {
    const leoVibe = this.partyState.leo.stats.vibe;
    return Math.min(
      45,
      getFamilyDiscountPercent(leoVibe) + this.parkDiscountBonusPct
    );
  }

  getItemCount(itemId: ShopItemId): number {
    if (itemId === 'juice_box') return this.juiceBoxes;
    if (itemId === 'battery_pack') return this.batteryPacks;
    if (itemId === 'energy_bar') return this.energyBars;
    return this.cocoaThermoses;
  }

  buyCornerStoreItem(itemId: ShopItemId): { ok: boolean; message: string } {
    const item = SHOP_ITEM_BY_ID[itemId];
    if (!item) return { ok: false, message: 'Unknown item.' };

    const currentCount = this.getItemCount(itemId);
    if (currentCount >= item.maxStack) {
      this.audio.playClick();
      const msg = `${item.name} bag is full (${item.maxStack}/${item.maxStack})!`;
      this.callbacks.onToast(msg, 'warn');
      return { ok: false, message: msg };
    }

    const discountPct = this.getFamilyDiscountPct();
    const finalPrice = getDiscountedPrice(item.basePrice, discountPct);
    if (this.pocketChange < finalPrice) {
      this.audio.playClick();
      const msg = `Need ${finalPrice}¢ Pocket Change (you have ${this.pocketChange}¢).`;
      this.callbacks.onToast(msg, 'warn');
      return { ok: false, message: msg };
    }

    this.pocketChange -= finalPrice;
    if (itemId === 'juice_box') this.juiceBoxes += 1;
    else if (itemId === 'battery_pack') this.batteryPacks += 1;
    else if (itemId === 'energy_bar') this.energyBars += 1;
    else if (itemId === 'cocoa_thermos') this.cocoaThermoses += 1;

    this.audio.playPurchase();
    const msg = `Bought ${item.name} for ${finalPrice}¢ (-${discountPct}% Family Discount)!`;
    this.callbacks.onToast(msg, 'loot');
    return { ok: true, message: msg };
  }

  usePartyConsumable(
    itemId: 'energy_bar' | 'cocoa_thermos',
    units: PartyUnitRef[]
  ): boolean {
    if (itemId === 'energy_bar') {
      if (this.energyBars <= 0) {
        this.audio.playClick();
        this.callbacks.onToast('No Crunchy Energy Bars left!', 'warn');
        return false;
      }
      const needsAny = PARTY_KIDS.some((k) => {
        const st = this.partyState[k.id];
        return !st.ko && (st.energy < st.maxEnergy || st.focus < st.maxFocus);
      });
      if (!needsAny) {
        this.audio.playClick();
        this.callbacks.onToast('Crew is already at full Energy & Focus!', 'info');
        return false;
      }
      this.energyBars -= 1;
      for (const kid of PARTY_KIDS) {
        const st = this.partyState[kid.id];
        if (!st.ko) {
          st.energy = Math.min(st.maxEnergy, st.energy + 45);
          st.focus = Math.min(st.maxFocus, st.focus + 18);
        }
      }
      this.audio.playHeal();
      for (const u of units) {
        this.spawnRingVfx(u.sprite.x, u.sprite.y - 20, 0xfacc15, 42);
      }
      this.callbacks.onToast(
        'Shared Crunchy Energy Bar! Crew restored +45 Energy & +18 Focus!',
        'loot'
      );
      return true;
    }

    // cocoa_thermos
    if (this.cocoaThermoses <= 0) {
      this.audio.playClick();
      this.callbacks.onToast('No Hot Cocoa Thermoses left!', 'warn');
      return false;
    }
    const needsAny = PARTY_KIDS.some((k) => {
      const st = this.partyState[k.id];
      return (
        st.ko ||
        st.energy < st.maxEnergy ||
        st.focus < st.maxFocus ||
        st.statuses.low_battery > 0 ||
        st.statuses.distracted > 0 ||
        st.statuses.muted > 0
      );
    });
    if (!needsAny) {
      this.audio.playClick();
      this.callbacks.onToast('Crew is already 100% topped off!', 'info');
      return false;
    }
    this.cocoaThermoses -= 1;
    for (const kid of PARTY_KIDS) {
      const st = this.partyState[kid.id];
      st.ko = false;
      st.energy = st.maxEnergy;
      st.focus = st.maxFocus;
      st.statuses.low_battery = 0;
      st.statuses.distracted = 0;
      st.statuses.muted = 0;
    }
    this.audio.playHeal();
    for (const u of units) {
      this.spawnRingVfx(u.sprite.x, u.sprite.y - 20, 0xf472b6, 48);
    }
    this.callbacks.onToast(
      'Poured Hot Cocoa Thermos! Crew 100% Energy, Focus & Cleansed!',
      'loot'
    );
    return true;
  }

  upgradeGearSlot(
    slotId: GearSlotId,
    units: PartyUnitRef[]
  ): { ok: boolean; message: string } {
    const def = GEAR_SLOT_BY_ID[slotId];
    if (!def) return { ok: false, message: 'Unknown gear slot.' };

    const currentTier = this.gearTiers[slotId] ?? 0;
    if (currentTier >= MAX_GEAR_TIER) {
      this.audio.playClick();
      const msg = `${def.slotLabel} are already maxed at Tier ${MAX_GEAR_TIER}!`;
      this.callbacks.onToast(msg, 'info');
      return { ok: false, message: msg };
    }

    const nextTierDef = def.tiers.find((t) => t.tier === currentTier + 1);
    if (!nextTierDef) return { ok: false, message: 'Max tier reached.' };

    if (
      this.pocketChange < nextTierDef.costCoins ||
      this.scrapParts < nextTierDef.costScrap
    ) {
      this.audio.playClick();
      const msg = `Need ${nextTierDef.costCoins}¢ & ${nextTierDef.costScrap} Scrap to craft ${nextTierDef.name}.`;
      this.callbacks.onToast(msg, 'warn');
      return { ok: false, message: msg };
    }

    this.pocketChange -= nextTierDef.costCoins;
    this.scrapParts -= nextTierDef.costScrap;
    this.gearTiers[slotId] = nextTierDef.tier;
    this.recomputeAllPartyStats(true);

    this.audio.playCraftUpgrade();
    for (const u of units) {
      this.spawnRingVfx(u.sprite.x, u.sprite.y - 20, 0xfb923c, 48);
    }

    const statLabel = def.stat.toUpperCase();
    const msg = `Sam crafted ${nextTierDef.name} (Tier ${nextTierDef.tier})! Crew +${nextTierDef.bonus} ${statLabel}!`;
    this.callbacks.onToast(msg, 'loot');
    return { ok: true, message: msg };
  }

  // ===== PUBLIC READOUTS =====
  isInCombat(): boolean {
    return this.inCombat;
  }

  getScore(): number {
    return this.score;
  }

  getCoins(): number {
    return this.pocketChange;
  }

  getSnacks(): number {
    return this.juiceBoxes;
  }

  getBatteryPacks(): number {
    return this.batteryPacks;
  }

  getEnergyBars(): number {
    return this.energyBars;
  }

  getCocoaThermoses(): number {
    return this.cocoaThermoses;
  }

  getScrapParts(): number {
    return this.scrapParts;
  }

  getGearTiers(): GearTiersMap {
    return { ...this.gearTiers };
  }

  getLootDropsCount(): number {
    return this.lootDrops.length;
  }

  getDefeatedCount(): number {
    return this.defeatedCount;
  }

  getStandingLives(): number {
    return PARTY_KIDS.filter((k) => !this.partyState[k.id].ko).length;
  }

  getKidReflex(id: KidId): number {
    const st = this.partyState[id];
    let r = st.stats.reflex;
    if (st.statuses.caffeinated > 0) r *= 1.25;
    if (st.statuses.low_battery > 0) r *= 0.72;
    return r;
  }

  getMemberRuntimeStats(id: KidId): {
    energy: number;
    maxEnergy: number;
    focus: number;
    maxFocus: number;
    ko: boolean;
  } {
    const st = this.partyState[id];
    return {
      energy: Math.round(st.energy),
      maxEnergy: st.maxEnergy,
      focus: Math.round(st.focus),
      maxFocus: st.maxFocus,
      ko: st.ko,
    };
  }

  getHudSnapshot(): CombatHudSnapshot {
    const party: PartyMemberHudState[] = PARTY_KIDS.map((k) => {
      const st = this.partyState[k.id];
      return {
        id: k.id,
        level: st.level,
        xp: st.xp,
        xpToNext: getXpForNextLevel(st.level),
        totalXp: st.totalXp,
        energy: Math.round(st.energy),
        maxEnergy: st.maxEnergy,
        focus: Math.round(st.focus),
        maxFocus: st.maxFocus,
        stats: {
          ...st.stats,
          energy: Math.round(st.energy),
          focus: Math.round(st.focus),
        },
        unlockedTraits: getUnlockedTraits(k.id, st.level),
        ko: st.ko,
        buffed:
          st.hustleBuffTimer > 0 ||
          st.reflexBuffTimer > 0 ||
          st.statuses.caffeinated > 0,
        statuses: getActiveStatusesList(st.statuses),
      };
    });

    const bossActive =
      this.activeMap === 'rooftop' && Boolean(this.primaryBossTarget);
    const engagedCount = bossActive
      ? 1
      : this.enemies.filter((e) => e.alive && e.engaged).length;
    const leoVibe = this.partyState.leo.stats.vibe;
    return {
      inCombat: this.inCombat,
      engagedCount,
      targetName: bossActive && this.primaryBossTarget
        ? this.primaryBossTarget.name
        : this.primaryTarget
        ? this.primaryTarget.archetype.name
        : null,
      targetHp: bossActive && this.primaryBossTarget
        ? this.primaryBossTarget.hp
        : this.primaryTarget
        ? this.primaryTarget.hp
        : 0,
      targetMaxHp: bossActive && this.primaryBossTarget
        ? this.primaryBossTarget.maxHp
        : this.primaryTarget
        ? this.primaryTarget.maxHp
        : 0,
      targetStatuses: this.primaryTarget
        ? getActiveStatusesList(this.primaryTarget.statuses)
        : [],
      coins: this.pocketChange,
      pocketChange: this.pocketChange,
      snacks: this.juiceBoxes,
      juiceBoxes: this.juiceBoxes,
      batteryPacks: this.batteryPacks,
      energyBars: this.energyBars,
      cocoaThermoses: this.cocoaThermoses,
      scrapParts: this.scrapParts,
      gearTiers: { ...this.gearTiers },
      gearBonuses: computeGearStatBonuses(this.gearTiers),
      leoVibe,
      familyDiscountPct: this.getFamilyDiscountPct(),
      defeatedCount: this.defeatedCount,
      skillCooldowns: [this.skillCooldowns[0], this.skillCooldowns[1]],
      healCooldown: this.healCooldown,
      batteryCooldown: this.batteryCooldown,
      party,
    };
  }

  getPartyProgressionSnapshot(): Array<{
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
  }> {
    return PARTY_KIDS.map((k) => {
      const st = this.partyState[k.id];
      return {
        id: k.id,
        level: st.level,
        xp: st.xp,
        xpToNext: getXpForNextLevel(st.level),
        energy: Math.round(st.energy),
        maxEnergy: st.stats.maxEnergy,
        focus: Math.round(st.focus),
        maxFocus: st.stats.maxFocus,
        hustle: st.stats.hustle,
        grit: st.stats.grit,
        tech: st.stats.tech,
        reflex: st.stats.reflex,
        vibe: st.stats.vibe,
        unlockedTraits: getUnlockedTraits(k.id, st.level).map((t) => t.name),
        statuses: getActiveStatusesList(st.statuses).map((s) => s.id),
      };
    });
  }

  grantBonusLoot(opts: {
    coins?: number;
    scrap?: number;
    batteryPacks?: number;
    juiceBoxes?: number;
    cocoaThermoses?: number;
    score?: number;
    xp?: number;
  }): LevelUpEvent[] {
    if (opts.coins) this.pocketChange += opts.coins;
    if (opts.scrap) this.scrapParts += opts.scrap;
    if (opts.batteryPacks) {
      this.batteryPacks = Math.min(9, this.batteryPacks + opts.batteryPacks);
    }
    if (opts.juiceBoxes) {
      this.juiceBoxes = Math.min(9, this.juiceBoxes + opts.juiceBoxes);
    }
    if (opts.cocoaThermoses) {
      this.cocoaThermoses = Math.min(9, this.cocoaThermoses + opts.cocoaThermoses);
    }
    if (opts.score) this.score += opts.score;
    if (opts.xp && opts.xp > 0) {
      return this.awardPartyXp(opts.xp);
    }
    return [];
  }

  getEnemiesSnapshot(): Array<{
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
  }> {
    return this.enemies.map((e) => ({
      id: e.def.id,
      mapId: e.def.mapId ?? 'oakridge',
      archetype: e.archetype.id,
      name: e.archetype.name,
      x: Math.round(e.sprite.x),
      y: Math.round(e.sprite.y),
      hp: e.hp,
      maxHp: e.maxHp,
      engaged: e.engaged,
      alive: e.alive,
      statuses: getActiveStatusesList(e.statuses).map((s) => s.id),
    }));
  }

  /**
   * Used by Payphone / Charging Station kiosks: restores a generous chunk of
   * Energy & Focus, wakes KO'd kids, and clears static debuffs.
   */
  quickChargeParty(fraction = 0.5): boolean {
    let restoredAny = false;
    for (const kid of PARTY_KIDS) {
      const st = this.partyState[kid.id];
      const hasDebuff =
        st.statuses.low_battery > 0 ||
        st.statuses.distracted > 0 ||
        st.statuses.muted > 0;
      const enAdd = Math.round(st.maxEnergy * fraction);
      const focAdd = Math.round(st.maxFocus * fraction);
      if (st.ko || st.energy < st.maxEnergy || st.focus < st.maxFocus || hasDebuff) {
        st.ko = false;
        st.koLabel.setVisible(false);
        st.energy = Math.min(st.maxEnergy, st.energy + enAdd);
        st.focus = Math.min(st.maxFocus, st.focus + focAdd);
        st.statuses.low_battery = 0;
        st.statuses.distracted = 0;
        st.statuses.muted = 0;
        restoredAny = true;
      }
    }
    return restoredAny;
  }

  exportSaveState(): {
    score: number;
    defeatedCount: number;
    pocketChange: number;
    juiceBoxes: number;
    batteryPacks: number;
    energyBars: number;
    cocoaThermoses: number;
    scrapParts: number;
    gearTiers: GearTiersMap;
    party: Array<{
      id: KidId;
      level: number;
      xp: number;
      totalXp: number;
      energy: number;
      focus: number;
      ko: boolean;
    }>;
  } {
    return {
      score: this.score,
      defeatedCount: this.defeatedCount,
      pocketChange: this.pocketChange,
      juiceBoxes: this.juiceBoxes,
      batteryPacks: this.batteryPacks,
      energyBars: this.energyBars,
      cocoaThermoses: this.cocoaThermoses,
      scrapParts: this.scrapParts,
      gearTiers: { ...this.gearTiers },
      party: PARTY_KIDS.map((kid) => {
        const st = this.partyState[kid.id];
        return {
          id: kid.id,
          level: st.level,
          xp: st.xp,
          totalXp: st.totalXp,
          energy: Math.round(st.energy),
          focus: Math.round(st.focus),
          ko: st.ko,
        };
      }),
    };
  }

  importSaveState(data: {
    score: number;
    defeatedCount: number;
    pocketChange: number;
    juiceBoxes: number;
    batteryPacks: number;
    energyBars: number;
    cocoaThermoses: number;
    scrapParts: number;
    gearTiers: GearTiersMap;
    party: Array<{
      id: KidId;
      level: number;
      xp: number;
      totalXp: number;
      energy: number;
      focus: number;
      ko: boolean;
    }>;
  }): void {
    this.score = data.score;
    this.defeatedCount = data.defeatedCount;
    this.pocketChange = data.pocketChange;
    this.juiceBoxes = data.juiceBoxes;
    this.batteryPacks = data.batteryPacks;
    this.energyBars = data.energyBars;
    this.cocoaThermoses = data.cocoaThermoses;
    this.scrapParts = data.scrapParts;
    this.gearTiers = { ...data.gearTiers };

    for (const saved of data.party) {
      const st = this.partyState[saved.id];
      if (!st) continue;
      st.level = Math.max(1, Math.min(MAX_LEVEL, saved.level));
      st.xp = Math.max(0, saved.xp);
      st.totalXp = Math.max(0, saved.totalXp);
      const eff = this.computeEffectiveStats(saved.id, st.level);
      st.stats = eff;
      st.maxEnergy = eff.maxEnergy;
      st.maxFocus = eff.maxFocus;
      st.energy = Math.max(0, Math.min(st.maxEnergy, saved.energy));
      st.focus = Math.max(0, Math.min(st.maxFocus, saved.focus));
      st.ko = saved.ko && st.energy <= 0;
      st.statuses = createEmptyStatuses();
      st.hustleBuffTimer = 0;
      st.reflexBuffTimer = 0;
      st.atb = 0.2;
      st.koLabel.setVisible(st.ko);
    }

    // Disengage enemies cleanly after loading a save
    for (const enemy of this.enemies) {
      enemy.engaged = false;
    }
    this.inCombat = false;
    this.primaryTarget = null;
    this.primaryBossTarget = null;
    this.targetReticle.setVisible(false);
  }
}
