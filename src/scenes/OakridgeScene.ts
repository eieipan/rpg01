import Phaser from 'phaser';
import {
  registerAutoSave,
  setTouchControls,
} from '@pillowfort/web-kit/platform';
import { GameAudio, MUSIC_TRACK_LABELS } from '../audio';
import { CombatManager, PartyUnitRef } from '../combat/CombatManager';
import {
  ARCADE_HEIGHT,
  ARCADE_PLAYER_SPAWN,
  ARCADE_WIDTH,
  ArcadeInteractableDef,
  OAKRIDGE_ARCADE_EXIT_POS,
} from '../data/arcadeMap';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { PARTY_BY_ID, PARTY_KIDS } from '../data/party';
import {
  extractSaveSummary,
  loadSaveData,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  writeSaveData,
} from '../data/saveSystem';
import {
  ARCADE_BACKROOM_LOCKED_DIALOGUE,
  ARCADE_BACKROOM_NODE_DIALOGUE,
  ARCADE_CLAW_DIALOGUE,
  ARCADE_HIGHSCORE_DIALOGUE,
  createInitialQuests,
  EPILOGUE_CUTSCENE,
  EPILOGUE_CUTSCENE_TITLE,
  PARK_GLITCH_ENEMY_IDS,
  PARK_QUEST_COMPLETED_DIALOGUE,
  PARK_QUEST_OFFER_DIALOGUE,
  PARK_QUEST_TURNIN_DIALOGUE,
  ROOFTOP_DISH_RESTORED_DIALOGUE,
  SCENE_1_CUTSCENE,
  SCENE_1_CUTSCENE_TITLE,
  SCENE_2_ARCADE_INTRO,
  SCENE_2_CUTSCENE_TITLE,
  SCENE_3_BOSS_INTRO,
  SCENE_3_CUTSCENE_TITLE,
  SCENE_3_VICTORY_CUTSCENE,
  SCENE_3_VICTORY_TITLE,
  speakerNameToId,
  SUBWAY_INTRO_DIALOGUE,
  SUBWAY_INTRO_TITLE,
  SUBWAY_NODE_STABILIZED_DIALOGUE,
  SUBWAY_TICKET_BOOTH_DIALOGUE,
  WORLD_NPCS,
} from '../data/story';
import {
  OAKRIDGE_TOWER_EXIT_POS,
  ROOFTOP_HEIGHT,
  ROOFTOP_PLAYER_SPAWN,
  ROOFTOP_WIDTH,
  RooftopInteractableDef,
} from '../data/rooftopMap';
import {
  OAKRIDGE_SUBWAY_EXIT_POS,
  SUBWAY_HEIGHT,
  SUBWAY_PLAYER_SPAWN,
  SUBWAY_WIDTH,
  SubwayInteractableDef,
} from '../data/subwayMap';
import {
  ALLEYWAY_ZONE,
  BUILDINGS,
  CENTRAL_PARK,
  EXTRA_SOLIDS,
  GLITCH_ZONES,
  LANDMARKS,
  PARK_LOST_RELAYS,
  PARK_POND,
  ParkRelayDef,
  PAYPHONE_KIOSKS,
  PLAYER_SPAWN,
  PROPS,
  ROADS,
  SCHOOL_COURT,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  ZONE_REGIONS,
} from '../data/townMap';
import { createInitialGearTiers } from '../data/shops';
import {
  CutsceneCue,
  DialogueLine,
  EpilogueSummary,
  GameStateSnapshot,
  GearSlotId,
  KidId,
  LandmarkZone,
  LevelUpEvent,
  MapId,
  MusicMode,
  MusicTrackId,
  ParkSideQuestStage,
  PayphoneKioskDef,
  QuestItem,
  SaveSlotSummary,
  ShopId,
  ShopItemId,
  SignalBreakSaveData,
  WorldNpcDef,
} from '../types';
import { GameHud } from '../ui/hud';
import { ArcadeDungeonLayer } from './ArcadeDungeonLayer';
import { RooftopBossLayer } from './RooftopBossLayer';
import { SubwayDungeonLayer } from './SubwayDungeonLayer';

type Facing = 'down' | 'left' | 'right' | 'up';

interface PathSample {
  x: number;
  y: number;
  facing: Facing;
  dist: number;
}

interface PartyFollower {
  kidId: KidId;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  facing: Facing;
  moving: boolean;
}

interface GlitchSpark {
  rect: Phaser.GameObjects.Rectangle;
  baseX: number;
  baseY: number;
  radius: number;
  timer: number;
  period: number;
}

interface NpcRuntime {
  def: WorldNpcDef;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  glitchRects: Phaser.GameObjects.Rectangle[];
  bubbleBg: Phaser.GameObjects.Graphics;
  bubbleText: Phaser.GameObjects.Text;
  laserDot?: Phaser.GameObjects.Arc;
  laserBeam?: Phaser.GameObjects.Triangle;
  baseX: number;
  baseY: number;
}

interface KioskRuntime {
  def: PayphoneKioskDef;
  led: Phaser.GameObjects.Arc;
  ring: Phaser.GameObjects.Arc;
}

const FOLLOWER_SPACING = 36;
const KID_SPRITE_SCALE = 0.22;

export class OakridgeScene extends Phaser.Scene {
  private audio!: GameAudio;
  private hud!: GameHud;
  private combat!: CombatManager;
  private hudSyncTimer = 0;

  private started = false;
  private currentMap: MapId = 'oakridge';
  private mapTransitioning = false;
  private scene2IntroPlayed = false;
  private scene3IntroPlayed = false;
  private subwayIntroPlayed = false;
  private epilogueCompleted = false;
  private adultsUnfrozen = false;
  private cutsceneKind:
    | 'scene1'
    | 'scene2'
    | 'scene3_intro'
    | 'scene3_victory'
    | 'subway_intro'
    | 'epilogue'
    | null = null;
  private pendingVictoryLevelUps: LevelUpEvent[] = [];
  private partyOrder: KidId[] = ['leo', 'maya', 'toby', 'chloe', 'sam'];
  private activeKidId: KidId = 'leo';
  private facing: Facing = 'down';
  private isMoving = false;
  private currentZoneLabel = "LEO'S CORNER STORE";
  private currentZoneGlitch = false;

  private player!: Phaser.Physics.Arcade.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private followers: PartyFollower[] = [];
  private pathHistory: PathSample[] = [];
  private totalTrailDist = 0;
  private lastLeaderX = PLAYER_SPAWN.x;
  private lastLeaderY = PLAYER_SPAWN.y;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private townCollider!: Phaser.Physics.Arcade.Collider;
  private townObjects: Phaser.GameObjects.GameObject[] = [];
  private arcadeSolids!: Phaser.Physics.Arcade.StaticGroup;
  private arcadeCollider!: Phaser.Physics.Arcade.Collider;
  private arcadeLayer!: ArcadeDungeonLayer;
  private nearbyArcadeObj: ArcadeInteractableDef | null = null;
  private subwaySolids!: Phaser.Physics.Arcade.StaticGroup;
  private subwayCollider!: Phaser.Physics.Arcade.Collider;
  private subwayLayer!: SubwayDungeonLayer;
  private nearbySubwayObj: SubwayInteractableDef | null = null;
  private rooftopSolids!: Phaser.Physics.Arcade.StaticGroup;
  private rooftopCollider!: Phaser.Physics.Arcade.Collider;
  private rooftopLayer!: RooftopBossLayer;
  private nearbyRooftopObj: RooftopInteractableDef | null = null;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyE!: Phaser.Input.Keyboard.Key;
  private keyJ!: Phaser.Input.Keyboard.Key;
  private keyQ!: Phaser.Input.Keyboard.Key;
  private keyR!: Phaser.Input.Keyboard.Key;
  private keyF!: Phaser.Input.Keyboard.Key;
  private keyG!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyTab!: Phaser.Input.Keyboard.Key;
  private keyM!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;
  private numberKeys: Phaser.Input.Keyboard.Key[] = [];

  // Tap/click-to-walk target
  private walkTarget: Phaser.Math.Vector2 | null = null;
  private walkMarker!: Phaser.GameObjects.Arc;

  // NPCs, Kiosks, Landmark, Dialogue, Cutscene & Quest state
  private npcs: NpcRuntime[] = [];
  private kiosks: KioskRuntime[] = [];
  private nearbyNpc: WorldNpcDef | null = null;
  private nearbyKiosk: PayphoneKioskDef | null = null;
  private activeKiosk: PayphoneKioskDef | null = null;
  private cachedSaveSummary: SaveSlotSummary | null = null;
  private unsubscribeAutoSave?: () => void;
  private nearbyLandmark: LandmarkZone | null = null;
  private activeDialogueLines: DialogueLine[] | null = null;
  private dialogueIndex = 0;
  private cutsceneActive = false;
  private cutsceneTweens: Phaser.Tweens.Tween[] = [];
  private quests: QuestItem[] = createInitialQuests();

  // Park Side Quest state (Benny's Lost Signal Relays)
  private parkQuestStage: ParkSideQuestStage = 'not_started';
  private parkRelays: Array<{
    def: ParkRelayDef;
    collected: boolean;
    ring: Phaser.GameObjects.Arc;
    core: Phaser.GameObjects.Rectangle;
    tag: Phaser.GameObjects.Text;
    phase: number;
  }> = [];
  private parkFountainRing?: Phaser.GameObjects.Arc;
  private parkFountainJet?: Phaser.GameObjects.Ellipse;

  // Ambient visual effects
  private glitchSparks: GlitchSpark[] = [];
  private glitchRings: Phaser.GameObjects.Arc[] = [];
  private waterRipples: Phaser.GameObjects.Rectangle[] = [];
  private towerBeacon!: Phaser.GameObjects.Arc;
  private elapsedTime = 0;
  private titlePanAngle = 0;

  // Resize callback ref for clean teardown
  private handleResizeBound?: () => void;

  constructor() {
    super({ key: 'OakridgeScene' });
  }

  init(data?: { audio?: GameAudio; hud?: GameHud }): void {
    if (data?.audio) this.audio = data.audio;
    if (data?.hud) this.hud = data.hud;
    this.started = false;
    this.currentMap = 'oakridge';
    this.mapTransitioning = false;
    this.scene2IntroPlayed = false;
    this.scene3IntroPlayed = false;
    this.subwayIntroPlayed = false;
    this.epilogueCompleted = false;
    this.adultsUnfrozen = false;
    this.cutsceneKind = null;
    this.pendingVictoryLevelUps = [];
    this.partyOrder = ['leo', 'maya', 'toby', 'chloe', 'sam'];
    this.activeKidId = 'leo';
    this.facing = 'down';
    this.isMoving = false;
    this.followers = [];
    this.pathHistory = [];
    this.totalTrailDist = 0;
    this.lastLeaderX = PLAYER_SPAWN.x;
    this.lastLeaderY = PLAYER_SPAWN.y;
    this.townObjects = [];
    this.nearbyArcadeObj = null;
    this.nearbySubwayObj = null;
    this.nearbyRooftopObj = null;
    this.walkTarget = null;
    this.npcs = [];
    this.kiosks = [];
    this.nearbyNpc = null;
    this.nearbyKiosk = null;
    this.activeKiosk = null;
    this.nearbyLandmark = null;
    this.activeDialogueLines = null;
    this.dialogueIndex = 0;
    this.cutsceneActive = false;
    this.cutsceneTweens = [];
    this.quests = createInitialQuests();
    this.parkQuestStage = 'not_started';
    this.parkRelays = [];
    this.parkFountainRing = undefined;
    this.parkFountainJet = undefined;
    this.glitchSparks = [];
    this.glitchRings = [];
    this.waterRipples = [];
    this.elapsedTime = 0;
    this.titlePanAngle = 0;
  }

  preload(): void {
    // Load 5 kid directional 4x4 spritesheets
    for (const kid of PARTY_KIDS) {
      if (!this.textures.exists(kid.spriteKey)) {
        this.load.spritesheet(kid.spriteKey, kid.spritePath, {
          frameWidth: kid.frameSize,
          frameHeight: kid.frameSize,
        });
      }
    }

    // Load landmark buildings
    for (const bldg of BUILDINGS) {
      if (!this.textures.exists(bldg.key)) {
        this.load.image(bldg.key, bldg.path);
      }
    }

    // Load interactive neighborhood NPCs (Leo's Dad, Maya's Aunt)
    for (const npc of WORLD_NPCS) {
      if (!this.textures.exists(npc.spriteKey)) {
        this.load.image(npc.spriteKey, npc.spritePath);
      }
    }

    // Load prop sheets (trees/bushes + parked cars)
    if (!this.textures.exists('prop_trees')) {
      this.load.spritesheet('prop_trees', 'assets/sprites/prop_trees_sheet_4x1.png', {
        frameWidth: 256,
        frameHeight: 256,
      });
    }
    if (!this.textures.exists('prop_cars')) {
      this.load.spritesheet('prop_cars', 'assets/sprites/prop_cars_sheet_4x1.png', {
        frameWidth: 512,
        frameHeight: 512,
      });
    }

    // Load Scene 2 Frozen Arcade dungeon props
    if (!this.textures.exists('prop_claw_machine')) {
      this.load.image('prop_claw_machine', 'assets/sprites/prop_claw_machine.png');
    }
    if (!this.textures.exists('prop_highscore_cabinet')) {
      this.load.image('prop_highscore_cabinet', 'assets/sprites/prop_highscore_cabinet.png');
    }
    if (!this.textures.exists('prop_signal_node')) {
      this.load.image('prop_signal_node', 'assets/sprites/prop_signal_node.png');
    }
    if (!this.textures.exists('prop_arcade_cabinets')) {
      this.load.spritesheet(
        'prop_arcade_cabinets',
        'assets/sprites/prop_arcade_cabinets_sheet_4x1.png',
        {
          frameWidth: 512,
          frameHeight: 512,
        }
      );
    }

    // Load Scene 3 Relay Tower Rooftop boss & prop sprites
    if (!this.textures.exists('boss_404_golem_p1')) {
      this.load.image('boss_404_golem_p1', 'assets/sprites/boss_404_golem_p1.png');
    }
    if (!this.textures.exists('boss_404_golem_p2')) {
      this.load.image('boss_404_golem_p2', 'assets/sprites/boss_404_golem_p2.png');
    }
    if (!this.textures.exists('prop_antenna_node')) {
      this.load.image('prop_antenna_node', 'assets/sprites/prop_antenna_node.png');
    }
    if (!this.textures.exists('prop_relay_dish')) {
      this.load.image('prop_relay_dish', 'assets/sprites/prop_relay_dish.png');
    }

    // Load suburban glitch enemy sprites
    for (const arch of Object.values(ENEMY_ARCHETYPES)) {
      if (!this.textures.exists(arch.spriteKey)) {
        this.load.image(arch.spriteKey, arch.spritePath);
      }
    }

    // Load 4x1 modern loot pickup icons (Pocket Change, Juice Box, Battery Pack, Scrap Parts)
    if (!this.textures.exists('loot_items')) {
      this.load.spritesheet('loot_items', 'assets/sprites/loot_items_sheet_4x1.png', {
        frameWidth: 512,
        frameHeight: 512,
      });
    }
  }

  private trackTown<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.townObjects.push(obj);
    return obj;
  }

  private syncQuestsHud(pulse = false): void {
    const preferIds =
      this.currentMap === 'arcade'
        ? ['open_arcade_backroom', 'recover_arcade_node', 'investigate_arcade']
        : this.currentMap === 'subway'
        ? ['investigate_subway']
        : this.currentMap === 'rooftop'
        ? ['defeat_404_golem', 'inspect_wifi_tower']
        : undefined;
    this.hud.updateQuests(this.quests, pulse, preferIds);
  }

  private setTownVisible(visible: boolean): void {
    for (const obj of this.townObjects) {
      if (
        'setVisible' in obj &&
        typeof (obj as { setVisible: (v: boolean) => void }).setVisible === 'function'
      ) {
        (obj as { setVisible: (v: boolean) => void }).setVisible(visible);
      }
    }
    if (visible) {
      this.syncParkRelaysVisibility();
    }
  }

  create(): void {
    this.physics.world.setBounds(32, 32, WORLD_WIDTH - 64, WORLD_HEIGHT - 64);

    // 1. Paint crisp suburban ground canvas texture once
    this.ensureGroundTexture();
    this.trackTown(
      this.add.image(0, 0, 'oakridge_ground').setOrigin(0, 0).setDepth(-100)
    );

    // 2. Build solid collision static group
    this.solids = this.physics.add.staticGroup();
    this.placeBuildingsAndProps();
    this.placeExtraSolids();
    this.placeWorldNpcs();
    this.placePayphoneKiosks();
    this.placeParkSideQuestRelays();
    this.createAmbientDetails();
    this.createGlitchZoneEffects();

    // 2b. Build Scene 2: The Frozen Arcade interior dungeon layer (hidden until entered)
    this.arcadeSolids = this.physics.add.staticGroup();
    this.arcadeLayer = new ArcadeDungeonLayer(this, this.audio, this.arcadeSolids, {
      onTokenCollected: (value, x, y) => {
        this.combat.grantBonusLoot({ coins: value, score: 25 });
        this.hud.updateCombatHud(this.combat.getHudSnapshot());
        const txt = this.add
          .text(x, y - 14, `+${value}¢ TOKEN`, {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '10px',
            fontStyle: 'bold',
            color: '#fde047',
            stroke: '#090714',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(3700);
        this.tweens.add({
          targets: txt,
          y: y - 42,
          alpha: 0,
          duration: 750,
          ease: 'Cubic.easeOut',
          onComplete: () => txt.destroy(),
        });
      },
      onPuzzleSolved: () => {
        const qDoor = this.quests.find((q) => q.id === 'open_arcade_backroom');
        if (qDoor && qDoor.status !== 'completed') {
          qDoor.status = 'completed';
        }
        const qNode = this.quests.find((q) => q.id === 'recover_arcade_node');
        if (qNode && qNode.status === 'locked') {
          qNode.status = 'active';
        }
        this.syncQuestsHud(true);
        this.hud.showToast(
          'BACK ROOM UNLOCKED! All 3 pressure tiles synced!',
          'loot'
        );
      },
      onHeroMachineClicked: (id) => {
        if (
          !this.started ||
          this.currentMap !== 'arcade' ||
          this.cutsceneActive ||
          this.activeDialogueLines ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isLevelUpModalOpen()
        ) {
          return;
        }
        this.interactWithArcadeObject(id);
      },
    });

    // 2b-ii. Build Side Dungeon: The Subway Underpass layer (hidden until entered)
    this.subwaySolids = this.physics.add.staticGroup();
    this.subwayLayer = new SubwayDungeonLayer(this, this.audio, this.subwaySolids, {
      onPickupCollected: (type, amount, x, y) => {
        if (type === 'scrap_parts') {
          this.combat.grantBonusLoot({ scrap: amount, score: 35 });
        } else {
          this.combat.grantBonusLoot({ coins: amount, score: 25 });
        }
        this.hud.updateCombatHud(this.combat.getHudSnapshot());
        const label =
          type === 'scrap_parts' ? `+${amount} SCRAP` : `+${amount}¢ CHANGE`;
        const color = type === 'scrap_parts' ? '#fdba74' : '#fde047';
        const txt = this.add
          .text(x, y - 14, label, {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '10px',
            fontStyle: 'bold',
            color,
            stroke: '#090f17',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(3700);
        this.tweens.add({
          targets: txt,
          y: y - 42,
          alpha: 0,
          duration: 750,
          ease: 'Cubic.easeOut',
          onComplete: () => txt.destroy(),
        });
      },
      onTurnstileHit: (hit) => {
        this.combat.applyHazardDamage({
          kidId: hit.kidId,
          damage: hit.damage,
          sourceX: hit.turnstileX,
          sourceY: hit.turnstileY,
          label: '⚡',
          colorHex: 0xf43f5e,
        });
        if (hit.isLeader) {
          // Brief knockback away from the spinning turnstile + camera shake
          const dx = this.player.x - hit.turnstileX;
          const dy = this.player.y - hit.turnstileY;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const pushX = Phaser.Math.Clamp(
            this.player.x + (dx / dist) * 34,
            132,
            SUBWAY_WIDTH - 132
          );
          const pushY = Phaser.Math.Clamp(
            this.player.y + (dy / dist) * 34,
            110,
            SUBWAY_HEIGHT - 86
          );
          this.walkTarget = null;
          this.walkMarker.setVisible(false);
          this.player.setPosition(pushX, pushY);
          this.cameras.main.shake(150, 0.006);
          this.hud.showToast(
            'ZAPPED by Rogue Turnstile! Wait for the ring to cool down!',
            'warn'
          );
        }
        this.hud.updateCombatHud(this.combat.getHudSnapshot());
      },
      onInteractableClicked: (id) => {
        if (
          !this.started ||
          this.currentMap !== 'subway' ||
          this.cutsceneActive ||
          this.activeDialogueLines ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isLevelUpModalOpen()
        ) {
          return;
        }
        this.interactWithSubwayObject(id);
      },
    });

    // 2c. Build Scene 3: The Relay Tower Rooftop boss arena layer (hidden until ascended)
    this.rooftopSolids = this.physics.add.staticGroup();
    this.rooftopLayer = new RooftopBossLayer(this, this.audio, this.rooftopSolids, {
      onPhase2Triggered: () => {
        this.hud.showToast(
          'PHASE 2: OVERCLOCKED! Outer shell shed — attack The 404 Golem directly!',
          'combat'
        );
        this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
      },
      onBossDefeated: () => {
        this.handleBossVictory();
      },
      onBossToast: (msg, tone) => this.hud.showToast(msg, tone),
      onBossDamageParty: (hit) => this.combat.applyBossHitToParty(hit),
      onDishClicked: () => {
        if (
          !this.started ||
          this.currentMap !== 'rooftop' ||
          !this.rooftopLayer.isBossDefeated() ||
          this.cutsceneActive ||
          this.activeDialogueLines
        ) {
          return;
        }
        this.audio.playClick();
        this.openDialogue(ROOFTOP_DISH_RESTORED_DIALOGUE, false);
      },
    });

    // 3. Register 4-directional animations for all 5 kids
    this.registerKidAnimations();

    // 4. Create player sprite, drop shadow & 4 caterpillar party followers
    this.playerShadow = this.add
      .ellipse(PLAYER_SPAWN.x, PLAYER_SPAWN.y + 2, 30, 13, 0x0f172a, 0.32)
      .setDepth(PLAYER_SPAWN.y - 2);

    this.player = this.physics.add.sprite(
      PLAYER_SPAWN.x,
      PLAYER_SPAWN.y,
      PARTY_BY_ID[this.activeKidId].spriteKey,
      0
    );
    this.player.setOrigin(0.5, 0.96);
    this.player.setScale(KID_SPRITE_SCALE);
    this.player.setCollideWorldBounds(true);
    this.configurePlayerCollider();
    this.player.setDepth(this.player.y);

    this.townCollider = this.physics.add.collider(this.player, this.solids);
    this.arcadeCollider = this.physics.add.collider(
      this.player,
      this.arcadeSolids
    );
    this.arcadeCollider.active = false;
    this.subwayCollider = this.physics.add.collider(
      this.player,
      this.subwaySolids
    );
    this.subwayCollider.active = false;
    this.rooftopCollider = this.physics.add.collider(
      this.player,
      this.rooftopSolids
    );
    this.rooftopCollider.active = false;

    // Seed initial breadcrumb trail stretching west along Corner Store sidewalk
    this.seedInitialPartyTrail();
    this.createPartyFollowers();

    // 4b. Initialize seamless on-map proximity combat manager
    this.hudSyncTimer = 0;
    this.combat = new CombatManager(this, this.audio, {
      onAutoSwitchLead: (nextKidId) => this.switchKid(nextKidId),
      onPartyWipeRespawn: () => this.respawnPartyAtCornerStore(),
      onToast: (msg, tone) => this.hud.showToast(msg, tone),
      onLevelUp: (events) => this.handleLevelUp(events),
    });
    this.combat.setRooftopBossLayer(this.rooftopLayer);

    // Click/tap-to-walk ring marker
    this.walkMarker = this.add
      .circle(0, 0, 11, 0x38bdf8, 0.25)
      .setStrokeStyle(2, 0x38bdf8, 0.9)
      .setVisible(false)
      .setDepth(5);

    // 5. Input setup
    this.setupInputs();

    // 6. Camera setup (clamped to town bounds, responsive zoom)
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.centerOn(PLAYER_SPAWN.x + 180, PLAYER_SPAWN.y + 120);
    this.updateCameraLayout();

    this.handleResizeBound = () => this.updateCameraLayout();
    this.scale.on('resize', this.handleResizeBound);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.handleResizeBound) {
        this.scale.off('resize', this.handleResizeBound);
      }
      if (this.unsubscribeAutoSave) {
        this.unsubscribeAutoSave();
        this.unsubscribeAutoSave = undefined;
      }
      setTouchControls(null);
    });

    // Notify HUD that scene is ready for Start CTA
    this.hud.setTitleReady();
    this.hud.setMuted(this.audio.isMuted());
    this.hud.setMusicState(this.audio.getMusicMode(), this.audio.getActiveTrack());
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.hud.updateQuests(this.quests, false);
    this.updateZoneBanner();

    // Check for an existing saved game slot (for Title Continue button & Kiosk UI)
    void loadSaveData().then((saved) => {
      if (saved) {
        this.cachedSaveSummary = extractSaveSummary(saved);
        this.hud.setTitleHasSave(this.cachedSaveSummary);
      } else {
        this.cachedSaveSummary = null;
        this.hud.setTitleHasSave(null);
      }
    });
  }

  private seedInitialPartyTrail(): void {
    this.pathHistory = [];
    this.totalTrailDist = 0;
    const totalInitDist = FOLLOWER_SPACING * 4;
    const step = 6;
    const steps = Math.ceil(totalInitDist / step);
    for (let i = 0; i <= steps; i++) {
      const d = Math.min(totalInitDist, i * step);
      const x = PLAYER_SPAWN.x - (totalInitDist - d);
      const y = PLAYER_SPAWN.y;
      this.pathHistory.push({ x, y, facing: 'down', dist: d });
    }
    this.totalTrailDist = totalInitDist;
    this.lastLeaderX = PLAYER_SPAWN.x;
    this.lastLeaderY = PLAYER_SPAWN.y;
  }

  private createPartyFollowers(): void {
    this.followers = [];
    const followerIds = this.partyOrder.slice(1);
    for (let i = 0; i < followerIds.length; i++) {
      const kidId = followerIds[i];
      const kid = PARTY_BY_ID[kidId];
      const sample = this.sampleTrailAt(this.totalTrailDist - (i + 1) * FOLLOWER_SPACING);
      const shadow = this.add
        .ellipse(sample.x, sample.y + 2, 28, 12, 0x0f172a, 0.28)
        .setDepth(sample.y - 2);
      const sprite = this.add.sprite(sample.x, sample.y, kid.spriteKey, 0);
      sprite.setOrigin(0.5, 0.96);
      sprite.setScale(KID_SPRITE_SCALE);
      sprite.setDepth(sample.y);
      sprite.anims.play(`${kidId}_idle_${sample.facing}`, true);
      this.followers.push({
        kidId,
        sprite,
        shadow,
        facing: sample.facing,
        moving: false,
      });
    }
  }

  private sampleTrailAt(targetDist: number): PathSample {
    const history = this.pathHistory;
    if (history.length === 0) {
      return {
        x: this.player.x,
        y: this.player.y,
        facing: this.facing,
        dist: 0,
      };
    }
    if (targetDist <= history[0].dist) {
      return history[0];
    }
    const last = history[history.length - 1];
    if (targetDist >= last.dist) {
      return last;
    }
    // Binary search for bracketing samples
    let lo = 0;
    let hi = history.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (history[mid].dist <= targetDist) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const a = history[lo];
    const b = history[hi];
    const span = b.dist - a.dist;
    const t = span > 0.0001 ? (targetDist - a.dist) / span : 0;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      facing: b.facing,
      dist: targetDist,
    };
  }

  private configurePlayerCollider(): void {
    const kid = PARTY_BY_ID[this.activeKidId];
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    // Source-pixel dimensions (scaled by 0.22 => ~25px wide x 18px tall feet box in world px)
    const w = 116;
    const h = 82;
    body.setSize(w, h, false);
    if (kid.frameSize === 512) {
      // All 5 kids sit in the bottom half of their 512x512 cells
      body.setOffset((512 - w) / 2, 512 - h - 10);
    } else {
      body.setOffset((256 - w) / 2, 256 - h - 8);
    }
  }

  private registerKidAnimations(): void {
    const dirs: Array<{ name: Facing; row: number }> = [
      { name: 'down', row: 0 },
      { name: 'left', row: 1 },
      { name: 'right', row: 2 },
      { name: 'up', row: 3 },
    ];
    for (const kid of PARTY_KIDS) {
      for (const d of dirs) {
        const walkKey = `${kid.id}_walk_${d.name}`;
        const idleKey = `${kid.id}_idle_${d.name}`;
        const start = d.row * 4;
        if (!this.anims.exists(walkKey)) {
          this.anims.create({
            key: walkKey,
            frames: this.anims.generateFrameNumbers(kid.spriteKey, {
              start,
              end: start + 3,
            }),
            frameRate: 8,
            repeat: -1,
          });
        }
        if (!this.anims.exists(idleKey)) {
          this.anims.create({
            key: idleKey,
            frames: [{ key: kid.spriteKey, frame: start }],
            frameRate: 1,
            repeat: 0,
          });
        }
      }
    }
  }

  private ensureGroundTexture(): void {
    if (this.textures.exists('oakridge_ground')) return;
    const tex = this.textures.createCanvas(
      'oakridge_ground',
      WORLD_WIDTH,
      WORLD_HEIGHT
    );
    if (!tex) return;
    const ctx = tex.getContext();

    // Base lush suburban grass
    ctx.fillStyle = '#5fa658';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle tiled grass pixel variation
    for (let y = 0; y < WORLD_HEIGHT; y += 32) {
      for (let x = 0; x < WORLD_WIDTH; x += 32) {
        const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        if (hash % 5 === 0) {
          ctx.fillStyle = '#68b260';
          ctx.fillRect(x, y, 32, 32);
        } else if (hash % 7 === 0) {
          ctx.fillStyle = '#55994e';
          ctx.fillRect(x + 6, y + 10, 6, 4);
          ctx.fillRect(x + 18, y + 22, 6, 4);
        }
        if (hash % 19 === 0) {
          // Tiny sunlit wildflowers
          ctx.fillStyle = hash % 2 === 0 ? '#fde047' : '#f8fafc';
          ctx.fillRect(x + 12, y + 14, 4, 4);
        }
      }
    }

    // Helper for concrete sidewalks & plazas
    const drawSidewalk = (x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = '#cfd5dc';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#9aa3ae';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      // Tile seams
      ctx.fillStyle = 'rgba(120, 132, 146, 0.25)';
      for (let tx = x + 32; tx < x + w; tx += 32) {
        ctx.fillRect(tx, y, 2, h);
      }
      for (let ty = y + 32; ty < y + h; ty += 32) {
        ctx.fillRect(x, ty, w, 2);
      }
    };

    // Sidewalks framing roads
    drawSidewalk(64, ROADS.northAveY - 56, WORLD_WIDTH - 128, ROADS.northAveH + 112);
    drawSidewalk(64, ROADS.southAveY - 56, WORLD_WIDTH - 128, ROADS.southAveH + 112);
    drawSidewalk(ROADS.westStX - 56, 64, ROADS.westStW + 112, WORLD_HEIGHT - 128);
    drawSidewalk(ROADS.eastStX - 56, 64, ROADS.eastStW + 112, WORLD_HEIGHT - 128);

    // Building plazas
    drawSidewalk(140, 320, 420, 210); // Corner Store plaza
    drawSidewalk(910, 320, 440, 210); // Bakery plaza
    drawSidewalk(140, 1380, 420, 220); // Sam's Bike Shop plaza
    drawSidewalk(1680, 740, 420, 320); // Rooftop Arcade plaza
    drawSidewalk(1660, 1370, 420, 240); // Subway Underpass plaza

    // Asphalt roads
    const drawAsphalt = (x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = '#474c57';
      ctx.fillRect(x, y, w, h);
      // Curb highlight lines
      ctx.fillStyle = '#7e8694';
      ctx.fillRect(x, y, w, 4);
      ctx.fillRect(x, y + h - 4, w, 4);
    };

    drawAsphalt(64, ROADS.northAveY, WORLD_WIDTH - 128, ROADS.northAveH);
    drawAsphalt(64, ROADS.southAveY, WORLD_WIDTH - 128, ROADS.southAveH);
    ctx.fillStyle = '#474c57';
    ctx.fillRect(ROADS.westStX, 64, ROADS.westStW, WORLD_HEIGHT - 128);
    ctx.fillRect(ROADS.eastStX, 64, ROADS.eastStW, WORLD_HEIGHT - 128);

    // Dashed road lane markings
    ctx.fillStyle = '#e2e8f0';
    for (let x = 96; x < WORLD_WIDTH - 96; x += 48) {
      const inWest = x > ROADS.westStX - 36 && x < ROADS.westStX + ROADS.westStW + 16;
      const inEast = x > ROADS.eastStX - 36 && x < ROADS.eastStX + ROADS.eastStW + 16;
      if (!inWest && !inEast) {
        ctx.fillRect(x, ROADS.northAveY + ROADS.northAveH / 2 - 3, 24, 6);
        ctx.fillRect(x, ROADS.southAveY + ROADS.southAveH / 2 - 3, 24, 6);
      }
    }
    for (let y = 96; y < WORLD_HEIGHT - 96; y += 48) {
      const inNorth = y > ROADS.northAveY - 36 && y < ROADS.northAveY + ROADS.northAveH + 16;
      const inSouth = y > ROADS.southAveY - 36 && y < ROADS.southAveY + ROADS.southAveH + 16;
      if (!inNorth && !inSouth) {
        ctx.fillRect(ROADS.westStX + ROADS.westStW / 2 - 3, y, 6, 24);
        ctx.fillRect(ROADS.eastStX + ROADS.eastStW / 2 - 3, y, 6, 24);
      }
    }

    // Zebra crosswalks at all 4 intersections + mid-block park crossings
    const drawCrosswalkH = (x: number, y: number, h: number) => {
      ctx.fillStyle = '#f1f5f9';
      for (let sy = y + 10; sy < y + h - 12; sy += 18) {
        ctx.fillRect(x, sy, 34, 10);
      }
    };
    const drawCrosswalkV = (x: number, y: number, w: number) => {
      ctx.fillStyle = '#f1f5f9';
      for (let sx = x + 10; sx < x + w - 12; sx += 18) {
        ctx.fillRect(sx, y, 10, 34);
      }
    };

    // Around intersections
    for (const rx of [ROADS.westStX, ROADS.eastStX]) {
      for (const ry of [ROADS.northAveY, ROADS.southAveY]) {
        drawCrosswalkH(rx - 44, ry, ROADS.northAveH);
        drawCrosswalkH(rx + ROADS.westStW + 10, ry, ROADS.northAveH);
        drawCrosswalkV(rx, ry - 44, ROADS.westStW);
        drawCrosswalkV(rx, ry + ROADS.northAveH + 10, ROADS.westStW);
      }
    }
    // Mid-block crosswalks into Central Park & Wi-Fi Tower
    drawCrosswalkH(1103, ROADS.northAveY, ROADS.northAveH);
    drawCrosswalkH(1103, ROADS.southAveY, ROADS.southAveH);

    // Central Park lawn + warm stone paths + pond
    ctx.fillStyle = '#6ec263';
    ctx.fillRect(CENTRAL_PARK.x, CENTRAL_PARK.y, CENTRAL_PARK.w, CENTRAL_PARK.h);
    ctx.strokeStyle = '#9aa3ae';
    ctx.lineWidth = 6;
    ctx.strokeRect(CENTRAL_PARK.x, CENTRAL_PARK.y, CENTRAL_PARK.w, CENTRAL_PARK.h);

    // Park stone walking paths (cross + loop)
    ctx.fillStyle = '#e7dec8';
    ctx.fillRect(1086, CENTRAL_PARK.y, 68, CENTRAL_PARK.h);
    ctx.fillRect(CENTRAL_PARK.x, 948, CENTRAL_PARK.w, 60);
    // Central fountain/plaza circle
    ctx.beginPath();
    ctx.arc(1120, 978, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c4b89c';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Central Park duck pond
    ctx.fillStyle = '#c4b89c';
    ctx.fillRect(PARK_POND.x - 8, PARK_POND.y - 8, PARK_POND.w + 16, PARK_POND.h + 16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(PARK_POND.x, PARK_POND.y, PARK_POND.w, PARK_POND.h);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(PARK_POND.x + 12, PARK_POND.y + 12, PARK_POND.w - 24, PARK_POND.h - 24);

    // Schoolyard fenced basketball court
    ctx.fillStyle = '#5c6676';
    ctx.fillRect(SCHOOL_COURT.x, SCHOOL_COURT.y, SCHOOL_COURT.w, SCHOOL_COURT.h);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(
      SCHOOL_COURT.x + 16,
      SCHOOL_COURT.y + 16,
      SCHOOL_COURT.w - 32,
      SCHOOL_COURT.h - 32
    );
    // Center court line & circle
    const courtMidX = SCHOOL_COURT.x + SCHOOL_COURT.w / 2;
    const courtMidY = SCHOOL_COURT.y + SCHOOL_COURT.h / 2;
    ctx.beginPath();
    ctx.moveTo(courtMidX, SCHOOL_COURT.y + 16);
    ctx.lineTo(courtMidX, SCHOOL_COURT.y + SCHOOL_COURT.h - 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(courtMidX, courtMidY, 32, 0, Math.PI * 2);
    ctx.stroke();
    // Orange hoops on left/right ends
    ctx.fillStyle = '#f97316';
    ctx.fillRect(SCHOOL_COURT.x + 22, courtMidY - 12, 10, 24);
    ctx.fillRect(SCHOOL_COURT.x + SCHOOL_COURT.w - 32, courtMidY - 12, 10, 24);

    // Wi-Fi Relay Tower concrete utility pad (with hazard stripes)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(990, 1416, 260, 188);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(990, 1416, 260, 188);
    // Yellow/black caution trim at front gate
    for (let sx = 1054; sx < 1186; sx += 16) {
      ctx.fillStyle = (sx / 16) % 2 === 0 ? '#facc15' : '#1e293b';
      ctx.fillRect(sx, 1416, 16, 8);
    }

    // Back Alleyway Glitch Zone (NE block behind Bakery & North of Rooftop Arcade)
    ctx.fillStyle = '#383e4a';
    ctx.fillRect(ALLEYWAY_ZONE.x, ALLEYWAY_ZONE.y, ALLEYWAY_ZONE.w, ALLEYWAY_ZONE.h);
    // Alley entrance connector to North Ave sidewalk
    ctx.fillRect(1820, ALLEYWAY_ZONE.y + ALLEYWAY_ZONE.h, 140, 48);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.strokeRect(ALLEYWAY_ZONE.x + 2, ALLEYWAY_ZONE.y + 2, ALLEYWAY_ZONE.w - 4, ALLEYWAY_ZONE.h - 4);
    // Caution stripes at alley entrance
    for (let sx = 1824; sx < 1952; sx += 16) {
      ctx.fillStyle = ((sx - 1824) / 16) % 2 === 0 ? '#facc15' : '#1e293b';
      ctx.fillRect(sx, ALLEYWAY_ZONE.y + ALLEYWAY_ZONE.h - 8, 16, 8);
    }
    // Digital glitch cracks & neon cables painted on alley pavement
    ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.fillRect(1710, 230, 88, 6);
    ctx.fillRect(1880, 310, 120, 6);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
    ctx.fillRect(1950, 195, 76, 5);
    ctx.fillRect(1745, 390, 96, 5);

    // Subtle Park Glitch Zone static patches on eastern Central Park lawn
    ctx.fillStyle = 'rgba(34, 211, 238, 0.2)';
    ctx.fillRect(1260, 855, 56, 5);
    ctx.fillRect(1310, 1020, 68, 5);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.2)';
    ctx.fillRect(1330, 915, 48, 5);

    // Subtle town boundary hedge border
    ctx.strokeStyle = '#2d6a36';
    ctx.lineWidth = 28;
    ctx.strokeRect(14, 14, WORLD_WIDTH - 28, WORLD_HEIGHT - 28);

    tex.refresh();
  }

  private placeBuildingsAndProps(): void {
    // Buildings
    for (const b of BUILDINGS) {
      const sprite = this.trackTown(this.add.image(b.x, b.y, b.key));
      sprite.setOrigin(0.5, 1);
      sprite.setScale(b.scale);
      sprite.setDepth(b.y + (b.depthOffsetY ?? 0));

      if (b.id === 'arcade') {
        sprite.setInteractive({ useHandCursor: true });
        sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          if (
            !this.started ||
            this.currentMap !== 'oakridge' ||
            this.cutsceneActive ||
            this.activeDialogueLines ||
            this.hud.isPartyModalOpen() ||
            this.hud.isShopModalOpen() ||
            this.hud.isLevelUpModalOpen()
          ) {
            return;
          }
          pointer.event?.stopPropagation?.();
          const dist = Phaser.Math.Distance.Between(
            this.player.x,
            this.player.y,
            1890,
            980
          );
          if (dist <= 165) {
            this.enterArcade(false);
          } else {
            this.walkTarget = new Phaser.Math.Vector2(1890, 992);
            this.walkMarker
              .setPosition(this.walkTarget.x, this.walkTarget.y)
              .setVisible(true)
              .setScale(1.2)
              .setAlpha(0.95);
          }
        });
      } else if (b.id === 'wifi_tower') {
        sprite.setInteractive({ useHandCursor: true });
        sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          if (
            !this.started ||
            this.currentMap !== 'oakridge' ||
            this.cutsceneActive ||
            this.activeDialogueLines ||
            this.hud.isPartyModalOpen() ||
            this.hud.isShopModalOpen() ||
            this.hud.isLevelUpModalOpen()
          ) {
            return;
          }
          pointer.event?.stopPropagation?.();
          const dist = Phaser.Math.Distance.Between(
            this.player.x,
            this.player.y,
            1120,
            1470
          );
          if (dist <= 175) {
            this.enterRooftop(false);
          } else {
            this.walkTarget = new Phaser.Math.Vector2(1120, 1465);
            this.walkMarker
              .setPosition(this.walkTarget.x, this.walkTarget.y)
              .setVisible(true)
              .setScale(1.2)
              .setAlpha(0.95);
          }
        });

        // Clear Scene 3 rooftop access label at the tower base
        const tagY = b.y - 168;
        const tagTxt = this.trackTown(
          this.add
            .text(b.x, tagY, '★ RELAY TOWER ROOFTOP [E]', {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '9px',
              fontStyle: 'bold',
              color: '#fda4af',
            })
            .setOrigin(0.5, 0.5)
            .setDepth(b.y + 30)
        );
        const tagBg = this.trackTown(this.add.graphics().setDepth(b.y + 29));
        const bw = tagTxt.width + 12;
        const bh = 18;
        tagBg.fillStyle(0x090d1c, 0.92);
        tagBg.fillRoundedRect(b.x - bw / 2, tagY - bh / 2, bw, bh, 4);
        tagBg.lineStyle(1.5, 0xf43f5e, 0.92);
        tagBg.strokeRoundedRect(b.x - bw / 2, tagY - bh / 2, bw, bh, 4);
      } else if (b.id === 'subway') {
        sprite.setInteractive({ useHandCursor: true });
        sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          if (
            !this.started ||
            this.currentMap !== 'oakridge' ||
            this.cutsceneActive ||
            this.activeDialogueLines ||
            this.hud.isPartyModalOpen() ||
            this.hud.isShopModalOpen() ||
            this.hud.isKioskModalOpen() ||
            this.hud.isCreditsOpen() ||
            this.hud.isLevelUpModalOpen()
          ) {
            return;
          }
          pointer.event?.stopPropagation?.();
          const dist = Phaser.Math.Distance.Between(
            this.player.x,
            this.player.y,
            1870,
            1555
          );
          if (dist <= 165) {
            this.enterSubway(false);
          } else {
            this.walkTarget = new Phaser.Math.Vector2(1870, 1568);
            this.walkMarker
              .setPosition(this.walkTarget.x, this.walkTarget.y)
              .setVisible(true)
              .setScale(1.2)
              .setAlpha(0.95);
          }
        });
      }

      const rect = this.add.rectangle(
        b.x + b.collider.offsetX,
        b.y + b.collider.offsetY,
        b.collider.width,
        b.collider.height
      );
      rect.setVisible(false);
      this.solids.add(rect);
    }

    // Trees, bushes, and parked cars
    for (const p of PROPS) {
      const sprite = this.trackTown(
        this.add.image(p.x, p.y, p.sheetKey, p.frame)
      );
      sprite.setOrigin(0.5, 1);
      sprite.setScale(p.scale);
      if (p.flipX) sprite.setFlipX(true);
      sprite.setDepth(p.y);

      if (p.collider) {
        const rect = this.add.rectangle(
          p.x + p.collider.offsetX,
          p.y + p.collider.offsetY,
          p.collider.width,
          p.collider.height
        );
        rect.setVisible(false);
        this.solids.add(rect);
      }
    }
  }

  private placeExtraSolids(): void {
    for (const s of EXTRA_SOLIDS) {
      const rect = this.add.rectangle(
        s.x + s.w / 2,
        s.y + s.h / 2,
        s.w,
        s.h
      );
      rect.setVisible(false);
      this.solids.add(rect);

      // Draw visible fences, dumpsters & benches for clarity
      if (s.id.startsWith('fence_')) {
        const g = this.trackTown(this.add.graphics());
        g.fillStyle(0x64748b, 1);
        g.fillRect(s.x, s.y - 10, s.w, s.h + 10);
        g.lineStyle(2, 0xcbd5e1, 0.9);
        g.strokeRect(s.x, s.y - 10, s.w, s.h + 10);
        g.setDepth(s.y + s.h);
      } else if (s.id.startsWith('dumpster_')) {
        const g = this.trackTown(this.add.graphics());
        g.fillStyle(0x14532d, 1);
        g.fillRect(s.x, s.y - 8, s.w, s.h + 8);
        g.fillStyle(0x166534, 1);
        g.fillRect(s.x + 3, s.y - 5, s.w - 6, 12);
        g.fillStyle(0x0f172a, 1);
        g.fillRect(s.x + 4, s.y - 11, s.w - 8, 5);
        g.fillStyle(0xfacc15, 0.9);
        g.fillRect(s.x + s.w - 16, s.y + 10, 10, 6);
        g.lineStyle(2, 0x0f172a, 0.85);
        g.strokeRect(s.x, s.y - 8, s.w, s.h + 8);
        g.setDepth(s.y + s.h);
      } else if (s.id.startsWith('bench_')) {
        const g = this.trackTown(this.add.graphics());
        g.fillStyle(0x92400e, 1);
        g.fillRect(s.x, s.y, s.w, s.h);
        g.fillStyle(0xd97706, 1);
        g.fillRect(s.x + 2, s.y + 2, s.w - 4, 8);
        g.fillStyle(0x334155, 1);
        g.fillRect(s.x + 4, s.y + s.h - 4, 6, 4);
        g.fillRect(s.x + s.w - 10, s.y + s.h - 4, 6, 4);
        g.setDepth(s.y + s.h);
      }
    }
  }

  private placeWorldNpcs(): void {
    this.npcs = [];
    for (const def of WORLD_NPCS) {
      const shadow = this.trackTown(
        this.add
          .ellipse(def.x, def.y + 2, 30, 12, 0x0f172a, 0.34)
          .setDepth(def.y - 2)
      );

      const sprite = this.trackTown(
        this.add
          .sprite(def.x, def.y, def.spriteKey)
          .setOrigin(0.5, 0.96)
          .setScale(def.scale)
          .setDepth(def.y)
          .setInteractive({ useHandCursor: true })
      );

      sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (
          !this.started ||
          this.currentMap !== 'oakridge' ||
          this.cutsceneActive ||
          this.activeDialogueLines ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isLevelUpModalOpen()
        ) {
          return;
        }
        pointer.event?.stopPropagation?.();
        const dist = Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          def.x,
          def.y
        );
        if (dist <= 185) {
          this.talkToNpc(def);
        } else {
          // Walk over to the NPC
          this.walkTarget = new Phaser.Math.Vector2(def.x, def.y + 34);
          this.walkMarker
            .setPosition(this.walkTarget.x, this.walkTarget.y)
            .setVisible(true)
            .setScale(1.2)
            .setAlpha(0.95);
        }
      });

      // Small solid feet footprint so player doesn't overlap the NPC
      const feetCollider = this.add.rectangle(def.x, def.y - 10, 26, 18);
      feetCollider.setVisible(false);
      this.solids.add(feetCollider);

      // Subtle buffering static scanline rects around frozen adults (not side-quest kids)
      const glitchRects: Phaser.GameObjects.Rectangle[] = [];
      if (!def.isSideQuestNpc) {
        for (let i = 0; i < 3; i++) {
          const rect = this.trackTown(
            this.add
              .rectangle(
                def.x,
                def.y - 22 - i * 16,
                26 + i * 6,
                3,
                i % 2 === 0 ? 0x22d3ee : 0xf43f5e,
                0.55
              )
              .setDepth(def.y + 2)
          );
          glitchRects.push(rect);
        }
      }

      // Floating pixel speech/buffering bubble above head
      const bubbleY = def.y - 76;
      const bubbleBg = this.trackTown(
        this.add.graphics().setDepth(def.y + 10)
      );
      const bubbleText = this.trackTown(
        this.add
          .text(def.x, bubbleY, def.floatingTag, {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '9px',
            color: def.isSideQuestNpc ? '#fde047' : '#e0f2fe',
            align: 'center',
          })
          .setOrigin(0.5, 0.5)
          .setDepth(def.y + 11)
      );

      const bw = Math.max(66, bubbleText.width + 14);
      const bh = 18;
      const bubbleBorder = def.isSideQuestNpc ? 0xfacc15 : 0x22d3ee;
      bubbleBg.fillStyle(0x0f172a, 0.92);
      bubbleBg.fillRoundedRect(def.x - bw / 2, bubbleY - bh / 2, bw, bh, 5);
      bubbleBg.lineStyle(1.5, bubbleBorder, 0.92);
      bubbleBg.strokeRoundedRect(def.x - bw / 2, bubbleY - bh / 2, bw, bh, 5);
      // Tiny speech tail
      bubbleBg.fillStyle(0x0f172a, 0.92);
      bubbleBg.fillTriangle(
        def.x - 4,
        bubbleY + bh / 2,
        def.x + 4,
        bubbleY + bh / 2,
        def.x,
        bubbleY + bh / 2 + 5
      );

      // Blinking red price-gun laser & scanning beam for Leo's Dad
      let laserDot: Phaser.GameObjects.Arc | undefined;
      let laserBeam: Phaser.GameObjects.Triangle | undefined;
      if (def.hasPriceGun) {
        const gunX = def.x - 20;
        const gunY = def.y - 27;
        laserBeam = this.trackTown(
          this.add
            .triangle(gunX, gunY, 0, 0, -26, -7, -26, 9, 0xf43f5e, 0.28)
            .setOrigin(0, 0.5)
            .setDepth(def.y + 3)
        );
        laserDot = this.trackTown(
          this.add
            .circle(gunX, gunY, 3.5, 0xff2a55, 0.95)
            .setDepth(def.y + 4)
        );
      }

      this.npcs.push({
        def,
        sprite,
        shadow,
        glitchRects,
        bubbleBg,
        bubbleText,
        laserDot,
        laserBeam,
        baseX: def.x,
        baseY: def.y,
      });
    }
  }

  private placeParkSideQuestRelays(): void {
    this.parkRelays = [];
    for (const def of PARK_LOST_RELAYS) {
      const ring = this.trackTown(
        this.add
          .circle(def.x, def.y + 2, 16, 0x38bdf8, 0.2)
          .setStrokeStyle(2, 0x38bdf8, 0.92)
          .setDepth(def.y - 3)
      );
      const core = this.trackTown(
        this.add
          .rectangle(def.x, def.y - 2, 12, 14, 0x22d3ee, 1)
          .setStrokeStyle(2, 0xfef08a, 0.95)
          .setDepth(def.y)
      );
      const tag = this.trackTown(
        this.add
          .text(def.x, def.y - 22, '★ SIGNAL RELAY', {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '8px',
            fontStyle: 'bold',
            color: '#a5f3fc',
            stroke: '#0f172a',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(def.y + 10)
      );
      this.parkRelays.push({
        def,
        collected: false,
        ring,
        core,
        tag,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Sparkling duck-pond fountain effect (visible once Benny's quest is completed!)
    const pondCx = PARK_POND.x + PARK_POND.w / 2;
    const pondCy = PARK_POND.y + PARK_POND.h / 2;
    this.parkFountainRing = this.trackTown(
      this.add
        .circle(pondCx, pondCy, 24, 0xbae6fd, 0.2)
        .setStrokeStyle(2.5, 0xe0f2fe, 0.9)
        .setDepth(-8)
        .setVisible(false)
    );
    this.parkFountainJet = this.trackTown(
      this.add
        .ellipse(pondCx, pondCy - 10, 14, 24, 0xe0f2fe, 0.85)
        .setDepth(-7)
        .setVisible(false)
    );

    this.syncParkRelaysVisibility();
  }

  private syncParkRelaysVisibility(): void {
    const showRelays =
      this.currentMap === 'oakridge' && this.parkQuestStage === 'collecting';
    for (const r of this.parkRelays) {
      const vis = showRelays && !r.collected;
      r.ring.setVisible(vis);
      r.core.setVisible(vis);
      r.tag.setVisible(vis);
    }
    const showFountain =
      this.currentMap === 'oakridge' && this.parkQuestStage === 'completed';
    this.parkFountainRing?.setVisible(showFountain);
    this.parkFountainJet?.setVisible(showFountain);
  }

  private placePayphoneKiosks(): void {
    this.kiosks = [];
    for (const def of PAYPHONE_KIOSKS) {
      // Ground ring beacon
      const ring = this.trackTown(
        this.add
          .circle(def.x, def.y + 4, 24, 0x22d3ee, 0.14)
          .setStrokeStyle(2, 0x34d399, 0.75)
          .setDepth(-4)
      );

      // Crisp retro-modern payphone & USB charging booth drawn in Phaser Graphics
      const g = this.trackTown(this.add.graphics().setDepth(def.y));
      // Shadow
      g.fillStyle(0x0f172a, 0.34);
      g.fillEllipse(def.x, def.y + 4, 38, 14);
      // Base pedestal
      g.fillStyle(0x1e293b, 1);
      g.fillRoundedRect(def.x - 16, def.y - 46, 32, 48, 5);
      // Teal/cyan metallic hood
      g.fillStyle(0x0284c7, 1);
      g.fillRoundedRect(def.x - 18, def.y - 54, 36, 14, 4);
      g.lineStyle(2, 0x38bdf8, 0.95);
      g.strokeRoundedRect(def.x - 16, def.y - 46, 32, 48, 5);
      // Payphone screen & handset slot
      g.fillStyle(0x0f172a, 1);
      g.fillRect(def.x - 11, def.y - 38, 22, 16);
      g.fillStyle(0x34d399, 0.9);
      g.fillRect(def.x - 8, def.y - 35, 10, 8);
      // Handset silhouette
      g.fillStyle(0xfacc15, 1);
      g.fillRect(def.x + 4, def.y - 36, 5, 12);
      // USB charging shelf
      g.fillStyle(0x334155, 1);
      g.fillRect(def.x - 12, def.y - 18, 24, 5);
      g.fillStyle(0x22d3ee, 1);
      g.fillRect(def.x - 8, def.y - 17, 6, 3);
      g.fillRect(def.x + 2, def.y - 17, 6, 3);

      // Pulsing emerald charge LED on top
      const led = this.trackTown(
        this.add
          .circle(def.x, def.y - 50, 3.5, 0x34d399, 1)
          .setDepth(def.y + 2)
      );

      // Floating "⚡ SAVE / CHARGE" tag
      const tagY = def.y - 68;
      const tagText = this.trackTown(
        this.add
          .text(def.x, tagY, '⚡ SAVE / CHARGE', {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '8.5px',
            fontStyle: 'bold',
            color: '#a7f3d0',
          })
          .setOrigin(0.5, 0.5)
          .setDepth(def.y + 12)
      );
      const tagBg = this.trackTown(this.add.graphics().setDepth(def.y + 11));
      const bw = tagText.width + 12;
      const bh = 16;
      tagBg.fillStyle(0x090d1c, 0.92);
      tagBg.fillRoundedRect(def.x - bw / 2, tagY - bh / 2, bw, bh, 4);
      tagBg.lineStyle(1.5, 0x34d399, 0.9);
      tagBg.strokeRoundedRect(def.x - bw / 2, tagY - bh / 2, bw, bh, 4);

      // Clickable hit zone so players can also tap/click the kiosk directly
      const hitZone = this.trackTown(
        this.add
          .rectangle(def.x, def.y - 26, 44, 62, 0x000000, 0)
          .setDepth(def.y + 15)
          .setInteractive({ useHandCursor: true })
      );
      hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (
          !this.started ||
          this.currentMap !== 'oakridge' ||
          this.cutsceneActive ||
          this.activeDialogueLines ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen()
        ) {
          return;
        }
        pointer.event?.stopPropagation?.();
        const dist = Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          def.x,
          def.y
        );
        if (dist <= 165) {
          this.openKiosk(def);
        } else {
          this.walkTarget = new Phaser.Math.Vector2(def.x, def.y + 34);
          this.walkMarker
            .setPosition(this.walkTarget.x, this.walkTarget.y)
            .setVisible(true)
            .setScale(1.2)
            .setAlpha(0.95);
        }
      });

      // Small solid footprint
      const collider = this.add.rectangle(def.x, def.y - 10, 30, 20);
      collider.setVisible(false);
      this.solids.add(collider);

      this.kiosks.push({ def, led, ring });
    }
  }

  private createAmbientDetails(): void {
    // Streetlights, red fire hydrants, and bus stop signage along sidewalks
    const lampPositions = [
      { x: 560, y: 515 },
      { x: 760, y: 515 },
      { x: 1475, y: 515 },
      { x: 1680, y: 515 },
      { x: 560, y: 1155 },
      { x: 760, y: 1155 },
      { x: 1475, y: 1155 },
      { x: 1680, y: 1155 },
    ];
    for (const lp of lampPositions) {
      const g = this.trackTown(this.add.graphics());
      g.fillStyle(0x1e293b, 0.35);
      g.fillEllipse(lp.x, lp.y + 2, 16, 8);
      g.fillStyle(0x334155, 1);
      g.fillRect(lp.x - 3, lp.y - 44, 6, 44);
      g.fillStyle(0xfef08a, 0.95);
      g.fillCircle(lp.x, lp.y - 46, 6);
      g.fillStyle(0xfef08a, 0.16);
      g.fillCircle(lp.x, lp.y - 46, 18);
      g.setDepth(lp.y);
    }

    // Red fire hydrants (like town_01.jpg)
    const hydrants = [
      { x: 175, y: 525 },
      { x: 1620, y: 1162 },
    ];
    for (const h of hydrants) {
      const g = this.trackTown(this.add.graphics());
      g.fillStyle(0xdc2626, 1);
      g.fillRect(h.x - 5, h.y - 16, 10, 16);
      g.fillStyle(0xef4444, 1);
      g.fillRect(h.x - 7, h.y - 12, 14, 4);
      g.fillStyle(0xf8fafc, 1);
      g.fillRect(h.x - 3, h.y - 19, 6, 3);
      g.setDepth(h.y);
    }

    // Animated water ripples on Central Park pond
    for (let i = 0; i < 5; i++) {
      const rx = PARK_POND.x + 32 + i * 38;
      const ry = PARK_POND.y + 30 + (i % 2) * 44;
      const ripple = this.trackTown(
        this.add.rectangle(rx, ry, 22, 4, 0xbae6fd, 0.6).setDepth(-10)
      );
      this.waterRipples.push(ripple);
    }

    // Subtle floating landmark beacons (golden/orange for shops, magenta for dungeon entrance, red for glitch, cyan for landmarks)
    for (const lm of LANDMARKS) {
      const color = lm.enterMap
        ? 0xe879f9
        : lm.isGlitch
        ? 0xf43f5e
        : lm.shopId === 'bike_shop'
        ? 0xfb923c
        : lm.shopId === 'corner_store'
        ? 0xfacc15
        : 0x38bdf8;
      const isHighlighted = Boolean(lm.shopId || lm.enterMap);
      const ring = this.trackTown(
        this.add
          .circle(lm.x, lm.y, isHighlighted ? 20 : 16, color, isHighlighted ? 0.18 : 0.12)
          .setStrokeStyle(2.5, color, isHighlighted ? 0.85 : 0.5)
          .setDepth(-5)
      );
      this.tweens.add({
        targets: ring,
        scaleX: 1.35,
        scaleY: 1.35,
        alpha: 0.25,
        duration: 1300,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      if (lm.shopId || lm.enterMap === 'arcade' || lm.enterMap === 'subway') {
        const tagLabel =
          lm.enterMap === 'subway'
            ? '★ SUBWAY UNDERPASS • ENTER'
            : lm.enterMap === 'arcade'
            ? '★ FROZEN ARCADE • ENTER'
            : lm.shopId === 'corner_store'
            ? '★ CORNER STORE • SNACKS'
            : '★ BIKE SHOP • GEAR UP';
        const tagColor =
          lm.enterMap === 'subway'
            ? '#7dd3fc'
            : lm.enterMap === 'arcade'
            ? '#f5d0fe'
            : lm.shopId === 'corner_store'
            ? '#fde047'
            : '#fdba74';
        const tagY = lm.y - 34;
        const txt = this.trackTown(
          this.add
            .text(lm.x, tagY, tagLabel, {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '9px',
              fontStyle: 'bold',
              color: tagColor,
              align: 'center',
            })
            .setOrigin(0.5, 0.5)
            .setDepth(lm.y + 40)
        );
        const bg = this.trackTown(this.add.graphics().setDepth(lm.y + 39));
        const bw = txt.width + 14;
        const bh = 18;
        bg.fillStyle(0x0f172a, 0.9);
        bg.fillRoundedRect(lm.x - bw / 2, tagY - bh / 2, bw, bh, 5);
        bg.lineStyle(1.5, color, 0.92);
        bg.strokeRoundedRect(lm.x - bw / 2, tagY - bh / 2, bw, bh, 5);
      }
    }
  }

  private createGlitchZoneEffects(): void {
    // Flickering cyan/magenta rings and pixel-static sparks around Wi-Fi Tower & Subway Underpass
    for (const gz of GLITCH_ZONES) {
      const ring = this.trackTown(
        this.add
          .circle(gz.x, gz.y, gz.radius * 0.55, 0x06b6d4, 0.06)
          .setStrokeStyle(2, 0x22d3ee, 0.45)
          .setDepth(-4)
      );
      this.glitchRings.push(ring);

      const count = gz.intensity > 0.8 ? 14 : 9;
      for (let i = 0; i < count; i++) {
        const w = Phaser.Math.Between(10, 32);
        const h = Phaser.Math.Between(3, 7);
        const color = i % 2 === 0 ? 0x22d3ee : 0xf43f5e;
        const rect = this.trackTown(
          this.add.rectangle(gz.x, gz.y, w, h, color, 0.7).setDepth(gz.y + 120)
        );
        this.glitchSparks.push({
          rect,
          baseX: gz.x,
          baseY: gz.y,
          radius: gz.radius,
          timer: Math.random() * 0.6,
          period: 0.18 + Math.random() * 0.45,
        });
      }
    }

    // Pulsing signal beacon right at the peak of the Wi-Fi Relay Tower
    this.towerBeacon = this.trackTown(
      this.add.circle(1120, 1218, 12, 0x22d3ee, 0.85).setDepth(2000)
    );
  }

  private setupInputs(): void {
    const kb = this.input.keyboard;
    if (kb) {
      this.cursors = kb.createCursorKeys();
      this.keyW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
      this.keyA = kb.addKey(Phaser.Input.Keyboard.KeyCodes.A);
      this.keyS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
      this.keyD = kb.addKey(Phaser.Input.Keyboard.KeyCodes.D);
      this.keyE = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
      this.keyJ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.J);
      this.keyQ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
      this.keyR = kb.addKey(Phaser.Input.Keyboard.KeyCodes.R);
      this.keyF = kb.addKey(Phaser.Input.Keyboard.KeyCodes.F);
      this.keyG = kb.addKey(Phaser.Input.Keyboard.KeyCodes.G);
      this.keySpace = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
      this.keyTab = kb.addKey(Phaser.Input.Keyboard.KeyCodes.TAB);
      this.keyM = kb.addKey(Phaser.Input.Keyboard.KeyCodes.M);
      this.keyEsc = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

      this.numberKeys = [
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE),
      ];

      // Prevent browser focus cycling on Tab
      kb.addCapture([Phaser.Input.Keyboard.KeyCodes.TAB]);

      this.keyTab.on('down', () => {
        if (
          !this.started ||
          this.cutsceneActive ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen()
        ) {
          return;
        }
        this.togglePartyModal();
      });
      this.keyM.on('down', () => {
        if (
          !this.started ||
          this.cutsceneActive ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen()
        ) {
          return;
        }
        this.togglePartyModal();
      });
      this.keyJ.on('down', () => {
        if (
          !this.started ||
          this.cutsceneActive ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen()
        ) {
          return;
        }
        this.toggleQuestLog();
      });
      this.keyEsc.on('down', () => {
        if (this.hud.isCreditsOpen()) {
          this.closeCredits();
        } else if (this.hud.isKioskModalOpen()) {
          this.closeKiosk();
        } else if (this.hud.isShopModalOpen()) {
          this.closeShop();
        } else if (this.hud.isLevelUpModalOpen()) {
          this.dismissLevelUp();
        } else if (this.hud.isPartyModalOpen()) {
          this.togglePartyModal(false);
        } else if (this.cutsceneActive) {
          this.skipCutscene();
        } else if (this.activeDialogueLines) {
          this.closeDialogue();
        }
      });

      const keyEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
      keyEnter.on('down', () => {
        if (!this.started) {
          this.startGame();
          return;
        }
        if (
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen()
        ) {
          return;
        }
        if (this.hud.isLevelUpModalOpen()) {
          this.dismissLevelUp();
        } else if (this.activeDialogueLines) {
          this.advanceDialogue();
        }
      });

      this.keyQ.on('down', () => {
        if (
          !this.started ||
          this.cutsceneActive ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen() ||
          this.activeDialogueLines
        ) {
          return;
        }
        this.triggerSkill(0);
      });
      this.keyR.on('down', () => {
        if (
          !this.started ||
          this.cutsceneActive ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen() ||
          this.activeDialogueLines
        ) {
          return;
        }
        this.triggerSkill(1);
      });
      this.keyF.on('down', () => {
        if (
          !this.started ||
          this.cutsceneActive ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen() ||
          this.activeDialogueLines
        ) {
          return;
        }
        this.triggerHealItem();
      });
      this.keyG.on('down', () => {
        if (
          !this.started ||
          this.cutsceneActive ||
          this.hud.isPartyModalOpen() ||
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen() ||
          this.hud.isLevelUpModalOpen() ||
          this.activeDialogueLines
        ) {
          return;
        }
        this.triggerBatteryPack();
      });

      const interactHandler = () => {
        if (!this.started) {
          this.startGame();
          return;
        }
        if (
          this.hud.isShopModalOpen() ||
          this.hud.isKioskModalOpen() ||
          this.hud.isCreditsOpen()
        ) {
          return;
        }
        if (this.hud.isLevelUpModalOpen()) {
          this.dismissLevelUp();
          return;
        }
        if (this.hud.isPartyModalOpen()) return;
        if (this.activeDialogueLines) {
          this.advanceDialogue();
        } else {
          this.triggerInteract();
        }
      };
      this.keyE.on('down', interactHandler);
      this.keySpace.on('down', interactHandler);

      this.numberKeys.forEach((key, idx) => {
        key.on('down', () => {
          if (
            !this.started ||
            this.cutsceneActive ||
            this.activeDialogueLines ||
            this.hud.isShopModalOpen() ||
            this.hud.isKioskModalOpen() ||
            this.hud.isCreditsOpen() ||
            this.hud.isLevelUpModalOpen()
          ) {
            return;
          }
          const kid = PARTY_KIDS[idx];
          if (kid) this.switchKid(kid.id);
        });
      });
    }

    // Direct pointer tap/click-to-walk on the world canvas
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (
        !this.started ||
        this.cutsceneActive ||
        this.hud.isPartyModalOpen() ||
        this.hud.isShopModalOpen() ||
        this.hud.isKioskModalOpen() ||
        this.hud.isCreditsOpen() ||
        this.hud.isLevelUpModalOpen() ||
        this.activeDialogueLines
      ) {
        return;
      }
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const mapW =
        this.currentMap === 'arcade'
          ? ARCADE_WIDTH
          : this.currentMap === 'subway'
          ? SUBWAY_WIDTH
          : this.currentMap === 'rooftop'
          ? ROOFTOP_WIDTH
          : WORLD_WIDTH;
      const mapH =
        this.currentMap === 'arcade'
          ? ARCADE_HEIGHT
          : this.currentMap === 'subway'
          ? SUBWAY_HEIGHT
          : this.currentMap === 'rooftop'
          ? ROOFTOP_HEIGHT
          : WORLD_HEIGHT;
      const pad =
        this.currentMap === 'rooftop'
          ? 124
          : this.currentMap === 'subway'
          ? 116
          : this.currentMap === 'arcade'
          ? 70
          : 48;
      this.walkTarget = new Phaser.Math.Vector2(
        Phaser.Math.Clamp(worldPt.x, pad, mapW - pad),
        Phaser.Math.Clamp(worldPt.y, pad, mapH - pad)
      );
      this.walkMarker
        .setPosition(this.walkTarget.x, this.walkTarget.y)
        .setVisible(true)
        .setScale(1.2)
        .setAlpha(0.95);
    });
  }

  private updateCameraLayout(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const minDim = Math.min(w, h);
    // Keep pixel-art world crisp and well-framed across desktop, editor pane, and phones
    let zoom = this.currentMap === 'rooftop' ? 0.94 : 1.15;
    if (minDim < 460) {
      zoom = this.currentMap === 'rooftop' ? 0.72 : 0.85;
    } else if (w < 900) {
      zoom = this.currentMap === 'rooftop' ? 0.84 : 1.0;
    }
    this.cameras.main.setZoom(zoom);
  }

  startGame(): void {
    if (this.started) return;
    this.started = true;
    this.audio.unlockAndStartBgm();
    this.audio.playClick();
    this.hud.hideTitle();
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.hud.updateQuests(this.quests, false);
    this.registerAutoSaveHook();
    this.syncAutoMusicTrack();
    this.startOpeningCutscene();
  }

  async continueSavedGame(): Promise<void> {
    const saved = await loadSaveData();
    if (!saved) {
      this.startGame();
      return;
    }
    this.started = true;
    this.audio.unlockAndStartBgm();
    this.audio.playKioskLoad();
    this.hud.hideTitle();
    this.registerAutoSaveHook();
    this.applyLoadedSaveData(saved);
    this.hud.showToast(`Loaded save from ${saved.kioskName}!`, 'loot');
  }

  private registerAutoSaveHook(): void {
    if (this.unsubscribeAutoSave) return;
    this.unsubscribeAutoSave = registerAutoSave(
      () => {
        if (!this.started) return undefined;
        return this.buildSaveData('Auto-Save Checkpoint');
      },
      { intervalMs: 15000, key: SAVE_STORAGE_KEY }
    );
  }

  private startOpeningCutscene(): void {
    this.cutsceneActive = true;
    this.cutsceneKind = 'scene1';
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    setTouchControls(null);

    // Stage the 5 kids outside Leo's Corner Store facing Leo's Dad (x: 410, y: 482)
    this.player.setVelocity(0, 0);
    this.player.setPosition(436, 512);
    this.playerShadow.setPosition(436, 514);
    this.player.setDepth(512);
    this.playerShadow.setDepth(510);
    this.facing = 'up';
    this.player.anims.play('leo_idle_up', true);

    const stagePositions: Record<KidId, { x: number; y: number; facing: Facing }> = {
      leo: { x: 436, y: 512, facing: 'up' },
      maya: { x: 670, y: 560, facing: 'left' }, // Rushes in from the sidewalk on her line!
      toby: { x: 486, y: 516, facing: 'left' },
      chloe: { x: 522, y: 520, facing: 'left' },
      sam: { x: 556, y: 512, facing: 'left' },
    };

    for (const f of this.followers) {
      const pos = stagePositions[f.kidId];
      f.sprite.setPosition(pos.x, pos.y);
      f.shadow.setPosition(pos.x, pos.y + 2);
      f.sprite.setDepth(pos.y);
      f.shadow.setDepth(pos.y - 2);
      f.facing = pos.facing;
      f.moving = false;
      f.sprite.anims.play(`${f.kidId}_idle_${pos.facing}`, true);
    }

    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(470, 495);

    this.hud.setCutsceneMode(true, SCENE_1_CUTSCENE_TITLE);
    this.openDialogue(SCENE_1_CUTSCENE, true);
  }

  private handleCutsceneCue(cue?: CutsceneCue): void {
    if (!cue) return;
    if (cue === 'dad_beep') {
      this.audio.playPriceGunBeep();
      const dad = this.npcs.find((n) => n.def.id === 'npc_leos_dad');
      if (dad?.laserDot) {
        const tw = this.tweens.add({
          targets: dad.laserDot,
          scaleX: 2.2,
          scaleY: 2.2,
          duration: 140,
          yoyo: true,
          repeat: 2,
        });
        this.cutsceneTweens.push(tw);
      }
    } else if (cue === 'maya_rush_in') {
      const maya = this.followers.find((f) => f.kidId === 'maya');
      if (maya) {
        maya.facing = 'left';
        maya.moving = true;
        maya.sprite.anims.play('maya_walk_left', true);
        const tw = this.tweens.add({
          targets: maya.sprite,
          x: 470,
          y: 498,
          duration: 720,
          ease: 'Cubic.easeOut',
          onUpdate: () => {
            maya.shadow.setPosition(maya.sprite.x, maya.sprite.y + 2);
            maya.shadow.setDepth(maya.sprite.y - 2);
            maya.sprite.setDepth(maya.sprite.y);
          },
          onComplete: () => {
            maya.moving = false;
            maya.facing = 'left';
            maya.sprite.anims.play('maya_idle_left', true);
            this.facing = 'right';
            this.player.anims.play('leo_idle_right', true);
          },
        });
        this.cutsceneTweens.push(tw);
      }
    } else if (cue === 'glitch_pulse') {
      this.audio.playGlitch();
    } else if (cue === 'boss_roar') {
      this.audio.playBossPhase2();
      this.cameras.main.shake(260, 0.008);
    } else if (cue === 'tower_power_on') {
      this.audio.playTowerRestore();
      this.cameras.main.flash(260, 52, 211, 153, false);
      this.rooftopLayer.powerOnTower();
    } else if (cue === 'epilogue_tower_pulse') {
      this.audio.playTowerRestore();
      this.cameras.main.stopFollow();
      this.cameras.main.pan(1120, 1400, 480, 'Cubic.easeOut');
      this.cameras.main.flash(260, 52, 211, 153, false);
      // Expanding emerald Wi-Fi signal rings radiating across Oakridge
      for (let i = 0; i < 3; i++) {
        const wave = this.add
          .circle(1120, 1260, 26, 0x34d399, 0.08)
          .setStrokeStyle(4, 0x34d399, 0.92)
          .setDepth(3800);
        const tw = this.tweens.add({
          targets: wave,
          scaleX: 16 + i * 5,
          scaleY: 16 + i * 5,
          alpha: 0,
          delay: i * 190,
          duration: 1100,
          ease: 'Cubic.easeOut',
          onComplete: () => wave.destroy(),
        });
        this.cutsceneTweens.push(tw);
      }
    } else if (cue === 'epilogue_dad_unfreeze') {
      this.cameras.main.pan(446, 482, 520, 'Cubic.easeInOut');
      this.unfreezeSingleNpc('npc_leos_dad');
      this.audio.playHeal();
    } else if (cue === 'epilogue_aunt_unfreeze') {
      this.cameras.main.pan(428, 970, 520, 'Cubic.easeInOut');
      this.unfreezeSingleNpc('npc_aunt_teacher');
      this.audio.playHeal();
    } else if (cue === 'epilogue_bakery_party') {
      this.cameras.main.pan(1120, 488, 560, 'Cubic.easeInOut');
      this.audio.playLevelUp();
      // Warm golden pastry celebration burst outside Chloe's Bakery
      for (let i = 0; i < 2; i++) {
        const ring = this.add
          .circle(1120, 492, 18, 0xfde047, 0.14)
          .setStrokeStyle(3, i === 0 ? 0xfde047 : 0xf472b6, 0.92)
          .setDepth(3750);
        const tw = this.tweens.add({
          targets: ring,
          scaleX: 7 + i * 3,
          scaleY: 7 + i * 3,
          alpha: 0,
          delay: i * 140,
          duration: 780,
          ease: 'Cubic.easeOut',
          onComplete: () => ring.destroy(),
        });
        this.cutsceneTweens.push(tw);
      }
    } else if (cue === 'kids_gather') {
      const chloe = this.followers.find((f) => f.kidId === 'chloe');
      const sam = this.followers.find((f) => f.kidId === 'sam');
      [
        { f: chloe, tx: 504, ty: 514 },
        { f: sam, tx: 534, ty: 508 },
      ].forEach(({ f, tx, ty }) => {
        if (!f) return;
        f.moving = true;
        f.sprite.anims.play(`${f.kidId}_walk_left`, true);
        const tw = this.tweens.add({
          targets: f.sprite,
          x: tx,
          y: ty,
          duration: 420,
          ease: 'Sine.easeOut',
          onUpdate: () => {
            f.shadow.setPosition(f.sprite.x, f.sprite.y + 2);
            f.shadow.setDepth(f.sprite.y - 2);
            f.sprite.setDepth(f.sprite.y);
          },
          onComplete: () => {
            f.moving = false;
            f.sprite.anims.play(`${f.kidId}_idle_left`, true);
          },
        });
        this.cutsceneTweens.push(tw);
      });
    }
  }

  private unfreezeSingleNpc(npcId: string): void {
    const npc = this.npcs.find((n) => n.def.id === npcId);
    if (!npc) return;
    for (const r of npc.glitchRects) {
      r.setAlpha(0);
    }
    if (npc.laserDot) npc.laserDot.setAlpha(0);
    if (npc.laserBeam) npc.laserBeam.setAlpha(0);
    npc.sprite.setPosition(npc.baseX, npc.baseY);
    if (npc.def.unfrozenTag) {
      npc.bubbleText.setText(npc.def.unfrozenTag).setColor('#6ee7b7');
      const bw = Math.max(76, npc.bubbleText.width + 14);
      const bh = 18;
      const bubbleY = npc.baseY - 76;
      npc.bubbleBg.clear();
      npc.bubbleBg.fillStyle(0x064e3b, 0.94);
      npc.bubbleBg.fillRoundedRect(npc.baseX - bw / 2, bubbleY - bh / 2, bw, bh, 5);
      npc.bubbleBg.lineStyle(1.5, 0x34d399, 0.95);
      npc.bubbleBg.strokeRoundedRect(npc.baseX - bw / 2, bubbleY - bh / 2, bw, bh, 5);
    }
    const burst = this.add
      .circle(npc.baseX, npc.baseY - 26, 12, 0x34d399, 0.25)
      .setStrokeStyle(3, 0x34d399, 0.95)
      .setDepth(3700);
    this.tweens.add({
      targets: burst,
      scaleX: 4.5,
      scaleY: 4.5,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => burst.destroy(),
    });
  }

  private unfreezeOakridgeAdults(): void {
    if (this.adultsUnfrozen) return;
    this.adultsUnfrozen = true;
    for (const npc of this.npcs) {
      this.unfreezeSingleNpc(npc.def.id);
    }
    // Calm Oakridge glitch sparks now that the Wi-Fi tower is restored
    for (const sp of this.glitchSparks) {
      sp.rect.setAlpha(0);
    }
  }

  skipCutscene(): void {
    if (!this.cutsceneActive) return;
    this.audio.playClick();
    this.finishOpeningCutscene();
  }

  private finishOpeningCutscene(): void {
    const finishedKind = this.cutsceneKind ?? 'scene1';
    for (const tw of this.cutsceneTweens) {
      if (tw && tw.isPlaying()) tw.stop();
    }
    this.cutsceneTweens = [];

    this.cutsceneActive = false;
    this.cutsceneKind = null;
    this.activeDialogueLines = null;
    this.dialogueIndex = 0;

    this.hud.hideDialogue();
    this.hud.setCutsceneMode(false);

    if (finishedKind === 'scene1') {
      // Arrange the 5-kid caterpillar party cleanly on the Corner Store sidewalk
      this.repositionPartyTrail(PLAYER_SPAWN.x, PLAYER_SPAWN.y, 'down', -1, 0);
    } else if (finishedKind === 'scene3_intro') {
      this.rooftopLayer.startFight();
      this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
    } else if (finishedKind === 'scene3_victory') {
      this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
      // Seamlessly transition into the Oakridge Epilogue Scene!
      this.startEpilogueSequence();
      return;
    } else if (finishedKind === 'epilogue') {
      this.epilogueCompleted = true;
      this.unfreezeOakridgeAdults();
      this.repositionPartyTrail(1120, 505, 'down', -0.9, 0);
      this.cameras.main.centerOn(1120, 495);
      void writeSaveData(this.buildSaveData("Chloe's Bakery Celebration")).then((ok) => {
        if (ok) {
          this.cachedSaveSummary = extractSaveSummary(
            this.buildSaveData("Chloe's Bakery Celebration")
          );
          this.hud.setTitleHasSave(this.cachedSaveSummary);
        }
      });
      this.openCreditsRoll();
      return;
    }

    if (this.currentMap === 'rooftop') {
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12, 0, 95);
    } else {
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    }

    // Enable unified platform touch gamepad on coarse-pointer devices
    setTouchControls({
      dpad: 'wasd',
      a: { label: 'Talk', key: 'KeyE' },
      b: { label: 'Party', key: 'KeyM' },
    });

    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.syncQuestsHud(true);
    this.syncAutoMusicTrack();
    this.audio.playQuestUpdate();
    if (finishedKind === 'scene2') {
      this.hud.showToast('NEW QUEST: Open the Arcade Back Room', 'info');
    } else if (finishedKind === 'subway_intro') {
      this.hud.showToast(
        'SUBWAY UNDERPASS: Dodge spinning turnstiles & stabilize Signal Node #2!',
        'info'
      );
    } else if (finishedKind === 'scene3_intro') {
      this.hud.showToast(
        'BOSS FIGHT! Use Maya [2] → Pop Quiz [Q] to lower Static Shield!',
        'combat'
      );
    } else {
      this.hud.showToast('NEW QUEST: Investigate the Oakridge Park', 'info');
    }
    this.syncNearbyPrompt();
  }

  private startEpilogueSequence(): void {
    // Transition back to Oakridge instantaneously for the Epilogue montage
    if (this.currentMap === 'rooftop') {
      this.exitRooftop(true);
    } else if (this.currentMap === 'arcade') {
      this.exitArcade(true);
    } else if (this.currentMap === 'subway') {
      this.exitSubway(true);
    }

    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    setTouchControls(null);

    // Stage all 5 kids celebrating outside Chloe's Bakery (1120, 495)
    const bakerySpots: Record<KidId, { x: number; y: number; facing: Facing }> = {
      leo: { x: 1052, y: 506, facing: 'right' },
      maya: { x: 1086, y: 514, facing: 'up' },
      chloe: { x: 1120, y: 492, facing: 'down' },
      toby: { x: 1154, y: 514, facing: 'up' },
      sam: { x: 1188, y: 506, facing: 'left' },
    };

    const leadSpot = bakerySpots[this.activeKidId];
    this.player.setPosition(leadSpot.x, leadSpot.y);
    this.playerShadow.setPosition(leadSpot.x, leadSpot.y + 2);
    this.player.setDepth(leadSpot.y);
    this.playerShadow.setDepth(leadSpot.y - 2);
    this.facing = leadSpot.facing;
    this.player.anims.play(`${this.activeKidId}_idle_${leadSpot.facing}`, true);

    for (const f of this.followers) {
      const sp = bakerySpots[f.kidId];
      f.sprite.setPosition(sp.x, sp.y);
      f.shadow.setPosition(sp.x, sp.y + 2);
      f.sprite.setDepth(sp.y);
      f.shadow.setDepth(sp.y - 2);
      f.facing = sp.facing;
      f.moving = false;
      f.sprite.anims.play(`${f.kidId}_idle_${sp.facing}`, true);
    }

    this.audio.setAutoTrack('calm_town');
    this.hud.setMusicState(this.audio.getMusicMode(), this.audio.getActiveTrack());

    this.cutsceneActive = true;
    this.cutsceneKind = 'epilogue';
    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(1120, 1400);
    this.hud.setCutsceneMode(true, EPILOGUE_CUTSCENE_TITLE);
    this.openDialogue(EPILOGUE_CUTSCENE, true);
  }

  triggerEpilogueNow(): void {
    if (!this.started) {
      this.startGame();
      if (this.cutsceneActive) {
        this.finishOpeningCutscene();
      }
    }
    if (this.hud.isPartyModalOpen()) this.togglePartyModal(false);
    if (this.hud.isShopModalOpen()) this.closeShop();
    if (this.hud.isKioskModalOpen()) this.closeKiosk();
    if (this.hud.isCreditsOpen()) this.hud.hideCredits();
    this.rooftopLayer.restoreBossDefeated(true);
    const qBoss = this.quests.find((q) => q.id === 'defeat_404_golem');
    if (qBoss) qBoss.status = 'completed';
    this.startEpilogueSequence();
  }

  private openCreditsRoll(): void {
    const snap = this.combat.getHudSnapshot();
    const avgLevel = Math.max(
      1,
      Math.round(
        snap.party.reduce((s, p) => s + p.level, 0) / Math.max(1, snap.party.length)
      )
    );
    const summary: EpilogueSummary = {
      avgLevel,
      score: this.combat.getScore(),
      defeatedEnemies: snap.defeatedCount,
      coins: snap.pocketChange,
      scrapParts: snap.scrapParts,
      arcadeNodeRecovered: this.arcadeLayer.isNodeRecovered(),
      questsCompleted: this.quests.filter((q) => q.status === 'completed').length,
      questsTotal: this.quests.length,
    };
    this.audio.setAutoTrack('calm_town');
    this.hud.setMusicState(this.audio.getMusicMode(), this.audio.getActiveTrack());
    this.hud.showCredits(summary);
    setTouchControls(null);
  }

  closeCredits(): void {
    if (!this.hud.isCreditsOpen()) return;
    this.audio.playClick();
    this.hud.hideCredits();
    this.repositionPartyTrail(1120, 505, 'down', -0.9, 0);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.centerOn(1120, 505);
    setTouchControls({
      dpad: 'wasd',
      a: { label: 'Talk', key: 'KeyE' },
      b: { label: 'Party', key: 'KeyM' },
    });
    this.updateZoneBanner();
    this.syncAutoMusicTrack();
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.syncQuestsHud(false);
    this.hud.showToast(
      'POST-GAME OAKRIDGE! Adults are unfrozen & free pastries await at the Bakery!',
      'loot'
    );
    if (this.pendingVictoryLevelUps.length > 0) {
      const events = this.pendingVictoryLevelUps;
      this.pendingVictoryLevelUps = [];
      this.handleLevelUp(events);
    }
    this.syncNearbyPrompt();
  }

  // ===== MUSIC SWITCHER =====
  cycleMusicMode(): void {
    this.audio.unlockAndStartBgm();
    const next = this.audio.cycleMusicMode();
    this.audio.playClick();
    this.hud.setMusicState(next, this.audio.getActiveTrack());
    const label =
      next === 'auto'
        ? `AUTO (${MUSIC_TRACK_LABELS[this.audio.getActiveTrack()]})`
        : MUSIC_TRACK_LABELS[next];
    this.hud.showToast(`♪ Soundtrack: ${label}`, 'info');
  }

  setMusicMode(mode: MusicMode): void {
    this.audio.setMusicMode(mode);
    this.hud.setMusicState(mode, this.audio.getActiveTrack());
  }

  private syncAutoMusicTrack(): void {
    let desired: MusicTrackId = 'calm_town';
    if (this.currentMap === 'rooftop' && !this.rooftopLayer.isBossDefeated()) {
      desired = 'boss_theme';
    } else if (
      this.cutsceneKind === 'epilogue' ||
      this.hud.isCreditsOpen()
    ) {
      desired = 'calm_town';
    } else if (
      (this.currentMap === 'arcade' && !this.arcadeLayer.isNodeRecovered()) ||
      (this.currentMap === 'subway' && !this.subwayLayer.isNodeRecovered()) ||
      (this.currentMap === 'oakridge' &&
        !this.adultsUnfrozen &&
        this.currentZoneGlitch) ||
      this.combat?.isInCombat()
    ) {
      desired = 'glitch_tension';
    }
    const prevTrack = this.audio.getActiveTrack();
    this.audio.setAutoTrack(desired);
    if (this.audio.getActiveTrack() !== prevTrack) {
      this.hud.setMusicState(this.audio.getMusicMode(), this.audio.getActiveTrack());
    }
  }

  // ===== PAYPHONE / CHARGING STATION KIOSKS (SAVE & LOAD) =====
  openKiosk(kiosk: PayphoneKioskDef): void {
    if (!this.started) return;
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.activeKiosk = kiosk;

    // Quick-charge +50% Energy & Focus on plugging in at the kiosk
    const charged = this.combat.quickChargeParty(0.5);
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    if (charged) {
      this.audio.playHeal();
      const ring = this.add
        .circle(this.player.x, this.player.y - 20, 14, 0x34d399, 0.2)
        .setStrokeStyle(3, 0x34d399, 0.95)
        .setDepth(3700);
      this.tweens.add({
        targets: ring,
        scaleX: 3.6,
        scaleY: 3.6,
        alpha: 0,
        duration: 420,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    } else {
      this.audio.playPanel();
    }

    setTouchControls(null);
    this.hud.openKioskModal(kiosk, this.cachedSaveSummary, charged);

    // Refresh slot summary asynchronously from platform storage
    void loadSaveData().then((saved) => {
      this.cachedSaveSummary = saved ? extractSaveSummary(saved) : null;
      if (this.hud.isKioskModalOpen()) {
        this.hud.updateKioskSaveSummary(this.cachedSaveSummary);
      }
      this.hud.setTitleHasSave(this.cachedSaveSummary);
    });
  }

  openKioskById(kioskId?: string): void {
    if (!this.started) {
      this.startGame();
      if (this.cutsceneActive) {
        this.finishOpeningCutscene();
      }
    }
    const found =
      PAYPHONE_KIOSKS.find((k) => k.id === kioskId) ?? PAYPHONE_KIOSKS[0];
    this.openKiosk(found);
  }

  closeKiosk(): void {
    if (!this.hud.isKioskModalOpen()) return;
    this.audio.playClick();
    this.activeKiosk = null;
    this.hud.closeKioskModal();
    this.syncNearbyPrompt();
    if (
      this.started &&
      !this.cutsceneActive &&
      !this.activeDialogueLines &&
      !this.hud.isPartyModalOpen() &&
      !this.hud.isShopModalOpen() &&
      !this.hud.isLevelUpModalOpen() &&
      !this.hud.isCreditsOpen()
    ) {
      setTouchControls({
        dpad: 'wasd',
        a: { label: 'Talk', key: 'KeyE' },
        b: { label: 'Party', key: 'KeyM' },
      });
    }
  }

  private buildSaveData(kioskName: string): SignalBreakSaveData {
    const combatSave = this.combat.exportSaveState();
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      kioskName,
      currentMap: this.currentMap,
      zone: this.currentZoneLabel,
      playerX: Math.round(this.player.x),
      playerY: Math.round(this.player.y),
      facing: this.facing,
      activeKidId: this.activeKidId,
      partyOrder: [...this.partyOrder],
      score: combatSave.score,
      defeatedCount: combatSave.defeatedCount,
      pocketChange: combatSave.pocketChange,
      juiceBoxes: combatSave.juiceBoxes,
      batteryPacks: combatSave.batteryPacks,
      energyBars: combatSave.energyBars,
      cocoaThermoses: combatSave.cocoaThermoses,
      scrapParts: combatSave.scrapParts,
      gearTiers: combatSave.gearTiers,
      party: combatSave.party,
      quests: this.quests.map((q) => ({ ...q })),
      arcadePuzzleSolved: this.arcadeLayer.isPuzzleSolved(),
      arcadeNodeRecovered: this.arcadeLayer.isNodeRecovered(),
      collectedArcadeTokens: this.arcadeLayer.getCollectedTokenIds(),
      subwayNodeRecovered: this.subwayLayer.isNodeRecovered(),
      collectedSubwayPickups: this.subwayLayer.getCollectedPickupIds(),
      subwayIntroPlayed: this.subwayIntroPlayed,
      parkQuestStage: this.parkQuestStage,
      collectedParkRelays: this.parkRelays
        .filter((r) => r.collected)
        .map((r) => r.def.id),
      parkDiscountBonusPct: this.combat.getParkDiscountBonusPct(),
      rooftopBossDefeated: this.rooftopLayer.isBossDefeated(),
      epilogueCompleted: this.epilogueCompleted,
      scene2IntroPlayed: this.scene2IntroPlayed,
      scene3IntroPlayed: this.scene3IntroPlayed,
      musicMode: this.audio.getMusicMode(),
    };
  }

  async saveGameAtKiosk(): Promise<boolean> {
    const kioskName = this.activeKiosk?.name ?? 'Oakridge Payphone Kiosk';
    const data = this.buildSaveData(kioskName);
    const ok = await writeSaveData(data);
    if (ok) {
      this.cachedSaveSummary = extractSaveSummary(data);
      this.hud.setTitleHasSave(this.cachedSaveSummary);
      this.hud.updateKioskSaveSummary(this.cachedSaveSummary);
      this.hud.setKioskFeedback(`✓ SAVED AT ${kioskName.toUpperCase()}!`);
      this.audio.playKioskSave();
      this.hud.showToast(`Progress saved at ${kioskName}!`, 'loot');
    } else {
      this.hud.setKioskFeedback('⚠ Could not access storage.');
    }
    return ok;
  }

  async loadGameFromKiosk(): Promise<boolean> {
    const saved = await loadSaveData();
    if (!saved) {
      this.hud.setKioskFeedback('No saved data found yet.');
      return false;
    }
    this.audio.playKioskLoad();
    this.applyLoadedSaveData(saved);
    this.hud.setKioskFeedback(`✓ LOADED SAVE FROM ${saved.kioskName.toUpperCase()}!`);
    this.hud.showToast(`Loaded progress from ${saved.kioskName}!`, 'loot');
    this.closeKiosk();
    return true;
  }

  private applyLoadedSaveData(saved: SignalBreakSaveData): void {
    // 1. Restore map first
    if (saved.currentMap === 'arcade') {
      if (this.currentMap === 'rooftop') this.exitRooftop(true);
      if (this.currentMap === 'subway') this.exitSubway(true);
      if (this.currentMap !== 'arcade') this.enterArcade(true);
    } else if (saved.currentMap === 'subway') {
      if (this.currentMap === 'rooftop') this.exitRooftop(true);
      if (this.currentMap === 'arcade') this.exitArcade(true);
      if (this.currentMap !== 'subway') this.enterSubway(true);
    } else if (saved.currentMap === 'rooftop') {
      if (this.currentMap === 'arcade') this.exitArcade(true);
      if (this.currentMap === 'subway') this.exitSubway(true);
      if (this.currentMap !== 'rooftop') this.enterRooftop(true);
    } else {
      if (this.currentMap === 'arcade') this.exitArcade(true);
      if (this.currentMap === 'subway') this.exitSubway(true);
      if (this.currentMap === 'rooftop') this.exitRooftop(true);
    }

    // 2. Restore progression flags, quests, dungeon & boss states
    this.scene2IntroPlayed = saved.scene2IntroPlayed;
    this.scene3IntroPlayed = saved.scene3IntroPlayed;
    this.subwayIntroPlayed = Boolean(saved.subwayIntroPlayed);
    this.epilogueCompleted = saved.epilogueCompleted;
    this.quests = saved.quests.map((q) => ({ ...q }));

    this.arcadeLayer.restoreSavedState({
      puzzleSolved: saved.arcadePuzzleSolved,
      nodeRecovered: saved.arcadeNodeRecovered,
      collectedTokenIds: saved.collectedArcadeTokens,
    });
    this.subwayLayer.restoreSavedState({
      nodeRecovered: Boolean(saved.subwayNodeRecovered),
      collectedPickupIds: saved.collectedSubwayPickups ?? [],
    });
    this.parkQuestStage = saved.parkQuestStage ?? 'not_started';
    const collectedParkSet = new Set(saved.collectedParkRelays ?? []);
    for (const r of this.parkRelays) {
      r.collected = collectedParkSet.has(r.def.id);
    }
    this.combat.setParkDiscountBonusPct(saved.parkDiscountBonusPct ?? 0);
    this.syncParkRelaysVisibility();
    if (this.parkQuestStage === 'completed') {
      this.updateNpcBubbleTag(
        'npc_park_kid',
        "Pond's back online!",
        '#6ee7b7',
        0x34d399
      );
    } else if (this.parkQuestStage === 'ready_to_turn_in') {
      this.updateNpcBubbleTag(
        'npc_park_kid',
        'You found them!',
        '#fde047',
        0xfacc15
      );
    }
    this.rooftopLayer.restoreBossDefeated(saved.rooftopBossDefeated);
    if (saved.rooftopBossDefeated || saved.epilogueCompleted) {
      this.unfreezeOakridgeAdults();
    }

    // 3. Restore combat stats, levels, gear, and inventory
    this.combat.importSaveState({
      score: saved.score,
      defeatedCount: saved.defeatedCount,
      pocketChange: saved.pocketChange,
      juiceBoxes: saved.juiceBoxes,
      batteryPacks: saved.batteryPacks,
      energyBars: saved.energyBars,
      cocoaThermoses: saved.cocoaThermoses,
      scrapParts: saved.scrapParts,
      gearTiers: saved.gearTiers,
      party: saved.party,
    });

    // 4. Restore party order, active lead, and world position
    this.partyOrder = [...saved.partyOrder];
    this.activeKidId = saved.activeKidId;
    const leadKid = PARTY_BY_ID[this.activeKidId];
    this.player.setTexture(leadKid.spriteKey, 0);
    this.configurePlayerCollider();
    const followerIds = this.partyOrder.slice(1);
    for (let i = 0; i < this.followers.length; i++) {
      const f = this.followers[i];
      const nextKidId = followerIds[i];
      if (!nextKidId) continue;
      f.kidId = nextKidId;
      f.sprite.setTexture(PARTY_BY_ID[nextKidId].spriteKey, 0);
    }
    this.repositionPartyTrail(saved.playerX, saved.playerY, saved.facing, -0.8, 0);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.centerOn(saved.playerX, saved.playerY);

    // 5. Restore music mode & sync all HUD readouts
    this.audio.setMusicMode(saved.musicMode);
    this.hud.setActiveKid(this.activeKidId);
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
    this.syncQuestsHud(false);
    this.updateZoneBanner();
    this.syncAutoMusicTrack();
    this.hud.setMusicState(this.audio.getMusicMode(), this.audio.getActiveTrack());
    this.syncNearbyPrompt();
    setTouchControls({
      dpad: 'wasd',
      a: { label: 'Talk', key: 'KeyE' },
      b: { label: 'Party', key: 'KeyM' },
    });
  }

  private repositionPartyTrail(
    x: number,
    y: number,
    facing: Facing,
    trailDirX: number,
    trailDirY: number
  ): void {
    this.player.setVelocity(0, 0);
    this.player.setPosition(x, y);
    this.playerShadow.setPosition(x, y + 2);
    this.player.setDepth(y);
    this.playerShadow.setDepth(y - 2);
    this.facing = facing;
    this.isMoving = false;
    this.player.anims.play(`${this.activeKidId}_idle_${facing}`, true);

    this.pathHistory = [];
    const totalInitDist = FOLLOWER_SPACING * 4;
    const step = 6;
    const steps = Math.ceil(totalInitDist / step);
    for (let i = 0; i <= steps; i++) {
      const d = Math.min(totalInitDist, i * step);
      const backDist = totalInitDist - d;
      this.pathHistory.push({
        x: x + trailDirX * backDist,
        y: y + trailDirY * backDist,
        facing,
        dist: d,
      });
    }
    this.totalTrailDist = totalInitDist;
    this.lastLeaderX = x;
    this.lastLeaderY = y;

    for (let i = 0; i < this.followers.length; i++) {
      const f = this.followers[i];
      const sample = this.sampleTrailAt(
        this.totalTrailDist - (i + 1) * FOLLOWER_SPACING
      );
      f.sprite.setPosition(sample.x, sample.y);
      f.shadow.setPosition(sample.x, sample.y + 2);
      f.sprite.setDepth(sample.y);
      f.shadow.setDepth(sample.y - 2);
      f.facing = facing;
      f.moving = false;
      f.sprite.anims.play(`${f.kidId}_idle_${facing}`, true);
    }
  }

  enterArcade(instant = false): void {
    if (this.currentMap === 'arcade' || this.mapTransitioning) return;
    if (!this.started) {
      this.startGame();
      if (this.cutsceneActive) {
        this.finishOpeningCutscene();
      }
    }
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.nearbyNpc = null;
    this.nearbyLandmark = null;
    this.nearbyArcadeObj = null;
    this.hud.setNearbyPrompt(null, false);

    const applyEnter = () => {
      this.currentMap = 'arcade';
      this.setTownVisible(false);
      this.arcadeLayer.setVisible(true);
      this.townCollider.active = false;
      this.arcadeCollider.active = true;

      this.physics.world.setBounds(32, 32, ARCADE_WIDTH - 64, ARCADE_HEIGHT - 64);
      this.cameras.main.setBounds(0, 0, ARCADE_WIDTH, ARCADE_HEIGHT);
      this.cameras.main.setBackgroundColor('#090714');

      this.combat.setActiveMap('arcade', ARCADE_WIDTH, ARCADE_HEIGHT);
      this.audio.setBgmTrack('bgm_arcade');

      // Spawn just inside the south entrance facing north into the neon arcade
      this.repositionPartyTrail(
        ARCADE_PLAYER_SPAWN.x,
        ARCADE_PLAYER_SPAWN.y,
        'up',
        0,
        0.55
      );
      this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
      this.cameras.main.centerOn(ARCADE_PLAYER_SPAWN.x, ARCADE_PLAYER_SPAWN.y - 40);

      // Update Quest Log: complete "Investigate the Frozen Arcade" -> activate "Open the Arcade Back Room"
      const qArcade = this.quests.find((q) => q.id === 'investigate_arcade');
      if (qArcade && qArcade.status !== 'completed') {
        qArcade.status = 'completed';
      }
      const qDoor = this.quests.find((q) => q.id === 'open_arcade_backroom');
      if (qDoor && qDoor.status === 'locked') {
        qDoor.status = 'active';
      }
      this.syncQuestsHud(true);
      this.updateZoneBanner();
      this.hud.updateCombatHud(this.combat.getHudSnapshot());

      // Play Scene 2 intro story beat on first entry
      if (!this.scene2IntroPlayed) {
        this.scene2IntroPlayed = true;
        this.cutsceneActive = true;
        this.cutsceneKind = 'scene2';
        setTouchControls(null);
        this.hud.setCutsceneMode(true, SCENE_2_CUTSCENE_TITLE);
        this.openDialogue(SCENE_2_ARCADE_INTRO, true);
      } else {
        this.syncNearbyPrompt();
      }
    };

    if (instant) {
      applyEnter();
      return;
    }

    this.mapTransitioning = true;
    this.audio.playPanel();
    this.cameras.main.fadeOut(180, 9, 7, 20);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        applyEnter();
        this.cameras.main.fadeIn(220, 9, 7, 20);
        this.cameras.main.once(
          Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE,
          () => {
            this.mapTransitioning = false;
          }
        );
      }
    );
  }

  exitArcade(instant = false): void {
    if (this.currentMap !== 'arcade' || this.mapTransitioning) return;
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.nearbyArcadeObj = null;
    this.hud.setNearbyPrompt(null, false);

    const applyExit = () => {
      this.currentMap = 'oakridge';
      this.arcadeLayer.setVisible(false);
      this.setTownVisible(true);
      this.arcadeCollider.active = false;
      this.townCollider.active = true;

      this.physics.world.setBounds(32, 32, WORLD_WIDTH - 64, WORLD_HEIGHT - 64);
      this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      this.cameras.main.setBackgroundColor('#3a6642');

      this.combat.setActiveMap('oakridge', WORLD_WIDTH, WORLD_HEIGHT);
      this.audio.setBgmTrack('bgm_oakridge');

      this.repositionPartyTrail(
        OAKRIDGE_ARCADE_EXIT_POS.x,
        OAKRIDGE_ARCADE_EXIT_POS.y,
        'down',
        -0.7,
        0
      );
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      this.cameras.main.centerOn(
        OAKRIDGE_ARCADE_EXIT_POS.x,
        OAKRIDGE_ARCADE_EXIT_POS.y
      );
      this.updateZoneBanner();
      this.updateNearbyLandmark();
      this.syncQuestsHud(false);
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
    };

    if (instant) {
      applyExit();
      return;
    }

    this.mapTransitioning = true;
    this.audio.playPanel();
    this.cameras.main.fadeOut(180, 9, 7, 20);
      this.cameras.main.once(
        Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
        () => {
          applyExit();
          this.cameras.main.fadeIn(220, 9, 7, 20);
          this.cameras.main.once(
            Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE,
            () => {
              this.mapTransitioning = false;
            }
          );
        }
      );
    }

  enterSubway(instant = false): void {
    if (this.currentMap === 'subway' || this.mapTransitioning) return;
    if (!this.started) {
      this.startGame();
      if (this.cutsceneActive) {
        this.finishOpeningCutscene();
      }
    }
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.nearbyNpc = null;
    this.nearbyLandmark = null;
    this.nearbyArcadeObj = null;
    this.nearbySubwayObj = null;
    this.hud.setNearbyPrompt(null, false);

    const applyEnter = () => {
      this.currentMap = 'subway';
      this.setTownVisible(false);
      this.arcadeLayer.setVisible(false);
      this.rooftopLayer.setVisible(false);
      this.subwayLayer.setVisible(true);
      this.townCollider.active = false;
      this.arcadeCollider.active = false;
      this.rooftopCollider.active = false;
      this.subwayCollider.active = true;

      this.physics.world.setBounds(
        112,
        88,
        SUBWAY_WIDTH - 224,
        SUBWAY_HEIGHT - 152
      );
      this.cameras.main.setBounds(0, 0, SUBWAY_WIDTH, SUBWAY_HEIGHT);
      this.cameras.main.setBackgroundColor('#090f17');

      this.combat.setActiveMap('subway', SUBWAY_WIDTH, SUBWAY_HEIGHT);
      this.syncAutoMusicTrack();

      this.repositionPartyTrail(
        SUBWAY_PLAYER_SPAWN.x,
        SUBWAY_PLAYER_SPAWN.y,
        'up',
        0,
        0.55
      );
      this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
      this.cameras.main.centerOn(
        SUBWAY_PLAYER_SPAWN.x,
        SUBWAY_PLAYER_SPAWN.y - 40
      );

      this.syncQuestsHud(true);
      this.updateZoneBanner();
      this.hud.updateCombatHud(this.combat.getHudSnapshot());

      if (!this.subwayIntroPlayed) {
        this.subwayIntroPlayed = true;
        this.cutsceneActive = true;
        this.cutsceneKind = 'subway_intro';
        setTouchControls(null);
        this.hud.setCutsceneMode(true, SUBWAY_INTRO_TITLE);
        this.openDialogue(SUBWAY_INTRO_DIALOGUE, true);
      } else {
        this.syncNearbyPrompt();
      }
    };

    if (instant) {
      applyEnter();
      return;
    }

    this.mapTransitioning = true;
    this.audio.playPanel();
    this.cameras.main.fadeOut(180, 9, 15, 23);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        applyEnter();
        this.cameras.main.fadeIn(220, 9, 15, 23);
        this.cameras.main.once(
          Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE,
          () => {
            this.mapTransitioning = false;
          }
        );
      }
    );
  }

  exitSubway(instant = false): void {
    if (this.currentMap !== 'subway' || this.mapTransitioning) return;
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.nearbySubwayObj = null;
    this.hud.setNearbyPrompt(null, false);

    const applyExit = () => {
      this.currentMap = 'oakridge';
      this.subwayLayer.setVisible(false);
      this.setTownVisible(true);
      this.subwayCollider.active = false;
      this.townCollider.active = true;

      this.physics.world.setBounds(32, 32, WORLD_WIDTH - 64, WORLD_HEIGHT - 64);
      this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      this.cameras.main.setBackgroundColor('#3a6642');

      this.combat.setActiveMap('oakridge', WORLD_WIDTH, WORLD_HEIGHT);
      this.syncAutoMusicTrack();

      this.repositionPartyTrail(
        OAKRIDGE_SUBWAY_EXIT_POS.x,
        OAKRIDGE_SUBWAY_EXIT_POS.y,
        'down',
        -0.7,
        0
      );
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      this.cameras.main.centerOn(
        OAKRIDGE_SUBWAY_EXIT_POS.x,
        OAKRIDGE_SUBWAY_EXIT_POS.y
      );
      this.updateZoneBanner();
      this.updateNearbyLandmark();
      this.syncQuestsHud(false);
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
    };

    if (instant) {
      applyExit();
      return;
    }

    this.mapTransitioning = true;
    this.audio.playPanel();
    this.cameras.main.fadeOut(180, 9, 15, 23);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        applyExit();
        this.cameras.main.fadeIn(220, 9, 15, 23);
        this.cameras.main.once(
          Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE,
          () => {
            this.mapTransitioning = false;
          }
        );
      }
    );
  }

  enterRooftop(instant = false): void {
    if (this.currentMap === 'rooftop' || this.mapTransitioning) return;
    if (!this.started) {
      this.startGame();
      if (this.cutsceneActive) {
        this.finishOpeningCutscene();
      }
    }
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.nearbyNpc = null;
    this.nearbyLandmark = null;
    this.nearbyArcadeObj = null;
    this.nearbySubwayObj = null;
    this.nearbyRooftopObj = null;
    this.hud.setNearbyPrompt(null, false);

    const applyEnter = () => {
      this.currentMap = 'rooftop';
      this.setTownVisible(false);
      this.arcadeLayer.setVisible(false);
      this.subwayLayer.setVisible(false);
      this.rooftopLayer.setVisible(true);
      this.townCollider.active = false;
      this.arcadeCollider.active = false;
      this.subwayCollider.active = false;
      this.rooftopCollider.active = true;

      this.physics.world.setBounds(
        112,
        144,
        ROOFTOP_WIDTH - 224,
        ROOFTOP_HEIGHT - 260
      );
      this.cameras.main.setBounds(0, 0, ROOFTOP_WIDTH, ROOFTOP_HEIGHT);
      this.cameras.main.setBackgroundColor('#070b1e');
      this.updateCameraLayout();

      this.combat.setActiveMap('rooftop', ROOFTOP_WIDTH, ROOFTOP_HEIGHT);
      if (!this.rooftopLayer.isBossDefeated()) {
        this.audio.setBgmTrack('bgm_boss');
      } else {
        this.audio.setBgmTrack('bgm_oakridge');
      }

      // Stage the 5 kids at the south rooftop deck facing The 404 Golem
      this.repositionPartyTrail(
        ROOFTOP_PLAYER_SPAWN.x,
        ROOFTOP_PLAYER_SPAWN.y,
        'up',
        0,
        0.45
      );
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12, 0, 95);
      this.cameras.main.centerOn(ROOFTOP_PLAYER_SPAWN.x, 455);

      // Complete "Ascend the Wi-Fi Relay Tower" if active
      const towerQuest = this.quests.find((q) => q.id === 'inspect_wifi_tower');
      if (towerQuest && towerQuest.status !== 'completed') {
        towerQuest.status = 'completed';
      }
      this.syncQuestsHud(true);
      this.updateZoneBanner();
      this.hud.updateCombatHud(this.combat.getHudSnapshot());

      if (!this.rooftopLayer.isBossDefeated()) {
        if (!this.scene3IntroPlayed) {
          this.scene3IntroPlayed = true;
          this.cutsceneActive = true;
          this.cutsceneKind = 'scene3_intro';
          setTouchControls(null);
          this.cameras.main.stopFollow();
          this.cameras.main.centerOn(560, 445);
          this.hud.setCutsceneMode(true, SCENE_3_CUTSCENE_TITLE);
          this.openDialogue(SCENE_3_BOSS_INTRO, true);
        } else {
          this.rooftopLayer.startFight();
          this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
          this.syncNearbyPrompt();
        }
      } else {
        this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
        this.syncNearbyPrompt();
      }
    };

    if (instant) {
      applyEnter();
      return;
    }

    this.mapTransitioning = true;
    this.audio.playPanel();
    this.cameras.main.fadeOut(180, 7, 11, 30);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        applyEnter();
        this.cameras.main.fadeIn(220, 7, 11, 30);
        this.cameras.main.once(
          Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE,
          () => {
            this.mapTransitioning = false;
          }
        );
      }
    );
  }

  exitRooftop(instant = false): void {
    if (this.currentMap !== 'rooftop' || this.mapTransitioning) return;
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.nearbyRooftopObj = null;
    this.hud.setNearbyPrompt(null, false);

    const applyExit = () => {
      this.currentMap = 'oakridge';
      this.rooftopLayer.setVisible(false);
      this.setTownVisible(true);
      this.rooftopCollider.active = false;
      this.townCollider.active = true;

      this.physics.world.setBounds(32, 32, WORLD_WIDTH - 64, WORLD_HEIGHT - 64);
      this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      this.cameras.main.setBackgroundColor('#3a6642');
      this.updateCameraLayout();

      this.combat.setActiveMap('oakridge', WORLD_WIDTH, WORLD_HEIGHT);
      this.audio.setBgmTrack('bgm_oakridge');
      this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());

      this.repositionPartyTrail(
        OAKRIDGE_TOWER_EXIT_POS.x,
        OAKRIDGE_TOWER_EXIT_POS.y,
        'up',
        0,
        0.5
      );
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      this.cameras.main.centerOn(
        OAKRIDGE_TOWER_EXIT_POS.x,
        OAKRIDGE_TOWER_EXIT_POS.y
      );
      this.updateZoneBanner();
      this.updateNearbyLandmark();
      this.syncQuestsHud(false);
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
    };

    if (instant) {
      applyExit();
      return;
    }

    this.mapTransitioning = true;
    this.audio.playPanel();
    this.cameras.main.fadeOut(180, 7, 11, 30);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        applyExit();
        this.cameras.main.fadeIn(220, 7, 11, 30);
        this.cameras.main.once(
          Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE,
          () => {
            this.mapTransitioning = false;
          }
        );
      }
    );
  }

  private handleBossVictory(): void {
    // 1. Update Quest Log
    const qBoss = this.quests.find((q) => q.id === 'defeat_404_golem');
    if (qBoss) {
      qBoss.status = 'completed';
      qBoss.detail =
        'The 404 Golem is defeated and Oakridge’s Wi-Fi Relay Tower is back online!';
    }
    const qTower = this.quests.find((q) => q.id === 'inspect_wifi_tower');
    if (qTower) {
      qTower.status = 'completed';
    }
    this.syncQuestsHud(true);

    // 2. Restore party & award huge climax reward (XP, Pocket Change, Scrap, Score)
    this.combat.fullRestoreParty();
    const levelEvents = this.combat.grantBonusLoot({
      coins: 150,
      scrap: 12,
      batteryPacks: 3,
      juiceBoxes: 3,
      score: 2000,
      xp: 250,
    });
    if (levelEvents.length > 0) {
      // Queue level-up modal until after the victory cutscene finishes
      this.pendingVictoryLevelUps = levelEvents;
      this.hud.hideLevelUpModal();
    }

    this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.updateZoneBanner();
    this.audio.setBgmTrack('bgm_oakridge');

    // 3. Trigger celebratory Climax Victory Cutscene
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.cutsceneActive = true;
    this.cutsceneKind = 'scene3_victory';
    setTouchControls(null);
    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(560, 340);
    this.hud.setCutsceneMode(true, SCENE_3_VICTORY_TITLE);
    this.openDialogue(SCENE_3_VICTORY_CUTSCENE, true);
  }

  toggleQuestLog(force?: boolean): void {
    const next =
      force !== undefined ? force : !this.hud.isQuestLogExpanded();
    this.hud.setQuestLogExpanded(next);
    this.audio.playClick();
  }

  switchKid(id: KidId): void {
    if (this.activeKidId === id) return;
    this.activeKidId = id;
    // Move chosen kid to front of caterpillar line while preserving relative order of the other 4
    this.partyOrder = [id, ...this.partyOrder.filter((kidId) => kidId !== id)];

    const leadKid = PARTY_BY_ID[id];
    this.player.setTexture(leadKid.spriteKey, 0);
    this.configurePlayerCollider();
    this.player.anims.play(
      `${id}_${this.isMoving ? 'walk' : 'idle'}_${this.facing}`,
      true
    );

    // Sync the 4 trailing caterpillar follower slots
    const followerIds = this.partyOrder.slice(1);
    for (let i = 0; i < this.followers.length; i++) {
      const f = this.followers[i];
      const nextKidId = followerIds[i];
      if (!nextKidId) continue;
      f.kidId = nextKidId;
      f.sprite.setTexture(PARTY_BY_ID[nextKidId].spriteKey, 0);
      f.sprite.anims.play(
        `${nextKidId}_${f.moving ? 'walk' : 'idle'}_${f.facing}`,
        true
      );
    }

    this.hud.setActiveKid(id);
    if (this.combat) {
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
    }
    this.audio.playSwitch();

    // Quick pop feedback on swap
    this.tweens.add({
      targets: this.player,
      scaleX: KID_SPRITE_SCALE * 1.14,
      scaleY: KID_SPRITE_SCALE * 1.14,
      duration: 90,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.player.setScale(KID_SPRITE_SCALE);
      },
    });
  }

  private getPartyUnits(): PartyUnitRef[] {
    const units: PartyUnitRef[] = [
      { id: this.activeKidId, sprite: this.player, isLeader: true },
    ];
    for (const f of this.followers) {
      units.push({ id: f.kidId, sprite: f.sprite, isLeader: false });
    }
    return units;
  }

  triggerSkill(slot: 0 | 1): boolean {
    if (!this.started || !this.combat) return false;
    const ok = this.combat.triggerSkill(
      this.activeKidId,
      slot,
      this.getPartyUnits()
    );
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    if (this.currentMap === 'rooftop') {
      this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
    }
    return ok;
  }

  triggerHealItem(): boolean {
    if (!this.started || !this.combat) return false;
    const ok = this.combat.triggerHealItem(this.getPartyUnits());
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    return ok;
  }

  triggerBatteryPack(): boolean {
    if (!this.started || !this.combat) return false;
    const ok = this.combat.triggerBatteryPack(
      this.activeKidId,
      this.getPartyUnits()
    );
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    return ok;
  }

  private respawnPartyAtCornerStore(): void {
    if (this.currentMap === 'arcade') {
      this.exitArcade(true);
    } else if (this.currentMap === 'subway') {
      this.exitSubway(true);
    } else if (this.currentMap === 'rooftop') {
      this.rooftopLayer.resetEncounterOnWipe();
      this.exitRooftop(true);
    }
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.player.setPosition(PLAYER_SPAWN.x, PLAYER_SPAWN.y);
    this.playerShadow.setPosition(PLAYER_SPAWN.x, PLAYER_SPAWN.y + 2);
    this.seedInitialPartyTrail();

    for (let i = 0; i < this.followers.length; i++) {
      const f = this.followers[i];
      const sample = this.sampleTrailAt(
        this.totalTrailDist - (i + 1) * FOLLOWER_SPACING
      );
      f.sprite.setPosition(sample.x, sample.y);
      f.shadow.setPosition(sample.x, sample.y + 2);
      f.sprite.setDepth(sample.y);
      f.shadow.setDepth(sample.y - 2);
      f.moving = false;
      f.sprite.anims.play(`${f.kidId}_idle_down`, true);
    }

    this.cameras.main.centerOn(PLAYER_SPAWN.x, PLAYER_SPAWN.y);
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
  }

  togglePartyModal(force?: boolean): void {
    const next = force !== undefined ? force : !this.hud.isPartyModalOpen();
    this.hud.setPartyModalOpen(next);
    this.audio.playPanel();
    if (next) {
      this.walkTarget = null;
      this.walkMarker.setVisible(false);
      setTouchControls(null);
    } else if (
      this.started &&
      !this.cutsceneActive &&
      !this.activeDialogueLines &&
      !this.hud.isLevelUpModalOpen()
    ) {
      setTouchControls({
        dpad: 'wasd',
        a: { label: 'Talk', key: 'KeyE' },
        b: { label: 'Party', key: 'KeyM' },
      });
    }
  }

  private handleLevelUp(events: LevelUpEvent[]): void {
    if (events.length === 0) return;
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.audio.playLevelUp();
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.hud.showLevelUpModal(events);
    setTouchControls(null);
  }

  dismissLevelUp(): void {
    if (!this.hud.isLevelUpModalOpen()) return;
    this.audio.playClick();
    this.hud.hideLevelUpModal();
    this.syncNearbyPrompt();
    if (
      this.started &&
      !this.cutsceneActive &&
      !this.hud.isPartyModalOpen() &&
      !this.activeDialogueLines
    ) {
      setTouchControls({
        dpad: 'wasd',
        a: { label: 'Talk', key: 'KeyE' },
        b: { label: 'Party', key: 'KeyM' },
      });
    }
  }

  grantXp(amount: number): LevelUpEvent[] {
    if (!this.combat) return [];
    const events = this.combat.awardPartyXp(amount);
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    return events;
  }

  openShop(shopId: ShopId): void {
    if (!this.started || !this.combat) return;
    this.walkTarget = null;
    this.walkMarker.setVisible(false);
    this.player.setVelocity(0, 0);
    this.setIdleAnim();
    this.setFollowersIdle();
    this.audio.playPanel();
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    this.hud.openShopModal(shopId);
    setTouchControls(null);
  }

  closeShop(): void {
    if (!this.hud.isShopModalOpen()) return;
    this.audio.playClick();
    this.hud.closeShopModal();
    this.syncNearbyPrompt();
    if (
      this.started &&
      !this.cutsceneActive &&
      !this.hud.isPartyModalOpen() &&
      !this.hud.isLevelUpModalOpen() &&
      !this.activeDialogueLines
    ) {
      setTouchControls({
        dpad: 'wasd',
        a: { label: 'Talk', key: 'KeyE' },
        b: { label: 'Party', key: 'KeyM' },
      });
    }
  }

  buyShopItem(itemId: ShopItemId): boolean {
    if (!this.combat) return false;
    const res = this.combat.buyCornerStoreItem(itemId);
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    return res.ok;
  }

  useShopConsumable(itemId: 'energy_bar' | 'cocoa_thermos'): boolean {
    if (!this.combat) return false;
    const ok = this.combat.usePartyConsumable(itemId, this.getPartyUnits());
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    return ok;
  }

  upgradeGear(slotId: GearSlotId): boolean {
    if (!this.combat) return false;
    const res = this.combat.upgradeGearSlot(slotId, this.getPartyUnits());
    this.hud.updateCombatHud(this.combat.getHudSnapshot());
    return res.ok;
  }

  private updateNpcBubbleTag(
    npcId: string,
    text: string,
    color = '#e0f2fe',
    borderColor = 0x22d3ee
  ): void {
    const npc = this.npcs.find((n) => n.def.id === npcId);
    if (!npc) return;
    npc.bubbleText.setText(text).setColor(color);
    const bw = Math.max(76, npc.bubbleText.width + 14);
    const bh = 18;
    const bubbleY = npc.baseY - 76;
    npc.bubbleBg.clear();
    npc.bubbleBg.fillStyle(0x0f172a, 0.94);
    npc.bubbleBg.fillRoundedRect(npc.baseX - bw / 2, bubbleY - bh / 2, bw, bh, 5);
    npc.bubbleBg.lineStyle(1.5, borderColor, 0.95);
    npc.bubbleBg.strokeRoundedRect(npc.baseX - bw / 2, bubbleY - bh / 2, bw, bh, 5);
    npc.bubbleBg.fillStyle(0x0f172a, 0.94);
    npc.bubbleBg.fillTriangle(
      npc.baseX - 4,
      bubbleY + bh / 2,
      npc.baseX + 4,
      bubbleY + bh / 2,
      npc.baseX,
      bubbleY + bh / 2 + 5
    );
  }

  private talkToNpc(npc: WorldNpcDef): void {
    this.walkTarget = null;
    this.walkMarker.setVisible(false);

    // Park Side Quest: Benny's Lost Signal Relays
    if (npc.id === 'npc_park_kid') {
      this.handleBennyParkQuestDialogue();
      return;
    }

    if (npc.restocksShop) {
      this.combat.restockSnacksFromShop("Leo's Corner Store");
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
    }
    const lines =
      this.adultsUnfrozen && npc.unfrozenDialogueLines
        ? npc.unfrozenDialogueLines
        : npc.dialogueLines;
    this.openDialogue(lines, false);
  }

  private handleBennyParkQuestDialogue(): void {
    const qParkSide = this.quests.find((q) => q.id === 'park_pond_quest');

    if (this.parkQuestStage === 'not_started') {
      this.parkQuestStage = 'collecting';
      this.syncParkRelaysVisibility();
      if (qParkSide) {
        qParkSide.status = 'active';
        qParkSide.progress = 0;
        qParkSide.goal = PARK_LOST_RELAYS.length;
        qParkSide.detail = `Collect Benny's Lost Signal Relays around Central Park (0/${PARK_LOST_RELAYS.length}).`;
      }
      this.updateNpcBubbleTag('npc_park_kid', 'Find 3 relays!', '#7dd3fc', 0x38bdf8);
      this.syncQuestsHud(true);
      this.audio.playQuestUpdate();
      this.hud.showToast(
        "SIDE QUEST STARTED: Collect 3 Lost Signal Relays in Central Park!",
        'info'
      );
      this.openDialogue(PARK_QUEST_OFFER_DIALOGUE, false);
      return;
    }

    if (this.parkQuestStage === 'collecting') {
      const found = this.parkRelays.filter((r) => r.collected).length;
      const rem = PARK_LOST_RELAYS.length - found;
      this.audio.playClick();
      this.openDialogue(
        [
          {
            speakerId: 'park_kid',
            emotion: 'HOPEFUL',
            text: `You've got ${found} of ${PARK_LOST_RELAYS.length} Pocket Signal Relays so far! Just ${rem} more glowing beacon${rem === 1 ? '' : 's'} left around the duck pond, east bench, or south grove!`,
          },
        ],
        false
      );
      return;
    }

    if (this.parkQuestStage === 'ready_to_turn_in') {
      this.parkQuestStage = 'completed';
      this.syncParkRelaysVisibility();
      if (qParkSide) {
        qParkSide.status = 'completed';
        qParkSide.progress = PARK_LOST_RELAYS.length;
        qParkSide.detail =
          "Returned Benny's 3 Lost Signal Relays! Pond fountain restored & +10% Corner Store discount unlocked.";
      }
      this.updateNpcBubbleTag(
        'npc_park_kid',
        "Pond's back online!",
        '#6ee7b7',
        0x34d399
      );

      // Award generous side-quest payoff: Pocket Change, Scrap, 2 Hot Cocoa Thermoses, +10% Discount, XP & Score
      this.combat.setParkDiscountBonusPct(10);
      const levelEvents = this.combat.grantBonusLoot({
        coins: 45,
        scrap: 4,
        cocoaThermoses: 2,
        score: 350,
        xp: 95,
      });

      this.syncQuestsHud(true);
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
      this.audio.playDoorUnlock();
      this.hud.showToast(
        'SIDE QUEST COMPLETE! +45¢, +4 Scrap, +2 Hot Cocoa, +10% Shop Discount & +95 XP!',
        'loot'
      );
      this.openDialogue(PARK_QUEST_TURNIN_DIALOGUE, false);
      if (levelEvents.length > 0) {
        this.time.delayedCall(250, () => {
          if (!this.activeDialogueLines) {
            this.handleLevelUp(levelEvents);
          }
        });
      }
      return;
    }

    // Completed state
    this.audio.playClick();
    this.openDialogue(PARK_QUEST_COMPLETED_DIALOGUE, false);
  }

  private openDialogue(lines: DialogueLine[], isCutscene: boolean): void {
    if (lines.length === 0) return;
    this.activeDialogueLines = lines;
    this.dialogueIndex = 0;
    const first = lines[0];
    this.hud.showDialogueLine(first, 0, lines.length, isCutscene);
    this.handleCutsceneCue(first.cue);
  }

  private interactWithSubwayObject(id: SubwayInteractableDef['id']): void {
    this.walkTarget = null;
    this.walkMarker.setVisible(false);

    if (id === 'subway_exit') {
      this.exitSubway(false);
      return;
    }

    if (id === 'subway_ticket_booth') {
      this.audio.playClick();
      this.openDialogue(SUBWAY_TICKET_BOOTH_DIALOGUE, false);
      return;
    }

    if (id === 'subway_signal_node') {
      if (!this.subwayLayer.isNodeRecovered()) {
        this.subwayLayer.stabilizeSignalNode();
        const levelEvents = this.combat.grantBonusLoot({
          coins: 70,
          scrap: 6,
          batteryPacks: 2,
          score: 600,
          xp: 135,
        });
        const qSub = this.quests.find((q) => q.id === 'investigate_subway');
        if (qSub) {
          qSub.status = 'completed';
          qSub.detail =
            'Stabilized Signal Node #2 (Subway Relay) and shut down the rogue turnstiles!';
        }
        this.syncQuestsHud(true);
        this.hud.updateCombatHud(this.combat.getHudSnapshot());
        this.updateZoneBanner();
        this.syncAutoMusicTrack();
        this.audio.playDoorUnlock();
        this.hud.showToast(
          'SIGNAL NODE #2 STABILIZED! Turnstiles safe! +70¢, +6 Scrap, +2 Battery Packs & +135 XP!',
          'loot'
        );
        this.openDialogue(SUBWAY_NODE_STABILIZED_DIALOGUE, false);
        if (levelEvents.length > 0) {
          this.time.delayedCall(250, () => {
            if (!this.activeDialogueLines) {
              this.handleLevelUp(levelEvents);
            }
          });
        }
      } else {
        this.audio.playClick();
        this.openDialogue(
          [
            {
              speakerId: 'toby',
              emotion: 'VICTORY',
              text: 'Signal Node #2 is locked in and all rogue turnstiles are safe! Head back up the south stairs to Oakridge anytime.',
            },
          ],
          false
        );
      }
    }
  }

  private interactWithArcadeObject(
    id: ArcadeInteractableDef['id']
  ): void {
    this.walkTarget = null;
    this.walkMarker.setVisible(false);

    if (id === 'arcade_exit') {
      this.exitArcade(false);
      return;
    }

    if (id === 'arcade_claw') {
      this.audio.playGlitch();
      this.openDialogue(ARCADE_CLAW_DIALOGUE, false);
      return;
    }

    if (id === 'arcade_highscore') {
      this.audio.playGlitch();
      this.openDialogue(ARCADE_HIGHSCORE_DIALOGUE, false);
      return;
    }

    if (id === 'arcade_backroom_door') {
      this.audio.playClick();
      this.openDialogue(ARCADE_BACKROOM_LOCKED_DIALOGUE, false);
      return;
    }

    if (id === 'arcade_signal_node') {
      if (!this.arcadeLayer.isNodeRecovered()) {
        this.arcadeLayer.stabilizeSignalNode();
        const levelEvents = this.combat.grantBonusLoot({
          coins: 60,
          scrap: 5,
          batteryPacks: 2,
          score: 500,
          xp: 120,
        });
        const qNode = this.quests.find((q) => q.id === 'recover_arcade_node');
        if (qNode) {
          qNode.status = 'completed';
        }
        this.syncQuestsHud(true);
        this.hud.updateCombatHud(this.combat.getHudSnapshot());
        this.updateZoneBanner();
        this.syncAutoMusicTrack();
        this.audio.playDoorUnlock();
        this.hud.showToast(
          'SIGNAL NODE #1 STABILIZED! +60¢, +5 Scrap, +2 Battery Packs, +120 XP!',
          'loot'
        );
        this.openDialogue(ARCADE_BACKROOM_NODE_DIALOGUE, false);
        if (levelEvents.length > 0) {
          this.time.delayedCall(250, () => {
            if (!this.activeDialogueLines) {
              this.handleLevelUp(levelEvents);
            }
          });
        }
      } else {
        this.audio.playClick();
        this.openDialogue(
          [
            {
              speakerId: 'toby',
              emotion: 'VICTORY',
              text: 'Signal Node #1 is humming smooth and steady! Head back out to Oakridge whenever you want to gear up.',
            },
          ],
          false
        );
      }
    }
  }

  triggerInteract(): void {
    if (
      this.activeDialogueLines ||
      this.cutsceneActive ||
      this.mapTransitioning ||
      this.hud.isShopModalOpen() ||
      this.hud.isKioskModalOpen() ||
      this.hud.isCreditsOpen()
    ) {
      return;
    }

    // Frozen Arcade interior interactions
    if (this.currentMap === 'arcade') {
      if (this.nearbyArcadeObj) {
        this.interactWithArcadeObject(this.nearbyArcadeObj.id);
      }
      return;
    }

    // Subway Underpass interior interactions
    if (this.currentMap === 'subway') {
      if (this.nearbySubwayObj) {
        this.interactWithSubwayObject(this.nearbySubwayObj.id);
      }
      return;
    }

    // Relay Tower Rooftop interactions
    if (this.currentMap === 'rooftop') {
      if (this.nearbyRooftopObj) {
        if (this.nearbyRooftopObj.id === 'rooftop_exit') {
          this.exitRooftop(false);
        } else if (this.nearbyRooftopObj.id === 'rooftop_relay_dish') {
          this.audio.playClick();
          this.openDialogue(ROOFTOP_DISH_RESTORED_DIALOGUE, false);
        }
      }
      return;
    }

    // Prioritize whichever interactive target (Kiosk, NPC, or Landmark/Shop) is closest to the player
    const kioskDist = this.nearbyKiosk
      ? Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          this.nearbyKiosk.x,
          this.nearbyKiosk.y
        )
      : Infinity;
    const npcDist = this.nearbyNpc
      ? Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          this.nearbyNpc.x,
          this.nearbyNpc.y
        )
      : Infinity;
    const lmDist = this.nearbyLandmark
      ? Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          this.nearbyLandmark.x,
          this.nearbyLandmark.y
        )
      : Infinity;

    if (this.nearbyKiosk && kioskDist <= npcDist && kioskDist <= lmDist) {
      this.openKiosk(this.nearbyKiosk);
      return;
    }

    if (this.nearbyNpc && npcDist < lmDist) {
      this.talkToNpc(this.nearbyNpc);
      return;
    }

    if (!this.nearbyLandmark) return;
    const lm = this.nearbyLandmark;
    this.walkTarget = null;
    this.walkMarker.setVisible(false);

    // Dungeon entrance transitions (Scene 2: Arcade, Side Dungeon: Subway, Scene 3: Relay Tower Rooftop)
    if (lm.enterMap === 'arcade') {
      this.enterArcade(false);
      return;
    }
    if (lm.enterMap === 'subway') {
      this.enterSubway(false);
      return;
    }
    if (lm.enterMap === 'rooftop') {
      this.enterRooftop(false);
      return;
    }

    // Interactive Town Shops (Corner Store & Bike Shop)
    if (lm.shopId) {
      this.openShop(lm.shopId);
      return;
    }

    // Visiting Bakery tops up snacks & party Energy
    if (lm.id === 'lm_bakery') {
      this.combat.restockSnacksFromShop(lm.name);
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
    }

    // Complete Wi-Fi Relay Tower quest if active
    if (lm.id === 'lm_wifi_tower') {
      const towerQuest = this.quests.find((q) => q.id === 'inspect_wifi_tower');
      if (towerQuest && towerQuest.status === 'active') {
        towerQuest.status = 'completed';
        this.syncQuestsHud(true);
        this.audio.playQuestUpdate();
        this.hud.showToast('QUEST COMPLETE: Scan the Wi-Fi Relay Tower!', 'loot');
      }
    }

    if (lm.isGlitch) {
      this.audio.playGlitch();
    } else {
      this.audio.playClick();
    }

    const speakerId = speakerNameToId(lm.dialogueSpeaker);
    const lines: DialogueLine[] = lm.dialogueLines.map((text) => ({
      speakerId,
      emotion: lm.isGlitch ? 'GLITCH SCAN' : lm.subtitle,
      text,
    }));
    this.openDialogue(lines, false);
  }

  advanceDialogue(): void {
    if (!this.activeDialogueLines) return;
    // First click/press finishes typewriter immediately; second advances to next line
    if (!this.hud.isTypewriterComplete()) {
      this.hud.completeTypewriter();
      return;
    }
    this.dialogueIndex++;
    if (this.dialogueIndex < this.activeDialogueLines.length) {
      this.audio.playClick();
      const nextLine = this.activeDialogueLines[this.dialogueIndex];
      this.hud.showDialogueLine(
        nextLine,
        this.dialogueIndex,
        this.activeDialogueLines.length,
        this.cutsceneActive
      );
      this.handleCutsceneCue(nextLine.cue);
    } else if (this.cutsceneActive) {
      this.finishOpeningCutscene();
    } else {
      this.closeDialogue();
    }
  }

  private closeDialogue(): void {
    this.activeDialogueLines = null;
    this.dialogueIndex = 0;
    this.audio.playClick();
    this.hud.hideDialogue();
    this.syncNearbyPrompt();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    this.elapsedTime += dt;
    if (this.currentMap === 'oakridge') {
      this.updateAmbientEffects(dt);
    }

    if (!this.started) {
      // Gentle scenic pan around Oakridge hub behind Title screen
      this.titlePanAngle += dt * 0.22;
      const cx = 1040 + Math.cos(this.titlePanAngle) * 260;
      const cy = 860 + Math.sin(this.titlePanAngle * 0.7) * 180;
      this.cameras.main.centerOn(cx, cy);
      return;
    }

    if (this.activeDialogueLines) {
      this.hud.updateDialogueTypewriter(dt, (pitch, glitchy) =>
        this.audio.playTypewriterBlip(pitch, glitchy)
      );
    }

    const paused =
      this.cutsceneActive ||
      this.mapTransitioning ||
      this.hud.isPartyModalOpen() ||
      this.hud.isShopModalOpen() ||
      this.hud.isKioskModalOpen() ||
      this.hud.isCreditsOpen() ||
      this.hud.isLevelUpModalOpen() ||
      Boolean(this.activeDialogueLines);
    if (paused) {
      this.player.setVelocity(0, 0);
      if (!this.cutsceneActive) {
        this.setIdleAnim();
        this.setFollowersIdle();
      }
      if (this.currentMap === 'arcade') {
        this.arcadeLayer.update(dt, [], true);
      } else if (this.currentMap === 'subway') {
        this.subwayLayer.update(dt, [], true);
      } else if (this.currentMap === 'rooftop') {
        this.rooftopLayer.update(dt, [], true);
      }
      this.combat.update(dt, this.getPartyUnits(), this.activeKidId, true);
      return;
    }

    this.updatePlayerMovement(dt);
    this.updateCaterpillarFollowers();
    if (this.currentMap === 'arcade') {
      const partyPositions = [
        { x: this.player.x, y: this.player.y },
        ...this.followers.map((f) => ({ x: f.sprite.x, y: f.sprite.y })),
      ];
      this.arcadeLayer.update(dt, partyPositions, false);
    } else if (this.currentMap === 'subway') {
      const combatSnap = this.combat.getHudSnapshot();
      const partyForSubway = this.getPartyUnits().map((u) => {
        const m = combatSnap.party.find((p) => p.id === u.id);
        return {
          id: u.id,
          x: u.sprite.x,
          y: u.sprite.y,
          isLeader: u.isLeader,
          ko: m ? m.ko : false,
        };
      });
      this.subwayLayer.update(dt, partyForSubway, false);
    } else if (this.currentMap === 'rooftop') {
      const combatSnap = this.combat.getHudSnapshot();
      const partyForBoss = this.getPartyUnits().map((u) => {
        const m = combatSnap.party.find((p) => p.id === u.id);
        return {
          id: u.id,
          x: u.sprite.x,
          y: u.sprite.y,
          ko: m ? m.ko : false,
        };
      });
      this.rooftopLayer.update(dt, partyForBoss, false);
    }
    this.combat.update(dt, this.getPartyUnits(), this.activeKidId, false);
    this.updateZoneBanner();
    this.syncAutoMusicTrack();
    this.updateNearbyLandmark();
    if (this.currentMap === 'oakridge') {
      this.updateQuestProgress();
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.hud.updateCombatHud(this.combat.getHudSnapshot());
      if (this.currentMap === 'rooftop') {
        this.hud.updateBossHud(this.rooftopLayer.getHudSnapshot());
      }
    }
  }

  private updatePlayerMovement(dt: number): void {
    let vx = 0;
    let vy = 0;

    if (this.cursors?.left.isDown || this.keyA?.isDown) vx -= 1;
    if (this.cursors?.right.isDown || this.keyD?.isDown) vx += 1;
    if (this.cursors?.up.isDown || this.keyW?.isDown) vy -= 1;
    if (this.cursors?.down.isDown || this.keyS?.isDown) vy += 1;

    // Hardware gamepad support
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads?.[0];
    if (pad) {
      if (Math.abs(pad.axes[0]) > 0.25) vx += pad.axes[0];
      if (Math.abs(pad.axes[1]) > 0.25) vy += pad.axes[1];
      if (pad.buttons[14]?.pressed) vx -= 1;
      if (pad.buttons[15]?.pressed) vx += 1;
      if (pad.buttons[12]?.pressed) vy -= 1;
      if (pad.buttons[13]?.pressed) vy += 1;
    }

    if (vx !== 0 || vy !== 0) {
      // Manual keyboard/pad input cancels click-to-walk target
      this.walkTarget = null;
      this.walkMarker.setVisible(false);
    } else if (this.walkTarget) {
      const dx = this.walkTarget.x - this.player.x;
      const dy = this.walkTarget.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 10) {
        this.walkTarget = null;
        this.walkMarker.setVisible(false);
      } else {
        vx = dx / dist;
        vy = dy / dist;
        this.walkMarker.setScale(0.95 + Math.sin(this.elapsedTime * 8) * 0.15);
      }
    }

    // Reflex stat gives a subtle authentic speed feel (Sam feels zippiest!)
    const reflex = this.combat
      ? this.combat.getKidReflex(this.activeKidId)
      : PARTY_BY_ID[this.activeKidId].stats.reflex;
    const speed = 185 + Math.min(reflex, 60) * 2.0;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      const nx = vx / len;
      const ny = vy / len;
      this.player.setVelocity(nx * speed, ny * speed);
      this.isMoving = true;

      if (Math.abs(nx) > Math.abs(ny)) {
        this.facing = nx < 0 ? 'left' : 'right';
      } else {
        this.facing = ny < 0 ? 'up' : 'down';
      }
      this.player.anims.play(`${this.activeKidId}_walk_${this.facing}`, true);
      this.audio.playStep();
    } else {
      this.player.setVelocity(0, 0);
      this.setIdleAnim();
    }

    // Keep shadow & Y-depth synced
    this.playerShadow.setPosition(this.player.x, this.player.y + 2);
    this.playerShadow.setDepth(this.player.y - 2);
    this.player.setDepth(this.player.y);

    void dt;
  }

  private updateCaterpillarFollowers(): void {
    const movedDx = this.player.x - this.lastLeaderX;
    const movedDy = this.player.y - this.lastLeaderY;
    const movedDist = Math.hypot(movedDx, movedDy);

    // Record breadcrumb whenever the leader actually advances in world space
    if (movedDist > 0.5) {
      this.totalTrailDist += movedDist;
      this.pathHistory.push({
        x: this.player.x,
        y: this.player.y,
        facing: this.facing,
        dist: this.totalTrailDist,
      });
      this.lastLeaderX = this.player.x;
      this.lastLeaderY = this.player.y;

      // Trim ancient breadcrumbs beyond the full 5-kid line + buffer
      const maxKeepDist = FOLLOWER_SPACING * 5 + 80;
      while (
        this.pathHistory.length > 2 &&
        this.totalTrailDist - this.pathHistory[1].dist > maxKeepDist
      ) {
        this.pathHistory.shift();
      }
    }

    // Advance each follower along the recorded breadcrumb trail
    for (let i = 0; i < this.followers.length; i++) {
      const f = this.followers[i];
      const targetDist = this.totalTrailDist - (i + 1) * FOLLOWER_SPACING;
      const sample = this.sampleTrailAt(targetDist);

      const dx = sample.x - f.sprite.x;
      const dy = sample.y - f.sprite.y;
      const stepDist = Math.hypot(dx, dy);

      if (stepDist > 0.45) {
        f.sprite.setPosition(sample.x, sample.y);
        f.shadow.setPosition(sample.x, sample.y + 2);
        f.shadow.setDepth(sample.y - 2);
        f.sprite.setDepth(sample.y);

        if (Math.abs(dx) > Math.abs(dy)) {
          f.facing = dx < 0 ? 'left' : 'right';
        } else {
          f.facing = dy < 0 ? 'up' : 'down';
        }
        f.moving = true;
        f.sprite.anims.play(`${f.kidId}_walk_${f.facing}`, true);
      } else {
        if (f.moving) {
          f.moving = false;
          f.sprite.anims.play(`${f.kidId}_idle_${f.facing}`, true);
        }
        f.shadow.setPosition(f.sprite.x, f.sprite.y + 2);
        f.shadow.setDepth(f.sprite.y - 2);
        f.sprite.setDepth(f.sprite.y);
      }
    }
  }

  private setFollowersIdle(): void {
    for (const f of this.followers) {
      if (f.moving) {
        f.moving = false;
        f.sprite.anims.play(`${f.kidId}_idle_${f.facing}`, true);
      }
    }
  }

  private setIdleAnim(): void {
    this.isMoving = false;
    this.player.anims.play(`${this.activeKidId}_idle_${this.facing}`, true);
  }

  private updateZoneBanner(): void {
    const px = this.player.x;
    const py = this.player.y;
    let foundLabel = 'OAKRIDGE SUBURBIA';
    let isGlitch = false;

    if (this.currentMap === 'arcade') {
      const inBackRoom = py < 330;
      foundLabel = inBackRoom
        ? 'THE FROZEN ARCADE — BACK ROOM'
        : 'THE FROZEN ARCADE — MAIN FLOOR';
      isGlitch = !this.arcadeLayer.isNodeRecovered();
    } else if (this.currentMap === 'subway') {
      const inChamber = py < 320;
      foundLabel = inChamber
        ? 'SUBWAY UNDERPASS — SIGNAL CHAMBER'
        : 'SUBWAY UNDERPASS — METRO PLATFORM';
      isGlitch = !this.subwayLayer.isNodeRecovered();
    } else if (this.currentMap === 'rooftop') {
      foundLabel = this.rooftopLayer.isBossDefeated()
        ? 'RELAY TOWER ROOFTOP — SIGNAL RESTORED'
        : 'THE RELAY TOWER ROOFTOP — BOSS ARENA';
      isGlitch = !this.rooftopLayer.isBossDefeated();
    } else {
      for (const region of ZONE_REGIONS) {
        if (
          px >= region.x &&
          px <= region.x + region.w &&
          py >= region.y &&
          py <= region.y + region.h
        ) {
          foundLabel = region.label;
          isGlitch = Boolean(region.isGlitch);
          break;
        }
      }
    }

    if (foundLabel !== this.currentZoneLabel || isGlitch !== this.currentZoneGlitch) {
      if (isGlitch && !this.currentZoneGlitch && this.started) {
        this.audio.playGlitch();
      }
      this.currentZoneLabel = foundLabel;
      this.currentZoneGlitch = isGlitch;
      this.hud.setZone(foundLabel, isGlitch);
    }
  }

  private syncNearbyPrompt(): void {
    if (this.currentMap === 'arcade') {
      if (this.nearbyArcadeObj) {
        this.hud.setNearbyPrompt(
          this.nearbyArcadeObj.prompt,
          Boolean(this.nearbyArcadeObj.isGlitch)
        );
      } else {
        this.hud.setNearbyPrompt(null, false);
      }
      return;
    }

    if (this.currentMap === 'subway') {
      if (this.nearbySubwayObj) {
        this.hud.setNearbyPrompt(
          this.nearbySubwayObj.prompt,
          Boolean(this.nearbySubwayObj.isGlitch)
        );
      } else {
        this.hud.setNearbyPrompt(null, false);
      }
      return;
    }

    if (this.currentMap === 'rooftop') {
      if (this.nearbyRooftopObj) {
        this.hud.setNearbyPrompt(this.nearbyRooftopObj.prompt, false);
      } else {
        this.hud.setNearbyPrompt(null, false);
      }
      return;
    }

    const kioskDist = this.nearbyKiosk
      ? Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          this.nearbyKiosk.x,
          this.nearbyKiosk.y
        )
      : Infinity;
    const npcDist = this.nearbyNpc
      ? Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          this.nearbyNpc.x,
          this.nearbyNpc.y
        )
      : Infinity;
    const lmDist = this.nearbyLandmark
      ? Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          this.nearbyLandmark.x,
          this.nearbyLandmark.y
        )
      : Infinity;

    if (this.nearbyKiosk && kioskDist <= npcDist && kioskDist <= lmDist) {
      this.hud.setNearbyPrompt(
        `Use ${this.nearbyKiosk.name} (Save / Charge)`,
        false
      );
    } else if (this.nearbyNpc && npcDist < lmDist) {
      this.hud.setNearbyPrompt(this.nearbyNpc.inspectPrompt, false);
    } else if (this.nearbyLandmark) {
      this.hud.setNearbyPrompt(
        this.nearbyLandmark.inspectPrompt,
        Boolean(this.nearbyLandmark.isGlitch)
      );
    } else {
      this.hud.setNearbyPrompt(null, false);
    }
  }

  private updateNearbyLandmark(): void {
    if (this.currentMap === 'arcade') {
      const nextArcade = this.arcadeLayer.getNearbyInteractable(
        this.player.x,
        this.player.y
      );
      if (nextArcade !== this.nearbyArcadeObj) {
        this.nearbyArcadeObj = nextArcade;
        this.syncNearbyPrompt();
      }
      return;
    }

    if (this.currentMap === 'subway') {
      const nextSubway = this.subwayLayer.getNearbyInteractable(
        this.player.x,
        this.player.y
      );
      if (nextSubway !== this.nearbySubwayObj) {
        this.nearbySubwayObj = nextSubway;
        this.syncNearbyPrompt();
      }
      return;
    }

    if (this.currentMap === 'rooftop') {
      const nextRoof = this.rooftopLayer.getNearbyInteractable(
        this.player.x,
        this.player.y
      );
      if (nextRoof !== this.nearbyRooftopObj) {
        this.nearbyRooftopObj = nextRoof;
        this.syncNearbyPrompt();
      }
      return;
    }

    let closestKiosk: PayphoneKioskDef | null = null;
    let bestKioskDist = Infinity;
    for (const k of this.kiosks) {
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        k.def.x,
        k.def.y
      );
      if (d <= k.def.radius && d < bestKioskDist) {
        bestKioskDist = d;
        closestKiosk = k.def;
      }
    }

    let closestNpc: WorldNpcDef | null = null;
    let bestNpcDist = Infinity;
    for (const npc of this.npcs) {
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        npc.def.x,
        npc.def.y
      );
      if (d <= npc.def.radius && d < bestNpcDist) {
        bestNpcDist = d;
        closestNpc = npc.def;
      }
    }

    let closestLm: LandmarkZone | null = null;
    let bestLmDist = Infinity;
    for (const lm of LANDMARKS) {
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        lm.x,
        lm.y
      );
      if (d <= lm.radius && d < bestLmDist) {
        bestLmDist = d;
        closestLm = lm;
      }
    }

    if (
      closestKiosk !== this.nearbyKiosk ||
      closestNpc !== this.nearbyNpc ||
      closestLm !== this.nearbyLandmark
    ) {
      this.nearbyKiosk = closestKiosk;
      this.nearbyNpc = closestNpc;
      this.nearbyLandmark = closestLm;
      this.syncNearbyPrompt();
    }
  }

  private updateQuestProgress(): void {
    const px = this.player.x;
    const py = this.player.y;

    // Quest 1: "Investigate the Oakridge Park" -> completes upon entering Central Park / Park Glitch Zone
    const qPark = this.quests.find((q) => q.id === 'investigate_park');
    if (qPark && qPark.status === 'active') {
      const inPark =
        px >= CENTRAL_PARK.x - 12 &&
        px <= CENTRAL_PARK.x + CENTRAL_PARK.w + 12 &&
        py >= CENTRAL_PARK.y - 12 &&
        py <= CENTRAL_PARK.y + CENTRAL_PARK.h + 12;
      if (inPark) {
        qPark.status = 'completed';
        const qClear = this.quests.find((q) => q.id === 'clear_park_glitch');
        if (qClear && qClear.status === 'locked') {
          qClear.status = 'active';
        }
        this.syncQuestsHud(true);
        this.audio.playQuestUpdate();
        this.hud.showToast(
          'QUEST COMPLETE: Investigate the Oakridge Park!',
          'loot'
        );
      }
    }

    // Quest 2: "Clear the Park Glitch Zone" -> tracks 4 Park Glitch anomalies
    const qClear = this.quests.find((q) => q.id === 'clear_park_glitch');
    if (qClear && qClear.status === 'active' && this.combat) {
      const enemies = this.combat.getEnemiesSnapshot();
      const defeatedPark = PARK_GLITCH_ENEMY_IDS.filter((id) => {
        const e = enemies.find((en) => en.id === id);
        return e && !e.alive;
      }).length;
      if (defeatedPark !== (qClear.progress ?? 0)) {
        qClear.progress = defeatedPark;
        qClear.detail = `Defeat the glitch anomalies in Central Park (${defeatedPark}/4).`;
        if (defeatedPark >= 4) {
          qClear.status = 'completed';
          const qTower = this.quests.find((q) => q.id === 'inspect_wifi_tower');
          if (qTower && qTower.status === 'locked') {
            qTower.status = 'active';
          }
          this.audio.playQuestUpdate();
          this.hud.showToast('QUEST COMPLETE: Park Glitch Zone Cleared!', 'loot');
        }
        this.syncQuestsHud(true);
      }
    }

    // Side Quest: Collect Benny's 3 Lost Signal Relays around Central Park
    if (this.parkQuestStage === 'collecting') {
      for (const r of this.parkRelays) {
        if (r.collected) continue;
        const d = Phaser.Math.Distance.Between(px, py, r.def.x, r.def.y);
        if (d <= 36) {
          r.collected = true;
          r.ring.setVisible(false);
          r.core.setVisible(false);
          r.tag.setVisible(false);
          this.audio.playPurchase();

          const found = this.parkRelays.filter((item) => item.collected).length;
          const total = PARK_LOST_RELAYS.length;

          const floatTxt = this.add
            .text(r.def.x, r.def.y - 18, `+1 RELAY (${found}/${total})`, {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '10px',
              fontStyle: 'bold',
              color: '#67e8f9',
              stroke: '#0f172a',
              strokeThickness: 3,
            })
            .setOrigin(0.5, 0.5)
            .setDepth(3700);
          this.tweens.add({
            targets: floatTxt,
            y: r.def.y - 48,
            alpha: 0,
            duration: 820,
            ease: 'Cubic.easeOut',
            onComplete: () => floatTxt.destroy(),
          });

          const qSide = this.quests.find((q) => q.id === 'park_pond_quest');
          if (qSide) {
            qSide.progress = found;
            qSide.goal = total;
            if (found >= total) {
              this.parkQuestStage = 'ready_to_turn_in';
              qSide.detail =
                'Return all 3 Lost Signal Relays to Benny by the Central Park bench!';
              this.updateNpcBubbleTag(
                'npc_park_kid',
                'You found them!',
                '#fde047',
                0xfacc15
              );
              this.audio.playQuestUpdate();
              this.hud.showToast(
                'All 3 Signal Relays found! Return to Benny in Central Park!',
                'loot'
              );
            } else {
              qSide.detail = `Collect Benny's Lost Signal Relays around Central Park (${found}/${total}).`;
              this.hud.showToast(
                `Found ${r.def.label}! (${found}/${total} relays)`,
                'info'
              );
            }
          }
          this.syncQuestsHud(true);
        }
      }
    }
  }

  private updateAmbientEffects(dt: number): void {
    // Glitch Zone static sparks (quiet down once Wi-Fi tower is restored)
    if (!this.adultsUnfrozen) {
      for (const sp of this.glitchSparks) {
        sp.timer -= dt;
        if (sp.timer <= 0) {
          sp.timer = sp.period;
          const angle = Math.random() * Math.PI * 2;
          const r = Math.random() * sp.radius;
          sp.rect.setPosition(
            sp.baseX + Math.cos(angle) * r,
            sp.baseY + Math.sin(angle) * r * 0.65
          );
          sp.rect.setAlpha(Math.random() > 0.3 ? 0.72 : 0.0);
          sp.rect.setFillStyle(Math.random() > 0.5 ? 0x22d3ee : 0xf43f5e);
        }
      }
    }

    // Payphone / Charging Station kiosk LED pulse
    for (let i = 0; i < this.kiosks.length; i++) {
      const k = this.kiosks[i];
      const pulse = 0.55 + Math.sin(this.elapsedTime * 4.2 + i * 1.4) * 0.45;
      k.led.setAlpha(pulse);
      k.ring.setScale(0.95 + pulse * 0.14);
    }

    // Park Side Quest Lost Signal Relays bobbing & Pond Fountain sparkle
    if (this.parkQuestStage === 'collecting') {
      for (const r of this.parkRelays) {
        if (r.collected) continue;
        r.phase += dt * 4.5;
        const bob = Math.sin(r.phase) * 3;
        r.core.setY(r.def.y - 2 + bob);
        r.tag.setY(r.def.y - 22 + bob);
        r.ring.setScale(0.9 + Math.sin(r.phase) * 0.18);
      }
    } else if (this.parkQuestStage === 'completed') {
      if (this.parkFountainRing && this.parkFountainJet) {
        const s = 0.85 + Math.sin(this.elapsedTime * 5.2) * 0.25;
        this.parkFountainRing.setScale(s);
        this.parkFountainJet.setScale(
          0.9 + Math.sin(this.elapsedTime * 8) * 0.14,
          0.85 + Math.cos(this.elapsedTime * 8) * 0.22
        );
      }
    }

    // Neighborhood NPCs: frozen static jitter before Epilogue, calm cheerful bob for side-quest kids & unfrozen adults!
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const bobY = Math.sin(this.elapsedTime * 3 + i) * 2.2;
      npc.bubbleText.setY(npc.baseY - 76 + bobY);
      npc.bubbleBg.setY(bobY);

      if (this.adultsUnfrozen || npc.def.isSideQuestNpc) {
        npc.sprite.setPosition(npc.baseX, npc.baseY);
        continue;
      }

      const glitchPulse = Math.sin(this.elapsedTime * 15 + i * 2.1);
      const jitterX = glitchPulse > 0.88 ? (Math.random() - 0.5) * 2.5 : 0;
      npc.sprite.setPosition(npc.baseX + jitterX, npc.baseY);

      npc.glitchRects.forEach((r, rIdx) => {
        const phase = Math.sin(this.elapsedTime * 9 + rIdx * 2.3 + i);
        r.setAlpha(phase > 0.35 ? 0.65 : 0.08);
        r.setX(npc.baseX + Math.sin(this.elapsedTime * 19 + rIdx) * 6);
      });

      if (npc.laserDot && npc.laserBeam) {
        const blinkOn = Math.sin(this.elapsedTime * 10) > -0.15;
        npc.laserDot.setAlpha(blinkOn ? 0.98 : 0.14);
        npc.laserBeam.setAlpha(blinkOn ? 0.34 : 0.03);
      }
    }

    // Glitch Zone pulse rings
    this.glitchRings.forEach((ring, idx) => {
      const wave = 0.85 + Math.sin(this.elapsedTime * 3.4 + idx * 1.7) * 0.22;
      ring.setScale(wave);
      ring.setAlpha(0.28 + Math.sin(this.elapsedTime * 7 + idx) * 0.16);
    });

    // Wi-Fi tower flickering beacon (turns bright steady emerald once The 404 Golem is defeated!)
    if (this.towerBeacon) {
      if (this.rooftopLayer?.isBossDefeated()) {
        this.towerBeacon.setFillStyle(0x34d399);
        this.towerBeacon.setAlpha(0.78 + Math.sin(this.elapsedTime * 4) * 0.22);
      } else {
        const flick = Math.sin(this.elapsedTime * 11) > -0.3;
        this.towerBeacon.setAlpha(flick ? 0.92 : 0.22);
        this.towerBeacon.setFillStyle(
          Math.sin(this.elapsedTime * 5) > 0 ? 0x22d3ee : 0xf43f5e
        );
      }
    }

    // Pond ripples
    this.waterRipples.forEach((r, idx) => {
      r.setAlpha(0.25 + (Math.sin(this.elapsedTime * 2.5 + idx) + 1) * 0.25);
    });
  }

  // Deterministic simulation step for playtesting
  simStep(seconds: number): void {
    const steps = Math.max(1, Math.round(seconds * 60));
    const dtMs = (seconds * 1000) / steps;
    for (let i = 0; i < steps; i++) {
      this.update(this.elapsedTime * 1000, dtMs);
      this.physics.world.update(this.elapsedTime * 1000, dtMs);
    }
  }

  getStateSnapshot(): GameStateSnapshot {
    const enemies = this.combat ? this.combat.getEnemiesSnapshot() : [];
    const engagedEnemies = enemies.filter((e) => e.alive && e.engaged).length;
    const activeQuest =
      (this.currentMap === 'arcade'
        ? this.quests.find(
            (q) =>
              q.status === 'active' &&
              (q.id === 'open_arcade_backroom' ||
                q.id === 'recover_arcade_node' ||
                q.id === 'investigate_arcade')
          )
        : this.currentMap === 'subway'
        ? this.quests.find(
            (q) => q.status === 'active' && q.id === 'investigate_subway'
          )
        : this.currentMap === 'rooftop'
        ? this.quests.find(
            (q) =>
              q.status === 'active' &&
              (q.id === 'defeat_404_golem' || q.id === 'inspect_wifi_tower')
          )
        : undefined) ?? this.quests.find((q) => q.status === 'active');
    return {
      screen: this.started ? 'playing' : 'title',
      score: this.combat ? this.combat.getScore() : 0,
      lives: this.combat ? this.combat.getStandingLives() : 5,
      coins: this.combat ? this.combat.getCoins() : 25,
      pocketChange: this.combat ? this.combat.getCoins() : 25,
      snacks: this.combat ? this.combat.getSnacks() : 5,
      juiceBoxes: this.combat ? this.combat.getSnacks() : 5,
      batteryPacks: this.combat ? this.combat.getBatteryPacks() : 3,
      energyBars: this.combat ? this.combat.getEnergyBars() : 1,
      cocoaThermoses: this.combat ? this.combat.getCocoaThermoses() : 0,
      scrapParts: this.combat ? this.combat.getScrapParts() : 2,
      gearTiers: this.combat
        ? this.combat.getGearTiers()
        : createInitialGearTiers(),
      familyDiscountPct: this.combat ? this.combat.getFamilyDiscountPct() : 10,
      lootDropsCount: this.combat ? this.combat.getLootDropsCount() : 0,
      inCombat: this.combat ? this.combat.isInCombat() : false,
      engagedEnemies,
      defeatedEnemies: this.combat ? this.combat.getDefeatedCount() : 0,
      activeKid: this.activeKidId,
      partyOrder: [...this.partyOrder],
      currentMap: this.currentMap,
      zone: this.currentZoneLabel,
      arcadePuzzleSolved: this.arcadeLayer
        ? this.arcadeLayer.isPuzzleSolved()
        : false,
      arcadeSwitchesLit: this.arcadeLayer
        ? this.arcadeLayer.getSwitchesLitCount()
        : 0,
      arcadeTokensCollected: this.arcadeLayer
        ? this.arcadeLayer.getTokensCollected()
        : 0,
      arcadeNodeRecovered: this.arcadeLayer
        ? this.arcadeLayer.isNodeRecovered()
        : false,
      subwayNodeRecovered: this.subwayLayer
        ? this.subwayLayer.isNodeRecovered()
        : false,
      subwayPickupsCollected: this.subwayLayer
        ? this.subwayLayer.getPickupsCollected()
        : 0,
      subwayTurnstileHits: this.subwayLayer
        ? this.subwayLayer.getTurnstileHits()
        : 0,
      parkQuestStage: this.parkQuestStage,
      parkRelaysCollected: this.parkRelays.filter((r) => r.collected).length,
      rooftopBossPhase: this.rooftopLayer ? this.rooftopLayer.getPhase() : 0,
      rooftopBossHp: this.rooftopLayer ? this.rooftopLayer.getBossHp() : 0,
      rooftopBossMaxHp: this.rooftopLayer
        ? this.rooftopLayer.getBossMaxHp()
        : 600,
      rooftopBossShield: this.rooftopLayer
        ? this.rooftopLayer.getBossShield()
        : 0,
      rooftopBossShieldBroken: this.rooftopLayer
        ? this.rooftopLayer.isShieldBroken()
        : false,
      rooftopAntennaNodesAlive: this.rooftopLayer
        ? this.rooftopLayer.getLivingNodesCount()
        : 0,
      rooftopBossDefeated: this.rooftopLayer
        ? this.rooftopLayer.isBossDefeated()
        : false,
      partyModalOpen: this.hud ? this.hud.isPartyModalOpen() : false,
      shopOpen: this.hud ? this.hud.getActiveShop() : null,
      kioskOpen: this.hud ? this.hud.isKioskModalOpen() : false,
      levelUpOpen: this.hud ? this.hud.isLevelUpModalOpen() : false,
      dialogueOpen: Boolean(this.activeDialogueLines),
      cutsceneActive: this.cutsceneActive,
      epilogueCompleted: this.epilogueCompleted,
      creditsOpen: this.hud ? this.hud.isCreditsOpen() : false,
      hasSaveData: Boolean(this.cachedSaveSummary),
      activeQuestTitle: activeQuest ? activeQuest.title : null,
      quests: this.quests.map((q) => ({ ...q })),
      muted: this.audio ? this.audio.isMuted() : false,
      musicMode: this.audio ? this.audio.getMusicMode() : 'auto',
      currentMusicTrack: this.audio ? this.audio.getActiveTrack() : 'calm_town',
      party: this.combat ? this.combat.getPartyProgressionSnapshot() : [],
      player: {
        x: Math.round(this.player?.x ?? PLAYER_SPAWN.x),
        y: Math.round(this.player?.y ?? PLAYER_SPAWN.y),
        facing: this.facing,
        moving: this.isMoving,
      },
      followers: this.followers.map((f) => ({
        id: f.kidId,
        x: Math.round(f.sprite.x),
        y: Math.round(f.sprite.y),
        facing: f.facing,
        moving: f.moving,
      })),
      enemies,
    };
  }
}
