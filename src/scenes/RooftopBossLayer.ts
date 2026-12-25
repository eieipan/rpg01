import Phaser from 'phaser';
import { GameAudio } from '../audio';
import {
  ANTENNA_NODE_DEFS,
  BOSS_HOME_POS,
  ROOFTOP_DECK,
  ROOFTOP_HEIGHT,
  ROOFTOP_INTERACTABLES,
  ROOFTOP_RELAY_DISH_POS,
  ROOFTOP_SOLIDS,
  ROOFTOP_WIDTH,
  RooftopInteractableDef,
} from '../data/rooftopMap';
import { BossHudSnapshot, KidId, StatusEffectId } from '../types';

export interface BossTargetProxy {
  id: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  isAntennaNode: boolean;
  grit: number;
  gritDebuffed: boolean;
  distracted: boolean;
}

export interface BossDamageHitParty {
  kidId: KidId;
  damage: number;
  sourceX: number;
  sourceY: number;
  inflictStatus?: StatusEffectId;
  statusDuration?: number;
  color: number;
  isBeam?: boolean;
}

export interface RooftopLayerCallbacks {
  onPhase2Triggered: () => void;
  onBossDefeated: () => void;
  onBossToast: (msg: string, tone?: 'info' | 'combat' | 'loot' | 'warn') => void;
  onBossDamageParty: (hit: BossDamageHitParty) => void;
  onDishClicked: () => void;
}

interface AntennaNodeRuntime {
  id: string;
  label: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  ring: Phaser.GameObjects.Arc;
  barsGfx: Phaser.GameObjects.Graphics;
  tagText: Phaser.GameObjects.Text;
  flashTimer: number;
  bobPhase: number;
}

interface TelegraphHazard {
  x: number;
  y: number;
  radius: number;
  elapsed: number;
  duration: number;
  damage: number;
  ring: Phaser.GameObjects.Arc;
  fill: Phaser.GameObjects.Arc;
  inflictStatus?: StatusEffectId;
}

interface RooftopSpark {
  rect: Phaser.GameObjects.Rectangle;
  baseX: number;
  baseY: number;
  radius: number;
  timer: number;
  period: number;
}

const BOSS_MAX_HP = 600;
const BOSS_PHASE2_HP_THRESHOLD = Math.round(BOSS_MAX_HP * 0.55); // 330 HP
const BOSS_MAX_SHIELD = 100;
const BOSS_SCALE = 0.38;

export class RooftopBossLayer {
  private scene: Phaser.Scene;
  private audio: GameAudio;
  private solids: Phaser.Physics.Arcade.StaticGroup;
  private callbacks: RooftopLayerCallbacks;

  private objects: Phaser.GameObjects.GameObject[] = [];
  private nodes: AntennaNodeRuntime[] = [];
  private hazards: TelegraphHazard[] = [];
  private sparks: RooftopSpark[] = [];
  private signalWaves: Phaser.GameObjects.Arc[] = [];

  private dishSprite!: Phaser.GameObjects.Image;
  private dishBeacon!: Phaser.GameObjects.Arc;
  private bossSprite!: Phaser.GameObjects.Sprite;
  private bossShadow!: Phaser.GameObjects.Ellipse;
  private bossShieldRing!: Phaser.GameObjects.Arc;
  private bossShieldInner!: Phaser.GameObjects.Arc;
  private bossShieldGfx!: Phaser.GameObjects.Graphics;
  private tetherGfx!: Phaser.GameObjects.Graphics;
  private bossNameTag!: Phaser.GameObjects.Text;
  private exitLabel!: Phaser.GameObjects.Text;
  private exitPadRect!: Phaser.GameObjects.Rectangle;

  private visible = false;
  private fightActive = false;
  private phase: 1 | 2 = 1;
  private bossHp = BOSS_MAX_HP;
  private bossShield = BOSS_MAX_SHIELD;
  private shieldWeakenedTimer = 0;
  private distractedTimer = 0;
  private bossFlashTimer = 0;
  private bossDefeated = false;
  private towerPoweredOn = false;

  private boltTimer = 2.0;
  private hazardTimer = 3.4;
  private shockwaveTimer = 5.5;
  private elapsed = 0;
  private isTouch = false;

  constructor(
    scene: Phaser.Scene,
    audio: GameAudio,
    solids: Phaser.Physics.Arcade.StaticGroup,
    callbacks: RooftopLayerCallbacks
  ) {
    this.scene = scene;
    this.audio = audio;
    this.solids = solids;
    this.callbacks = callbacks;
    this.isTouch =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches;

    this.ensureRooftopGroundTexture();
    this.buildArenaAndProps();
    this.buildBossAndNodes();
    this.buildAmbientSparks();
    this.setVisible(false);
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  private ensureRooftopGroundTexture(): void {
    if (this.scene.textures.exists('rooftop_ground')) return;
    const tex = this.scene.textures.createCanvas(
      'rooftop_ground',
      ROOFTOP_WIDTH,
      ROOFTOP_HEIGHT
    );
    if (!tex) return;
    const ctx = tex.getContext();

    // 1. Deep twilight rooftop sky backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, ROOFTOP_HEIGHT);
    skyGrad.addColorStop(0, '#070b1e');
    skyGrad.addColorStop(0.5, '#0f172a');
    skyGrad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, ROOFTOP_WIDTH, ROOFTOP_HEIGHT);

    // Subtle stars & distant Oakridge twilight skyline silhouettes
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 293 + 37) % ROOFTOP_WIDTH);
      const sy = ((i * 157 + 19) % ROOFTOP_HEIGHT);
      const sz = i % 4 === 0 ? 3 : 2;
      ctx.fillStyle = i % 5 === 0 ? '#67e8f9' : '#e2e8f0';
      ctx.globalAlpha = 0.28 + (i % 4) * 0.14;
      ctx.fillRect(sx, sy, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Distant silhouetted suburban skyline below horizon around sides
    ctx.fillStyle = '#090f24';
    for (let x = 0; x < ROOFTOP_WIDTH; x += 64) {
      const h = 38 + ((x * 13) % 52);
      ctx.fillRect(x, 120 - h, 56, h + 16);
      // Warm distant suburban windows
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.fillRect(x + 12, 120 - h + 12, 6, 6);
      ctx.fillRect(x + 28, 120 - h + 12, 6, 6);
      ctx.fillStyle = '#090f24';
    }

    // 2. Raised rooftop concrete drop-shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(
      ROOFTOP_DECK.x - 10,
      ROOFTOP_DECK.y - 6,
      ROOFTOP_DECK.w + 20,
      ROOFTOP_DECK.h + 26
    );

    // 3. Industrial rooftop concrete deck
    ctx.fillStyle = '#334155';
    ctx.fillRect(ROOFTOP_DECK.x, ROOFTOP_DECK.y, ROOFTOP_DECK.w, ROOFTOP_DECK.h);

    // Concrete slab grid & subtle weathering
    for (let y = ROOFTOP_DECK.y; y < ROOFTOP_DECK.y + ROOFTOP_DECK.h; y += 48) {
      for (let x = ROOFTOP_DECK.x; x < ROOFTOP_DECK.x + ROOFTOP_DECK.w; x += 48) {
        const hash = ((x * 2654435761) ^ (y * 2246822519)) >>> 0;
        if (hash % 4 === 0) {
          ctx.fillStyle = '#3b495e';
          ctx.fillRect(x + 1, y + 1, 46, 46);
        } else if (hash % 7 === 0) {
          ctx.fillStyle = '#2d3a4d';
          ctx.fillRect(x + 1, y + 1, 46, 46);
        }
      }
    }
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 2;
    for (let x = ROOFTOP_DECK.x; x <= ROOFTOP_DECK.x + ROOFTOP_DECK.w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, ROOFTOP_DECK.y);
      ctx.lineTo(x, ROOFTOP_DECK.y + ROOFTOP_DECK.h);
      ctx.stroke();
    }
    for (let y = ROOFTOP_DECK.y; y <= ROOFTOP_DECK.y + ROOFTOP_DECK.h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(ROOFTOP_DECK.x, y);
      ctx.lineTo(ROOFTOP_DECK.x + ROOFTOP_DECK.w, y);
      ctx.stroke();
    }

    // 4. Central circular steel relay platform pad beneath The 404 Golem
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 10, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 10, 96, 0, Math.PI * 2);
    ctx.stroke();

    // Heavy braided power cables from Relay Dish -> Boss Pad -> 3 Antenna Node Sockets
    const drawCable = (x1: number, y1: number, x2: number, y2: number, color: string) => {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    drawCable(ROOFTOP_RELAY_DISH_POS.x - 16, ROOFTOP_RELAY_DISH_POS.y + 8, BOSS_HOME_POS.x - 16, BOSS_HOME_POS.y - 30, '#22d3ee');
    drawCable(ROOFTOP_RELAY_DISH_POS.x + 16, ROOFTOP_RELAY_DISH_POS.y + 8, BOSS_HOME_POS.x + 16, BOSS_HOME_POS.y - 30, '#f43f5e');

    for (const node of ANTENNA_NODE_DEFS) {
      drawCable(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 8, node.x, node.y, '#38bdf8');
      // Socket pad beneath each Antenna Node
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(node.x, node.y, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // 5. Yellow/black hazard perimeter border inside railings
    const stripeSize = 18;
    for (let x = ROOFTOP_DECK.x; x < ROOFTOP_DECK.x + ROOFTOP_DECK.w; x += stripeSize) {
      ctx.fillStyle = ((x / stripeSize) | 0) % 2 === 0 ? '#facc15' : '#1e293b';
      ctx.fillRect(x, ROOFTOP_DECK.y + 2, Math.min(stripeSize, ROOFTOP_DECK.x + ROOFTOP_DECK.w - x), 6);
      ctx.fillRect(x, ROOFTOP_DECK.y + ROOFTOP_DECK.h - 8, Math.min(stripeSize, ROOFTOP_DECK.x + ROOFTOP_DECK.w - x), 6);
    }

    // 6. Steel rooftop safety railings around all 4 edges
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 6;
    ctx.strokeRect(
      ROOFTOP_DECK.x - 4,
      ROOFTOP_DECK.y - 4,
      ROOFTOP_DECK.w + 8,
      ROOFTOP_DECK.h + 8
    );
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      ROOFTOP_DECK.x - 7,
      ROOFTOP_DECK.y - 7,
      ROOFTOP_DECK.w + 14,
      ROOFTOP_DECK.h + 14
    );
    // Railing posts
    ctx.fillStyle = '#cbd5e1';
    for (let x = ROOFTOP_DECK.x; x <= ROOFTOP_DECK.x + ROOFTOP_DECK.w; x += 64) {
      ctx.fillRect(x - 4, ROOFTOP_DECK.y - 8, 8, 12);
      ctx.fillRect(x - 4, ROOFTOP_DECK.y + ROOFTOP_DECK.h - 4, 8, 12);
    }
    for (let y = ROOFTOP_DECK.y; y <= ROOFTOP_DECK.y + ROOFTOP_DECK.h; y += 64) {
      ctx.fillRect(ROOFTOP_DECK.x - 8, y - 4, 12, 8);
      ctx.fillRect(ROOFTOP_DECK.x + ROOFTOP_DECK.w - 4, y - 4, 12, 8);
    }

    // 7. Corner rooftop HVAC / Junction Boxes
    for (const s of ROOFTOP_SOLIDS) {
      if (s.id === 'roof_unit_nw' || s.id === 'roof_unit_ne') {
        ctx.fillStyle = '#475569';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(s.x + 4, s.y + 4, s.w - 8, s.h - 14);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
        // Fan grille lines
        ctx.fillStyle = '#1e293b';
        for (let gy = s.y + 10; gy < s.y + s.h - 14; gy += 7) {
          ctx.fillRect(s.x + 10, gy, s.w - 20, 3);
        }
      }
    }

    tex.refresh();
  }

  private buildArenaAndProps(): void {
    this.track(
      this.scene.add.image(0, 0, 'rooftop_ground').setOrigin(0, 0).setDepth(-100)
    );

    // Static perimeter railings & dish platform colliders
    for (const s of ROOFTOP_SOLIDS) {
      const rect = this.scene.add.rectangle(
        s.x + s.w / 2,
        s.y + s.h / 2,
        s.w,
        s.h
      );
      rect.setVisible(false);
      this.solids.add(rect);
    }

    // North Wi-Fi Relay Dish landmark
    this.track(
      this.scene.add
        .ellipse(ROOFTOP_RELAY_DISH_POS.x, ROOFTOP_RELAY_DISH_POS.y + 12, 136, 40, 0x020617, 0.52)
        .setDepth(ROOFTOP_RELAY_DISH_POS.y - 10)
    );
    this.dishSprite = this.track(
      this.scene.add
        .image(ROOFTOP_RELAY_DISH_POS.x, ROOFTOP_RELAY_DISH_POS.y + 18, 'prop_relay_dish')
        .setOrigin(0.5, 0.88)
        .setScale(0.42)
        .setDepth(ROOFTOP_RELAY_DISH_POS.y)
        .setInteractive({ useHandCursor: true })
    );
    this.dishSprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      this.callbacks.onDishClicked();
    });

    this.dishBeacon = this.track(
      this.scene.add
        .circle(ROOFTOP_RELAY_DISH_POS.x + 4, ROOFTOP_RELAY_DISH_POS.y - 140, 9, 0xf43f5e, 0.92)
        .setDepth(ROOFTOP_RELAY_DISH_POS.y + 40)
    );

    // Expanding Wi-Fi restored signal waves (visible once tower powers back on)
    for (let i = 0; i < 3; i++) {
      const w = this.track(
        this.scene.add
          .circle(ROOFTOP_RELAY_DISH_POS.x + 4, ROOFTOP_RELAY_DISH_POS.y - 105, 32 + i * 28, 0x34d399, 0)
          .setStrokeStyle(3, 0x34d399, 0)
          .setDepth(ROOFTOP_RELAY_DISH_POS.y + 35)
      );
      this.signalWaves.push(w);
    }

    // South Access Hatch ("DESCEND TO OAKRIDGE")
    this.exitPadRect = this.track(
      this.scene.add
        .rectangle(560, 726, 152, 34, 0x0f172a, 0.94)
        .setStrokeStyle(2.5, 0x34d399, 0.95)
        .setDepth(-20)
    );
    this.exitLabel = this.track(
      this.scene.add
        .text(560, 726, '▼ DESCEND TO OAKRIDGE ▼', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#6ee7b7',
        })
        .setOrigin(0.5, 0.5)
        .setDepth(-19)
    );
  }

  private buildBossAndNodes(): void {
    // Energy tether graphics (drawn beneath boss & nodes)
    this.tetherGfx = this.track(this.scene.add.graphics().setDepth(320));
    this.bossShieldGfx = this.track(this.scene.add.graphics().setDepth(420));

    // Boss shadow & shield rings
    this.bossShadow = this.track(
      this.scene.add
        .ellipse(BOSS_HOME_POS.x, BOSS_HOME_POS.y + 10, 144, 44, 0x020617, 0.56)
        .setDepth(BOSS_HOME_POS.y - 12)
    );
    this.bossShieldRing = this.track(
      this.scene.add
        .circle(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 64, 96, 0x22d3ee, 0.1)
        .setStrokeStyle(3.5, 0x22d3ee, 0.85)
        .setDepth(BOSS_HOME_POS.y + 18)
    );
    this.bossShieldInner = this.track(
      this.scene.add
        .circle(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 64, 82, 0xa855f7, 0.06)
        .setStrokeStyle(2, 0xc084fc, 0.55)
        .setDepth(BOSS_HOME_POS.y + 17)
    );

    // The 404 Golem boss sprite
    this.bossSprite = this.track(
      this.scene.add
        .sprite(BOSS_HOME_POS.x, BOSS_HOME_POS.y + 8, 'boss_404_golem_p1')
        .setOrigin(0.5, 0.92)
        .setScale(BOSS_SCALE)
        .setDepth(BOSS_HOME_POS.y)
    );

    this.bossNameTag = this.track(
      this.scene.add
        .text(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 178, 'THE 404 GOLEM • STATIC SHIELD', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#67e8f9',
          stroke: '#020617',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(3580)
    );

    // 3 Exposed Antenna Nodes
    for (const def of ANTENNA_NODE_DEFS) {
      const shadow = this.track(
        this.scene.add
          .ellipse(def.x, def.y + 6, 46, 16, 0x020617, 0.45)
          .setDepth(def.y - 4)
      );
      const ring = this.track(
        this.scene.add
          .circle(def.x, def.y, 28, 0x22d3ee, 0.12)
          .setStrokeStyle(2.5, 0x22d3ee, 0.85)
          .setDepth(def.y - 2)
      );
      const sprite = this.track(
        this.scene.add
          .sprite(def.x, def.y + 4, 'prop_antenna_node')
          .setOrigin(0.5, 0.88)
          .setScale(0.3)
          .setDepth(def.y)
      );
      const barsGfx = this.track(this.scene.add.graphics().setDepth(3510));
      const tagText = this.track(
        this.scene.add
          .text(def.x, def.y - 76, 'ANTENNA NODE', {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '9px',
            fontStyle: 'bold',
            color: '#67e8f9',
            stroke: '#020617',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(3550)
      );

      this.nodes.push({
        id: def.id,
        label: def.label,
        x: def.x,
        y: def.y,
        hp: def.maxHp,
        maxHp: def.maxHp,
        alive: true,
        sprite,
        shadow,
        ring,
        barsGfx,
        tagText,
        flashTimer: 0,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildAmbientSparks(): void {
    const anchors = [
      { x: BOSS_HOME_POS.x, y: BOSS_HOME_POS.y - 50, r: 130 },
      { x: ROOFTOP_RELAY_DISH_POS.x, y: ROOFTOP_RELAY_DISH_POS.y - 50, r: 100 },
      { x: 312, y: 440, r: 75 },
      { x: 808, y: 440, r: 75 },
    ];
    for (const a of anchors) {
      for (let i = 0; i < 6; i++) {
        const rect = this.track(
          this.scene.add
            .rectangle(a.x, a.y, Phaser.Math.Between(10, 24), 3, 0x22d3ee, 0.65)
            .setDepth(3200)
        );
        this.sparks.push({
          rect,
          baseX: a.x,
          baseY: a.y,
          radius: a.r,
          timer: Math.random() * 0.4,
          period: 0.14 + Math.random() * 0.28,
        });
      }
    }
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    for (const obj of this.objects) {
      if (
        'setVisible' in obj &&
        typeof (obj as { setVisible: (v: boolean) => void }).setVisible === 'function'
      ) {
        (obj as { setVisible: (v: boolean) => void }).setVisible(visible);
      }
    }

    if (visible) {
      // Keep destroyed nodes / defeated boss hidden on revisit
      for (const n of this.nodes) {
        const showNode = !this.bossDefeated && this.phase === 1 && n.alive;
        n.sprite.setVisible(showNode);
        n.shadow.setVisible(showNode);
        n.ring.setVisible(showNode);
        n.tagText.setVisible(showNode);
        if (!showNode) n.barsGfx.clear();
      }
      if (this.bossDefeated) {
        this.bossSprite.setVisible(false);
        this.bossShadow.setVisible(false);
        this.bossShieldRing.setVisible(false);
        this.bossShieldInner.setVisible(false);
        this.bossNameTag.setVisible(false);
        this.tetherGfx.clear();
        this.bossShieldGfx.clear();
      }
    } else {
      this.clearHazards();
    }
  }

  startFight(): void {
    if (this.bossDefeated) return;
    this.fightActive = true;
    this.boltTimer = 1.6;
    this.hazardTimer = 2.8;
    this.shockwaveTimer = 5.0;
  }

  resetEncounterOnWipe(): void {
    if (this.bossDefeated) return;
    this.fightActive = false;
    this.phase = 1;
    this.bossHp = BOSS_MAX_HP;
    this.bossShield = BOSS_MAX_SHIELD;
    this.shieldWeakenedTimer = 0;
    this.distractedTimer = 0;
    this.bossSprite
      .setTexture('boss_404_golem_p1')
      .setAlpha(1)
      .clearTint()
      .setTintMode(Phaser.TintModes.MULTIPLY);
    this.bossNameTag.setText('THE 404 GOLEM • STATIC SHIELD').setColor('#67e8f9');
    for (const n of this.nodes) {
      n.hp = n.maxHp;
      n.alive = true;
      n.flashTimer = 0;
      n.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }
    this.clearHazards();
  }

  private clearHazards(): void {
    for (const h of this.hazards) {
      h.ring.destroy();
      h.fill.destroy();
    }
    this.hazards = [];
  }

  powerOnTower(): void {
    this.towerPoweredOn = true;
    this.dishBeacon.setFillStyle(0x34d399, 1);
    for (const sp of this.sparks) {
      sp.rect.setAlpha(0);
    }
  }

  // ===== COMBAT INTEGRATION API =====

  isFightActive(): boolean {
    return this.visible && this.fightActive && !this.bossDefeated;
  }

  isBossDefeated(): boolean {
    return this.bossDefeated;
  }

  restoreBossDefeated(defeated: boolean): void {
    this.bossDefeated = defeated;
    if (defeated) {
      this.fightActive = false;
      this.phase = 2;
      this.bossHp = 0;
      this.bossShield = 0;
      for (const n of this.nodes) {
        n.alive = false;
        n.hp = 0;
      }
      this.clearHazards();
      this.powerOnTower();
      this.setVisible(this.visible);
    } else {
      this.towerPoweredOn = false;
      this.dishBeacon.setFillStyle(0xf43f5e, 0.92);
      this.resetEncounterOnWipe();
      this.setVisible(this.visible);
    }
  }

  getPhase(): 0 | 1 | 2 {
    if (!this.visible && !this.bossDefeated && !this.fightActive) return 0;
    return this.bossDefeated ? 2 : this.phase;
  }

  getBossHp(): number {
    return Math.ceil(this.bossHp);
  }

  getBossMaxHp(): number {
    return BOSS_MAX_HP;
  }

  getBossShield(): number {
    return Math.ceil(this.bossShield);
  }

  isShieldBroken(): boolean {
    return this.bossShield <= 0 || this.shieldWeakenedTimer > 0;
  }

  getLivingNodesCount(): number {
    return this.nodes.filter((n) => n.alive).length;
  }

  getPrimaryTarget(leaderX: number, leaderY: number): BossTargetProxy | null {
    if (!this.isFightActive()) return null;

    // Phase 1: automated proximity attacks prioritize exposed Antenna Nodes!
    if (this.phase === 1) {
      const livingNodes = this.nodes.filter((n) => n.alive);
      if (livingNodes.length > 0) {
        let best = livingNodes[0];
        let bestDist = Infinity;
        for (const n of livingNodes) {
          const d = Phaser.Math.Distance.Between(leaderX, leaderY, n.x, n.y);
          if (d < bestDist) {
            bestDist = d;
            best = n;
          }
        }
        return {
          id: best.id,
          name: best.label,
          x: best.x,
          y: best.y,
          hp: Math.ceil(best.hp),
          maxHp: best.maxHp,
          isAntennaNode: true,
          grit: this.isShieldBroken() ? 4 : 15,
          gritDebuffed: this.isShieldBroken(),
          distracted: this.distractedTimer > 0,
        };
      }
    }

    // Phase 2 (or fallback): target The 404 Golem directly
    return {
      id: 'boss_404_golem',
      name: this.phase === 2 ? 'The 404 Golem (OVERCLOCKED)' : 'The 404 Golem',
      x: BOSS_HOME_POS.x,
      y: BOSS_HOME_POS.y - 24,
      hp: Math.ceil(this.bossHp),
      maxHp: BOSS_MAX_HP,
      isAntennaNode: false,
      grit: this.phase === 2 ? (this.isShieldBroken() ? 6 : 16) : 28,
      gritDebuffed: this.isShieldBroken(),
      distracted: this.distractedTimer > 0,
    };
  }

  getAllTargets(): BossTargetProxy[] {
    if (!this.isFightActive()) return [];
    const list: BossTargetProxy[] = [];
    if (this.phase === 1) {
      for (const n of this.nodes) {
        if (!n.alive) continue;
        list.push({
          id: n.id,
          name: n.label,
          x: n.x,
          y: n.y,
          hp: Math.ceil(n.hp),
          maxHp: n.maxHp,
          isAntennaNode: true,
          grit: this.isShieldBroken() ? 4 : 15,
          gritDebuffed: this.isShieldBroken(),
          distracted: this.distractedTimer > 0,
        });
      }
    }
    list.push({
      id: 'boss_404_golem',
      name: this.phase === 2 ? 'The 404 Golem (OVERCLOCKED)' : 'The 404 Golem',
      x: BOSS_HOME_POS.x,
      y: BOSS_HOME_POS.y - 24,
      hp: Math.ceil(this.bossHp),
      maxHp: BOSS_MAX_HP,
      isAntennaNode: false,
      grit: this.phase === 2 ? (this.isShieldBroken() ? 6 : 16) : 28,
      gritDebuffed: this.isShieldBroken(),
      distracted: this.distractedTimer > 0,
    });
    return list;
  }

  /**
   * Called by CombatManager when Maya uses Pop Quiz!
   * Strips Static Shield in Phase 1 (and weakens Overclocked defenses in Phase 2).
   */
  applyPopQuiz(techDamage: number, duration: number): { shieldBrokenNow: boolean; damageDealt: number } {
    if (!this.isFightActive()) {
      return { shieldBrokenNow: false, damageDealt: 0 };
    }

    const prevShield = this.bossShield;
    const stripAmt = this.phase === 1 ? 55 : 50;
    this.bossShield = Math.max(0, this.bossShield - stripAmt);
    this.shieldWeakenedTimer = Math.max(this.shieldWeakenedTimer, duration + 2.0);
    this.distractedTimer = Math.max(this.distractedTimer, duration);

    const shieldBrokenNow = prevShield > 0 && this.bossShield <= 0;

    // Dramatic Pop Quiz shield-strip visual & audio feedback
    this.audio.playShieldBreak();
    this.scene.cameras.main.shake(150, 0.0055);
    this.spawnRingVfx(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 62, 0x14b8a6, 125);
    this.spawnFloatingText(
      BOSS_HOME_POS.x,
      BOSS_HOME_POS.y - 148,
      shieldBrokenNow
        ? 'POP QUIZ! STATIC SHIELD SHATTERED!'
        : this.phase === 1
        ? 'POP QUIZ! SHIELD LOWERED (-55%)!'
        : 'POP QUIZ! FIREWALL WEAKENED!',
      '#5eead4',
      13
    );

    if (shieldBrokenNow) {
      this.callbacks.onBossToast(
        this.phase === 1
          ? "MAYA'S POP QUIZ SHATTERED THE STATIC SHIELD! Antenna Nodes take 2x damage!"
          : "MAYA'S POP QUIZ BROKE THE OVERCLOCKED FIREWALL! Full damage!",
        'loot'
      );
    } else {
      this.callbacks.onBossToast(
        this.phase === 1
          ? "Maya's Pop Quiz lowered the Static Shield! Cast again to shatter it!"
          : "Maya's Pop Quiz weakened The 404 Golem's defenses!",
        'info'
      );
    }

    // Pop Quiz also deals Tech chip damage to Golem & living Antenna Nodes
    const bossDmg = Math.max(12, Math.round(techDamage * 1.1));
    this.applyDamageToBossCore(bossDmg, false, '#5eead4');

    if (this.phase === 1) {
      for (const n of this.nodes) {
        if (n.alive) {
          this.applyDamageToNode(n, Math.max(8, Math.round(techDamage * 0.75)), false, '#5eead4');
        }
      }
    }

    return { shieldBrokenNow, damageDealt: bossDmg };
  }

  /**
   * Called by CombatManager when any kid's auto-attack or skill hits a boss target.
   */
  applyPartyDamage(
    targetId: string,
    rawDamage: number,
    isCrit: boolean,
    colorHex: string
  ): void {
    if (!this.isFightActive()) return;

    const node = this.nodes.find((n) => n.id === targetId && n.alive);
    if (node) {
      // Bonus damage on Antenna Nodes when Maya has lowered/broken the Static Shield!
      const shieldMult = this.bossShield <= 0 ? 1.85 : this.shieldWeakenedTimer > 0 ? 1.45 : 1.0;
      const finalDmg = Math.max(4, Math.round(rawDamage * shieldMult));
      this.applyDamageToNode(node, finalDmg, isCrit, colorHex);
      return;
    }

    // Direct hit on The 404 Golem
    let mult = 1.0;
    if (this.phase === 1) {
      if (this.bossShield > 0 && this.shieldWeakenedTimer <= 0) {
        mult = 0.25; // Heavily absorbed by Static Shield until Pop Quiz lowers it!
      } else if (this.bossShield > 0) {
        mult = 0.65;
      } else {
        mult = 1.15;
      }
    } else {
      // Phase 2: vulnerable, extra bonus when Pop Quiz weakens defenses
      mult = this.shieldWeakenedTimer > 0 ? 1.45 : 1.0;
    }

    const finalDmg = Math.max(3, Math.round(rawDamage * mult));
    this.applyDamageToBossCore(finalDmg, isCrit, colorHex);
  }

  private applyDamageToNode(
    node: AntennaNodeRuntime,
    dmg: number,
    isCrit: boolean,
    colorHex: string
  ): void {
    if (!node.alive) return;
    node.hp = Math.max(0, node.hp - dmg);
    node.flashTimer = 0.12;
    node.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);

    if (isCrit) {
      this.audio.playCrit();
      this.scene.cameras.main.shake(80, 0.0035);
    } else {
      this.audio.playHit();
    }

    this.spawnFloatingText(
      node.x + Phaser.Math.Between(-10, 10),
      node.y - 46,
      isCrit ? `CRIT ${dmg}!` : `${dmg}`,
      isCrit ? '#fde047' : colorHex,
      isCrit ? 16 : 13
    );

    if (node.hp <= 0) {
      this.destroyAntennaNode(node);
    }
  }

  private destroyAntennaNode(node: AntennaNodeRuntime): void {
    node.alive = false;
    node.sprite.setVisible(false);
    node.shadow.setVisible(false);
    node.ring.setVisible(false);
    node.tagText.setVisible(false);
    node.barsGfx.clear();

    this.audio.playShieldBreak();
    this.scene.cameras.main.shake(170, 0.006);
    this.spawnBurstParticles(node.x, node.y - 20, 0x22d3ee, 0xfde047, 14);
    this.spawnFloatingText(node.x, node.y - 54, 'ANTENNA DESTROYED!', '#fde047', 13);

    // Feedback surge blasts into The 404 Golem's shield & core HP!
    this.bossShield = Math.max(0, this.bossShield - 25);
    const feedbackDmg = Math.round(BOSS_MAX_HP * 0.15); // 90 HP per node
    this.applyDamageToBossCore(feedbackDmg, true, '#38bdf8');

    const remaining = this.getLivingNodesCount();
    if (remaining > 0 && this.phase === 1) {
      this.callbacks.onBossToast(
        `Antenna Node destroyed! Surge hits The 404 Golem for ${feedbackDmg}! (${remaining} left)`,
        'loot'
      );
    }

    // Trigger Phase 2 when all Antenna Nodes are destroyed!
    if (remaining === 0 && this.phase === 1 && !this.bossDefeated) {
      this.triggerPhase2();
    }
  }

  private applyDamageToBossCore(
    dmg: number,
    isCrit: boolean,
    colorHex: string
  ): void {
    if (this.bossDefeated) return;
    this.bossHp = Math.max(0, this.bossHp - dmg);
    this.bossFlashTimer = 0.12;
    this.bossSprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);

    if (isCrit) {
      this.audio.playCrit();
      this.scene.cameras.main.shake(90, 0.004);
    } else {
      this.audio.playHit();
    }

    const shieldedTag =
      this.phase === 1 && this.bossShield > 0 && this.shieldWeakenedTimer <= 0
        ? ` (SHIELDED)`
        : '';
    this.spawnFloatingText(
      BOSS_HOME_POS.x + Phaser.Math.Between(-24, 24),
      BOSS_HOME_POS.y - 96,
      isCrit ? `CRIT ${dmg}!` : `${dmg}${shieldedTag}`,
      isCrit ? '#fde047' : colorHex,
      isCrit ? 18 : 14
    );

    if (this.phase === 1 && this.bossHp <= BOSS_PHASE2_HP_THRESHOLD && this.bossHp > 0) {
      this.triggerPhase2();
    } else if (this.bossHp <= 0) {
      this.defeatBoss();
    }
  }

  private triggerPhase2(): void {
    if (this.phase === 2 || this.bossDefeated) return;
    this.phase = 2;
    this.bossShield = 60; // Overclocked Firewall shield that Pop Quiz can weaken!
    this.shieldWeakenedTimer = 0;

    // Shatter any remaining Antenna Nodes in a dramatic overload
    for (const n of this.nodes) {
      if (n.alive) {
        n.alive = false;
        n.sprite.setVisible(false);
        n.shadow.setVisible(false);
        n.ring.setVisible(false);
        n.tagText.setVisible(false);
        n.barsGfx.clear();
        this.spawnBurstParticles(n.x, n.y - 20, 0xf43f5e, 0xfde047, 10);
      }
    }

    // Swap to overclocked Phase 2 sprite + dramatic screen shake & debris burst
    this.bossSprite.setTexture('boss_404_golem_p2');
    this.bossNameTag
      .setText('THE 404 GOLEM • PHASE 2 OVERCLOCKED!')
      .setColor('#fda4af');
    this.bossShieldRing.setStrokeStyle(3.5, 0xf43f5e, 0.85).setFillStyle(0xf43f5e, 0.1);
    this.bossShieldInner.setStrokeStyle(2, 0xfacc15, 0.65).setFillStyle(0xf43f5e, 0.05);

    this.audio.playBossPhase2();
    this.scene.cameras.main.shake(360, 0.011);
    this.scene.cameras.main.flash(240, 244, 63, 94, false);
    this.spawnBurstParticles(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 60, 0xf43f5e, 0xc084fc, 24);
    this.spawnRingVfx(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 54, 0xf43f5e, 190);
    this.spawnFloatingText(
      BOSS_HOME_POS.x,
      BOSS_HOME_POS.y - 165,
      'PHASE 2: OVERCLOCKED!',
      '#fda4af',
      17
    );

    // Faster Phase 2 attack cadence
    this.boltTimer = 1.2;
    this.hazardTimer = 2.0;
    this.shockwaveTimer = 4.2;

    this.callbacks.onPhase2Triggered();
  }

  private defeatBoss(): void {
    if (this.bossDefeated) return;
    this.bossDefeated = true;
    this.fightActive = false;
    this.bossHp = 0;
    this.bossShield = 0;
    this.clearHazards();

    this.audio.playVictory();
    this.scene.cameras.main.shake(420, 0.012);
    this.scene.cameras.main.flash(320, 52, 211, 153, false);

    // Multi-wave celebratory pixel burst
    this.spawnBurstParticles(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 60, 0x22d3ee, 0xfde047, 28);
    this.spawnBurstParticles(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 40, 0xf43f5e, 0x34d399, 20);
    this.spawnRingVfx(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 54, 0x34d399, 220);
    this.spawnFloatingText(
      BOSS_HOME_POS.x,
      BOSS_HOME_POS.y - 140,
      '404 GOLEM DEFEATED!',
      '#fde047',
      18
    );

    this.bossShieldRing.setVisible(false);
    this.bossShieldInner.setVisible(false);
    this.bossNameTag.setVisible(false);
    this.tetherGfx.clear();
    this.bossShieldGfx.clear();

    this.scene.tweens.add({
      targets: [this.bossSprite, this.bossShadow],
      alpha: 0,
      scaleX: BOSS_SCALE * 0.7,
      scaleY: BOSS_SCALE * 0.7,
      duration: 550,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.bossSprite.setVisible(false);
        this.bossShadow.setVisible(false);
      },
    });

    this.powerOnTower();
    this.callbacks.onBossDefeated();
  }

  // ===== UPDATE LOOP =====

  update(
    dt: number,
    partyUnits: Array<{ id: KidId; x: number; y: number; ko: boolean }>,
    paused: boolean
  ): void {
    if (!this.visible) return;
    this.elapsed += dt;

    // 1. Relay dish beacon & powered-on Wi-Fi signal waves
    if (this.towerPoweredOn) {
      this.dishBeacon.setFillStyle(0x34d399, 1);
      this.dishBeacon.setAlpha(0.75 + Math.sin(this.elapsed * 5) * 0.25);
      this.signalWaves.forEach((w, idx) => {
        const t = ((this.elapsed * 0.85 + idx * 0.33) % 1);
        w.setScale(0.5 + t * 2.1);
        w.setStrokeStyle(3, 0x34d399, (1 - t) * 0.78);
      });
    } else {
      const flick = Math.sin(this.elapsed * 14) > -0.25;
      this.dishBeacon.setAlpha(flick ? 0.95 : 0.2);
      this.dishBeacon.setFillStyle(
        Math.sin(this.elapsed * 6) > 0 ? 0xf43f5e : 0x22d3ee
      );
      this.signalWaves.forEach((w) => w.setStrokeStyle(2, 0x34d399, 0));
    }

    // 2. Ambient rooftop static sparks (cleared after tower powers on)
    for (const sp of this.sparks) {
      sp.timer -= dt;
      if (sp.timer <= 0) {
        sp.timer = this.phase === 2 ? sp.period * 0.65 : sp.period;
        if (this.towerPoweredOn) {
          sp.rect.setAlpha(0);
        } else {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.random() * sp.radius;
          sp.rect.setPosition(
            sp.baseX + Math.cos(ang) * dist,
            sp.baseY + Math.sin(ang) * dist * 0.65
          );
          sp.rect.setFillStyle(
            this.phase === 2
              ? Math.random() > 0.4
                ? 0xf43f5e
                : 0xfacc15
              : Math.random() > 0.5
              ? 0x22d3ee
              : 0xc084fc
          );
          sp.rect.setAlpha(Math.random() > 0.28 ? 0.78 : 0);
        }
      }
    }

    // 3. Exit hatch visual indicator (locked look during active fight, bright green after victory)
    if (this.bossDefeated) {
      this.exitPadRect.setStrokeStyle(2.5, 0x34d399, 0.98);
      this.exitLabel.setText('▼ DESCEND TO OAKRIDGE ▼').setColor('#6ee7b7');
    } else {
      this.exitPadRect.setStrokeStyle(2, 0x64748b, 0.85);
      this.exitLabel.setText('▼ RETREAT TO OAKRIDGE ▼').setColor('#cbd5e1');
    }

    if (this.bossDefeated) return;

    // 4. Boss idle hover/rumble, flash timer & shield aura
    const jitterX =
      this.phase === 2 && Math.sin(this.elapsed * 22) > 0.72
        ? (Math.random() - 0.5) * 4
        : 0;
    const bossBob = Math.sin(this.elapsed * (this.phase === 2 ? 5.2 : 2.8)) * 4.5;
    this.bossSprite.setPosition(BOSS_HOME_POS.x + jitterX, BOSS_HOME_POS.y + 8 + bossBob);
    this.bossSprite.setScale(
      BOSS_SCALE * (1 + Math.sin(this.elapsed * 3.2) * 0.02),
      BOSS_SCALE * (1 - Math.sin(this.elapsed * 3.2) * 0.02)
    );

    if (this.bossFlashTimer > 0) {
      this.bossFlashTimer -= dt;
      if (this.bossFlashTimer <= 0) {
        this.bossSprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    if (!paused) {
      this.shieldWeakenedTimer = Math.max(0, this.shieldWeakenedTimer - dt);
      this.distractedTimer = Math.max(0, this.distractedTimer - dt);
    }

    // Static Shield ring visuals
    const shieldFrac = this.bossShield / BOSS_MAX_SHIELD;
    const showShield = shieldFrac > 0.01;
    this.bossShieldRing.setVisible(showShield);
    this.bossShieldInner.setVisible(showShield);
    if (showShield) {
      const pulse = 0.96 + Math.sin(this.elapsed * 6) * 0.05;
      this.bossShieldRing
        .setPosition(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 64 + bossBob * 0.5)
        .setScale(pulse)
        .setAlpha(this.shieldWeakenedTimer > 0 ? 0.4 : 0.88);
      this.bossShieldInner
        .setPosition(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 64 + bossBob * 0.5)
        .setScale(1.02 - Math.sin(this.elapsed * 6) * 0.04)
        .setAlpha(this.shieldWeakenedTimer > 0 ? 0.25 : 0.65);
    }

    // 5. Antenna Nodes animation, bars & energy tethers to Golem
    this.tetherGfx.clear();
    for (const n of this.nodes) {
      if (!n.alive) continue;
      n.bobPhase += dt * 4.5;
      const nBob = Math.sin(n.bobPhase) * 2.5;
      n.sprite.setY(n.y + 4 + nBob);
      n.ring.setScale(0.94 + Math.sin(n.bobPhase) * 0.12);

      if (n.flashTimer > 0) {
        n.flashTimer -= dt;
        if (n.flashTimer <= 0) {
          n.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }

      // Draw crackling energy tether from Antenna Node to Boss Shield
      const tetherColor = this.shieldWeakenedTimer > 0 ? 0x5eead4 : 0x22d3ee;
      this.tetherGfx.lineStyle(4, tetherColor, 0.26);
      this.tetherGfx.lineBetween(n.x, n.y - 36, BOSS_HOME_POS.x, BOSS_HOME_POS.y - 62);
      this.tetherGfx.lineStyle(2, 0xe0f2fe, 0.72);
      const midX = (n.x + BOSS_HOME_POS.x) * 0.5 + Math.sin(this.elapsed * 18 + n.x) * 7;
      const midY = (n.y - 36 + BOSS_HOME_POS.y - 62) * 0.5 + Math.cos(this.elapsed * 16 + n.y) * 5;
      this.tetherGfx.beginPath();
      this.tetherGfx.moveTo(n.x, n.y - 36);
      this.tetherGfx.lineTo(midX, midY);
      this.tetherGfx.lineTo(BOSS_HOME_POS.x, BOSS_HOME_POS.y - 62);
      this.tetherGfx.strokePath();

      // Draw crisp Antenna Node HP bar
      n.barsGfx.clear();
      const bw = 54;
      const bh = 6;
      const bx = n.x - bw / 2;
      const by = n.y - 64;
      n.barsGfx.fillStyle(0x020617, 0.9);
      n.barsGfx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      const pct = Phaser.Math.Clamp(n.hp / n.maxHp, 0, 1);
      n.barsGfx.fillStyle(this.isShieldBroken() ? 0xfacc15 : 0x22d3ee, 1);
      n.barsGfx.fillRect(bx, by, Math.round(bw * pct), bh);
    }

    if (paused || !this.fightActive) return;

    // 6. Boss AI attacks & telegraphed static surge hazards
    const standing = partyUnits.filter((u) => !u.ko);
    if (standing.length === 0) return;

    const rateMult = this.distractedTimer > 0 ? 0.7 : 1.0;

    // 6a. Targeted Static Bolt volley
    this.boltTimer -= dt * rateMult;
    if (this.boltTimer <= 0) {
      this.boltTimer = this.phase === 2 ? 1.55 : 2.35;
      const target = standing[Math.floor(Math.random() * standing.length)];
      const dmg = this.phase === 2 ? 16 : 11;
      const inflicts: StatusEffectId | undefined =
        this.phase === 2 && Math.random() < 0.35
          ? 'muted'
          : Math.random() < 0.28
          ? 'distracted'
          : undefined;
      this.callbacks.onBossDamageParty({
        kidId: target.id,
        damage: dmg,
        sourceX: BOSS_HOME_POS.x,
        sourceY: BOSS_HOME_POS.y - 64,
        inflictStatus: inflicts,
        statusDuration: 5.0,
        color: this.phase === 2 ? 0xf43f5e : 0x22d3ee,
        isBeam: true,
      });
    }

    // 6b. Telegraphed floor Static Surge circles (dodgeable!)
    this.hazardTimer -= dt * rateMult;
    if (this.hazardTimer <= 0) {
      this.hazardTimer = this.phase === 2 ? 2.45 : 3.6;
      const lead = standing[0];
      const count = this.phase === 2 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const hx = Phaser.Math.Clamp(
          lead.x + (i === 0 ? 0 : Phaser.Math.Between(-120, 120)),
          ROOFTOP_DECK.x + 56,
          ROOFTOP_DECK.x + ROOFTOP_DECK.w - 56
        );
        const hy = Phaser.Math.Clamp(
          lead.y + (i === 0 ? 0 : Phaser.Math.Between(-90, 90)),
          ROOFTOP_DECK.y + 64,
          ROOFTOP_DECK.y + ROOFTOP_DECK.h - 56
        );
        this.spawnTelegraphHazard(
          hx,
          hy,
          this.phase === 2 ? 64 : 56,
          this.phase === 2 ? 1.0 : 1.15,
          this.phase === 2 ? 22 : 15,
          this.phase === 2 ? 'low_battery' : undefined
        );
      }
    }

    // 6c. Phase 2 periodic Overclock Shockwave around the Golem
    if (this.phase === 2) {
      this.shockwaveTimer -= dt * rateMult;
      if (this.shockwaveTimer <= 0) {
        this.shockwaveTimer = 5.4;
        this.spawnTelegraphHazard(
          BOSS_HOME_POS.x,
          BOSS_HOME_POS.y - 10,
          175,
          1.2,
          24,
          'distracted'
        );
        this.spawnFloatingText(
          BOSS_HOME_POS.x,
          BOSS_HOME_POS.y - 152,
          'STATIC SURGE INCOMING!',
          '#fb7185',
          12
        );
      }
    }

    // 6d. Tick & detonate telegraphed hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.elapsed += dt;
      const t = Phaser.Math.Clamp(h.elapsed / h.duration, 0, 1);
      h.fill.setScale(0.2 + t * 0.8);
      h.fill.setAlpha(0.14 + t * 0.34);
      h.ring.setAlpha(0.55 + Math.sin(this.elapsed * 20) * 0.3);

      if (h.elapsed >= h.duration) {
        this.audio.playGlitch();
        this.spawnRingVfx(h.x, h.y, this.phase === 2 ? 0xf43f5e : 0xc084fc, h.radius);
        for (const u of standing) {
          if (Phaser.Math.Distance.Between(u.x, u.y, h.x, h.y) <= h.radius + 10) {
            this.callbacks.onBossDamageParty({
              kidId: u.id,
              damage: h.damage,
              sourceX: h.x,
              sourceY: h.y,
              inflictStatus: h.inflictStatus,
              statusDuration: 5.5,
              color: 0xf43f5e,
            });
          }
        }
        h.ring.destroy();
        h.fill.destroy();
        this.hazards.splice(i, 1);
      }
    }
  }

  private spawnTelegraphHazard(
    x: number,
    y: number,
    radius: number,
    duration: number,
    damage: number,
    inflictStatus?: StatusEffectId
  ): void {
    const color = this.phase === 2 ? 0xf43f5e : 0xc084fc;
    const ring = this.scene.add
      .circle(x, y, radius, color, 0.05)
      .setStrokeStyle(3, color, 0.85)
      .setDepth(14);
    const fill = this.scene.add
      .circle(x, y, radius, color, 0.16)
      .setScale(0.2)
      .setDepth(13);
    this.hazards.push({
      x,
      y,
      radius,
      elapsed: 0,
      duration,
      damage,
      ring,
      fill,
      inflictStatus,
    });
  }

  getNearbyInteractable(px: number, py: number): RooftopInteractableDef | null {
    for (const item of ROOFTOP_INTERACTABLES) {
      if (item.id === 'rooftop_relay_dish' && !this.bossDefeated) continue;
      if (Phaser.Math.Distance.Between(px, py, item.x, item.y) <= item.radius) {
        return item;
      }
    }
    return null;
  }

  getHudSnapshot(): BossHudSnapshot {
    const livingNodes = this.getLivingNodesCount();
    let hintText: string;
    if (this.phase === 1) {
      if (this.bossShield > 0) {
        hintText = this.isTouch
          ? 'TIP: Tap Maya → Pop Quiz to lower Static Shield! Auto-attacks target Antenna Nodes!'
          : 'TIP: Press [2] Maya → [Q] Pop Quiz to lower Static Shield! Auto-attacks hit Antenna Nodes!';
      } else {
        hintText = `SHIELD SHATTERED! Destroy the ${livingNodes} remaining Antenna Node${livingNodes === 1 ? '' : 's'}!`;
      }
    } else {
      hintText =
        this.shieldWeakenedTimer > 0
          ? 'OVERCLOCKED & WEAKENED! Unleash everything & dodge crimson Static Surges!'
          : this.isTouch
          ? 'OVERCLOCKED! Dodge red surges & use Maya’s Pop Quiz to weaken defenses!'
          : 'OVERCLOCKED! Dodge red surges & use [2] Maya → [Q] Pop Quiz to weaken defenses!';
    }

    return {
      visible: this.visible && this.fightActive && !this.bossDefeated,
      name: 'THE 404 GOLEM',
      subtitle:
        this.phase === 1
          ? 'PHASE 1 • STATIC SHIELD'
          : 'PHASE 2 • OVERCLOCKED!',
      phase: this.phase,
      hp: Math.ceil(this.bossHp),
      maxHp: BOSS_MAX_HP,
      shield: Math.ceil(this.bossShield),
      maxShield: BOSS_MAX_SHIELD,
      shieldBroken: this.isShieldBroken(),
      shieldWeakenedTimer: Math.ceil(this.shieldWeakenedTimer),
      antennaNodesAlive: livingNodes,
      antennaNodesTotal: this.nodes.length,
      hintText,
      defeated: this.bossDefeated,
    };
  }

  // ===== VFX HELPERS =====

  private spawnRingVfx(x: number, y: number, color: number, maxRadius: number): void {
    const ring = this.scene.add
      .circle(x, y, 14, color, 0.14)
      .setStrokeStyle(3, color, 0.95)
      .setDepth(3500);
    this.scene.tweens.add({
      targets: ring,
      scaleX: maxRadius / 14,
      scaleY: maxRadius / 14,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private spawnBurstParticles(
    x: number,
    y: number,
    colorA: number,
    colorB: number,
    count: number
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.scene.add
        .rectangle(x, y, 8, 8, i % 2 === 0 ? colorA : colorB, 1)
        .setDepth(3520);
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const dist = 42 + Math.random() * 68;
      this.scene.tweens.add({
        targets: p,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist,
        alpha: 0,
        scaleX: 0.2,
        scaleY: 0.2,
        duration: 460 + Math.random() * 180,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    fontSize = 13
  ): void {
    const txt = this.scene.add
      .text(x, y, text, {
        fontFamily: 'Silkscreen, monospace',
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color,
        stroke: '#020617',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(3750);
    this.scene.tweens.add({
      targets: txt,
      y: y - 38,
      alpha: 0,
      duration: 920,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }
}
