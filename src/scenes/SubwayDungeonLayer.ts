import Phaser from 'phaser';
import { GameAudio } from '../audio';
import {
  RogueTurnstileDef,
  SUBWAY_HEIGHT,
  SUBWAY_INTERACTABLES,
  SUBWAY_LIGHTS,
  SUBWAY_PICKUPS,
  SUBWAY_SIGNAL_NODE_POS,
  SUBWAY_SOLIDS,
  SUBWAY_TURNSTILES,
  SUBWAY_WIDTH,
  SubwayInteractableDef,
  SubwayPickupDef,
} from '../data/subwayMap';
import { KidId } from '../types';

export interface SubwayTurnstileHit {
  kidId: KidId;
  damage: number;
  turnstileX: number;
  turnstileY: number;
  isLeader: boolean;
}

export interface SubwayLayerCallbacks {
  onPickupCollected: (
    type: SubwayPickupDef['type'],
    amount: number,
    x: number,
    y: number
  ) => void;
  onTurnstileHit: (hit: SubwayTurnstileHit) => void;
  onInteractableClicked: (id: SubwayInteractableDef['id']) => void;
}

type TurnstilePhase = 'idle' | 'telegraph' | 'active' | 'stabilized';

interface TurnstileRuntime {
  def: RogueTurnstileDef;
  phase: TurnstilePhase;
  angle: number;
  ring: Phaser.GameObjects.Arc;
  base: Phaser.GameObjects.Rectangle;
  armsGfx: Phaser.GameObjects.Graphics;
  led: Phaser.GameObjects.Arc;
  warnText: Phaser.GameObjects.Text;
  sparks: Phaser.GameObjects.Rectangle[];
  sparkTimer: number;
}

interface LightRuntime {
  tube: Phaser.GameObjects.Rectangle;
  pool: Phaser.GameObjects.Ellipse;
  flickerSpeed: number;
  phase: number;
}

interface PickupRuntime {
  def: SubwayPickupDef;
  collected: boolean;
  ring: Phaser.GameObjects.Arc;
  sprite: Phaser.GameObjects.Sprite;
  phase: number;
}

export class SubwayDungeonLayer {
  private scene: Phaser.Scene;
  private audio: GameAudio;
  private solids: Phaser.Physics.Arcade.StaticGroup;
  private callbacks: SubwayLayerCallbacks;

  private objects: Phaser.GameObjects.GameObject[] = [];
  private turnstiles: TurnstileRuntime[] = [];
  private lights: LightRuntime[] = [];
  private pickups: PickupRuntime[] = [];

  private signalNodeSprite!: Phaser.GameObjects.Image;
  private signalNodeRing!: Phaser.GameObjects.Arc;
  private signalNodeTag!: Phaser.GameObjects.Text;
  private nodeSparks: Phaser.GameObjects.Rectangle[] = [];
  private nodeSparkTimer = 0;

  private nodeRecovered = false;
  private pickupsCollected = 0;
  private turnstileHits = 0;
  private hitCooldownByKid: Partial<Record<KidId, number>> = {};
  private elapsed = 0;
  private visible = false;

  constructor(
    scene: Phaser.Scene,
    audio: GameAudio,
    solids: Phaser.Physics.Arcade.StaticGroup,
    callbacks: SubwayLayerCallbacks
  ) {
    this.scene = scene;
    this.audio = audio;
    this.solids = solids;
    this.callbacks = callbacks;

    this.ensureSubwayGroundTexture();
    this.buildFloorAndWalls();
    this.buildFluorescentLights();
    this.buildRogueTurnstiles();
    this.buildPickups();
    this.buildSignalNode();

    this.setVisible(false);
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  private ensureSubwayGroundTexture(): void {
    if (this.scene.textures.exists('subway_ground')) return;
    const tex = this.scene.textures.createCanvas(
      'subway_ground',
      SUBWAY_WIDTH,
      SUBWAY_HEIGHT
    );
    if (!tex) return;
    const ctx = tex.getContext();

    // 1. Deep dark-slate tunnel exterior
    ctx.fillStyle = '#090f17';
    ctx.fillRect(0, 0, SUBWAY_WIDTH, SUBWAY_HEIGHT);

    // 2. Recessed dark subway train track beds on far west & east edges
    const drawTrackBed = (x: number, w: number) => {
      ctx.fillStyle = '#0c131d';
      ctx.fillRect(x, 88, w, SUBWAY_HEIGHT - 152);
      // Wooden rail ties
      ctx.fillStyle = '#1e293b';
      for (let ty = 104; ty < SUBWAY_HEIGHT - 84; ty += 24) {
        ctx.fillRect(x + 12, ty, w - 24, 6);
      }
      // Twin metallic rails
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x + 24, 88, 5, SUBWAY_HEIGHT - 152);
      ctx.fillRect(x + w - 29, 88, 5, SUBWAY_HEIGHT - 152);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x + 25, 88, 2, SUBWAY_HEIGHT - 152);
      ctx.fillRect(x + w - 28, 88, 2, SUBWAY_HEIGHT - 152);
    };
    drawTrackBed(12, 92);
    drawTrackBed(SUBWAY_WIDTH - 104, 92);

    // 3. Main Tiled Subway Station Concourse & Platform Floor
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(112, 88, SUBWAY_WIDTH - 224, SUBWAY_HEIGHT - 152);

    // Subtle 32x32 terrazzo / ceramic metro floor tile pattern
    for (let y = 96; y < SUBWAY_HEIGHT - 64; y += 32) {
      for (let x = 112; x < SUBWAY_WIDTH - 112; x += 32) {
        const checker = ((x / 32 + y / 32) & 1) === 0;
        ctx.fillStyle = checker ? '#253141' : '#1e2938';
        ctx.fillRect(x, y, 32, 32);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, 31, 31);
      }
    }

    // Yellow tactile platform warning strips along west & east platform edges
    ctx.fillStyle = '#eab308';
    ctx.fillRect(112, 88, 18, SUBWAY_HEIGHT - 152);
    ctx.fillRect(SUBWAY_WIDTH - 130, 88, 18, SUBWAY_HEIGHT - 152);
    ctx.fillStyle = '#ca8a04';
    for (let y = 96; y < SUBWAY_HEIGHT - 72; y += 16) {
      ctx.fillRect(115, y, 4, 4);
      ctx.fillRect(123, y + 6, 4, 4);
      ctx.fillRect(SUBWAY_WIDTH - 127, y, 4, 4);
      ctx.fillRect(SUBWAY_WIDTH - 119, y + 6, 4, 4);
    }

    // Central metro guideway stripe leading from stairs through turnstiles to Signal Node #2
    ctx.fillStyle = '#17202e';
    ctx.fillRect(584, 240, 112, 624);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fillRect(584, 240, 4, 624);
    ctx.fillRect(692, 240, 4, 624);

    // Hazard floor striping inside each turnstile lane
    for (const ts of SUBWAY_TURNSTILES) {
      ctx.fillStyle = '#111827';
      ctx.fillRect(ts.x - 42, ts.y - 24, 84, 48);
      for (let sx = ts.x - 40; sx < ts.x + 38; sx += 16) {
        ctx.fillStyle = ((sx - ts.x) / 16) % 2 === 0 ? '#facc15' : '#1e293b';
        ctx.fillRect(sx, ts.y - 24, 8, 5);
        ctx.fillRect(sx, ts.y + 19, 8, 5);
      }
    }

    // North Signal Chamber server floor pad
    ctx.fillStyle = 'rgba(34, 211, 238, 0.12)';
    ctx.beginPath();
    ctx.arc(SUBWAY_SIGNAL_NODE_POS.x, SUBWAY_SIGNAL_NODE_POS.y + 10, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 4. Ceramic Tiled Subway Walls & Partition Barriers with Metro Line Stripe
    const drawTiledWall = (x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y, w, h);
      // Cream-gray subway ceramic tile face
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x + 3, y + 3, Math.max(0, w - 6), Math.max(0, h - 14));
      // Tile brick seams
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
      ctx.lineWidth = 1;
      for (let ty = y + 15; ty < y + h - 10; ty += 12) {
        ctx.beginPath();
        ctx.moveTo(x + 3, ty);
        ctx.lineTo(x + w - 3, ty);
        ctx.stroke();
      }
      for (let tx = x + 24; tx < x + w - 4; tx += 24) {
        ctx.beginPath();
        ctx.moveTo(tx, y + 3);
        ctx.lineTo(tx, y + h - 10);
        ctx.stroke();
      }
      // Classic Oakridge Metro teal/emerald accent stripe
      if (h >= 28) {
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(x + 3, y + h - 16, Math.max(0, w - 6), 5);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(x + 3, y + h - 11, Math.max(0, w - 6), 3);
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    };

    const drawTicketBooth = (x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, w, h);
      // Warm brass/amber metro booth roof
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x + 4, y + 4, w - 8, 22);
      // Glowing glass ticket window
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(x + 16, y + 30, w - 32, 24);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x + 22, y + 34, 28, 6);
      // Counter ledge
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x + 10, y + h - 16, w - 20, 10);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    };

    for (const s of SUBWAY_SOLIDS) {
      if (s.id === 'sub_booth_west' || s.id === 'sub_booth_east') {
        drawTicketBooth(s.x, s.y, s.w, s.h);
      } else if (s.id === 'sub_wall_w' || s.id === 'sub_wall_e') {
        // Leave recessed track beds visible on far edges; draw thin steel safety railing
        ctx.fillStyle = '#334155';
        const railX = s.id === 'sub_wall_w' ? 104 : SUBWAY_WIDTH - 112;
        ctx.fillRect(railX, 88, 8, SUBWAY_HEIGHT - 152);
      } else {
        drawTiledWall(s.x, s.y, s.w, s.h);
      }
    }

    // 5. South Exit Stairs back up to Oakridge
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(572, 858, 136, 44);
    for (let sy = 862; sy < 898; sy += 9) {
      ctx.fillStyle = sy % 18 === 0 ? '#334155' : '#475569';
      ctx.fillRect(576, sy, 128, 7);
    }
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.strokeRect(574, 860, 132, 40);

    tex.refresh();
  }

  private buildFloorAndWalls(): void {
    this.track(
      this.scene.add.image(0, 0, 'subway_ground').setOrigin(0, 0).setDepth(-100)
    );

    // Exit stairs label
    this.track(
      this.scene.add
        .text(640, 880, '▲ EXIT TO OAKRIDGE ▲', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#6ee7b7',
          stroke: '#090f17',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(-20)
    );

    // Subway signage plaques on north wall & ticket booths
    const signs = [
      { x: 640, y: 44, text: 'OAKRIDGE METRO — LINE 04 UNDERPASS', color: '#e0f2fe', border: 0x38bdf8 },
      { x: 222, y: 731, text: 'TICKETS • FARE CARD', color: '#fde047', border: 0xfacc15 },
      { x: 1058, y: 731, text: 'METRO INFO • OUT OF ORDER', color: '#fda4af', border: 0xf43f5e },
    ];
    for (const s of signs) {
      const txt = this.track(
        this.scene.add
          .text(s.x, s.y, s.text, {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '9px',
            fontStyle: 'bold',
            color: s.color,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(2100)
      );
      const bw = txt.width + 14;
      const bh = 18;
      const bg = this.track(this.scene.add.graphics().setDepth(2099));
      bg.fillStyle(0x090f17, 0.92);
      bg.fillRoundedRect(s.x - bw / 2, s.y - bh / 2, bw, bh, 4);
      bg.lineStyle(1.5, s.border, 0.92);
      bg.strokeRoundedRect(s.x - bw / 2, s.y - bh / 2, bw, bh, 4);
    }

    // Clickable hit zone on West Ticket Booth
    const boothHit = this.track(
      this.scene.add
        .rectangle(222, 755, 164, 74, 0x000000, 0)
        .setDepth(790)
        .setInteractive({ useHandCursor: true })
    );
    boothHit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      this.callbacks.onInteractableClicked('subway_ticket_booth');
    });

    // Clickable hit zone on Exit Stairs
    const exitHit = this.track(
      this.scene.add
        .rectangle(640, 878, 136, 44, 0x000000, 0)
        .setDepth(890)
        .setInteractive({ useHandCursor: true })
    );
    exitHit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      this.callbacks.onInteractableClicked('subway_exit');
    });

    // Static collision bodies
    for (const s of SUBWAY_SOLIDS) {
      const rect = this.scene.add.rectangle(
        s.x + s.w / 2,
        s.y + s.h / 2,
        s.w,
        s.h
      );
      rect.setVisible(false);
      this.solids.add(rect);
    }
  }

  private buildFluorescentLights(): void {
    for (const l of SUBWAY_LIGHTS) {
      // Soft overhead floor light pool
      const pool = this.track(
        this.scene.add
          .ellipse(l.x, l.y + 18, l.width * 1.15, 58, 0xbae6fd, 0.11)
          .setDepth(-40)
      );
      // Overhead fluorescent tube fixture
      const tube = this.track(
        this.scene.add
          .rectangle(l.x, l.y - 36, l.width * 0.65, 6, 0xe0f2fe, 0.78)
          .setStrokeStyle(1.5, 0x38bdf8, 0.7)
          .setDepth(2050)
      );
      this.lights.push({
        tube,
        pool,
        flickerSpeed: l.flickerSpeed,
        phase: l.phase,
      });
    }
  }

  private buildRogueTurnstiles(): void {
    for (const def of SUBWAY_TURNSTILES) {
      // Hazard radius ring on the floor
      const ring = this.track(
        this.scene.add
          .circle(def.x, def.y, def.radius, 0x22d3ee, 0.08)
          .setStrokeStyle(2, 0x38bdf8, 0.6)
          .setDepth(-18)
      );

      // Metallic turnstile housing post on the right edge of the lane
      const base = this.track(
        this.scene.add
          .rectangle(def.x + 36, def.y, 16, 36, 0x475569, 1)
          .setStrokeStyle(2, 0x94a3b8, 0.95)
          .setDepth(def.y + 4)
      );

      // Status LED on top of the turnstile housing
      const led = this.track(
        this.scene.add
          .circle(def.x + 36, def.y - 12, 4, 0x38bdf8, 1)
          .setDepth(def.y + 6)
      );

      // Rotating metallic crossbar graphic centered in the lane
      const armsGfx = this.track(
        this.scene.add.graphics().setDepth(def.y + 5)
      );

      // Telegraph / Active warning icon
      const warnText = this.track(
        this.scene.add
          .text(def.x, def.y - 36, '⚡ SPIN!', {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '8.5px',
            fontStyle: 'bold',
            color: '#facc15',
            stroke: '#090f17',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(def.y + 20)
          .setVisible(false)
      );

      // Electric sparks for telegraph & active spin states
      const sparks: Phaser.GameObjects.Rectangle[] = [];
      for (let i = 0; i < 3; i++) {
        const sp = this.track(
          this.scene.add
            .rectangle(def.x, def.y, 12, 3, i % 2 === 0 ? 0xfacc15 : 0xf43f5e, 0)
            .setDepth(def.y + 15)
        );
        sparks.push(sp);
      }

      const rt: TurnstileRuntime = {
        def,
        phase: 'idle',
        angle: 0,
        ring,
        base,
        armsGfx,
        led,
        warnText,
        sparks,
        sparkTimer: 0,
      };
      this.drawTurnstileArms(rt);
      this.turnstiles.push(rt);
    }
  }

  private drawTurnstileArms(ts: TurnstileRuntime): void {
    const g = ts.armsGfx;
    g.clear();
    const { x, y } = ts.def;

    const armColor =
      ts.phase === 'active'
        ? 0xf43f5e
        : ts.phase === 'telegraph'
        ? 0xfacc15
        : ts.phase === 'stabilized'
        ? 0x34d399
        : 0x94a3b8;
    const armLen = ts.phase === 'active' ? 30 : 26;

    // Center hub
    g.fillStyle(0x1e293b, 1);
    g.fillCircle(x, y, 7);
    g.lineStyle(2, armColor, 1);
    g.strokeCircle(x, y, 7);

    // 3 rotating tripod turnstile arms
    g.lineStyle(ts.phase === 'active' ? 4 : 3, armColor, 0.96);
    for (let i = 0; i < 3; i++) {
      const a = ts.angle + (i * Math.PI * 2) / 3;
      const ex = x + Math.cos(a) * armLen;
      const ey = y + Math.sin(a) * armLen * 0.72;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(ex, ey);
      g.strokePath();

      // Glowing tip cap
      g.fillStyle(ts.phase === 'active' ? 0xfef08a : armColor, 1);
      g.fillCircle(ex, ey, ts.phase === 'active' ? 3.5 : 2.5);
    }
  }

  private buildPickups(): void {
    for (const def of SUBWAY_PICKUPS) {
      const isScrap = def.type === 'scrap_parts';
      const color = isScrap ? 0xfb923c : 0xfacc15;
      const frame = isScrap ? 3 : 0;

      const ring = this.track(
        this.scene.add
          .circle(def.x, def.y + 2, 13, color, 0.16)
          .setStrokeStyle(1.5, color, 0.78)
          .setDepth(def.y - 3)
      );
      const sprite = this.track(
        this.scene.add
          .sprite(def.x, def.y, 'loot_items', frame)
          .setScale(0.068)
          .setDepth(def.y)
      );

      this.pickups.push({
        def,
        collected: false,
        ring,
        sprite,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildSignalNode(): void {
    const { x, y } = SUBWAY_SIGNAL_NODE_POS;

    this.signalNodeRing = this.track(
      this.scene.add
        .circle(x, y + 8, 32, 0x22d3ee, 0.16)
        .setStrokeStyle(2.5, 0x22d3ee, 0.88)
        .setDepth(y - 10)
    );

    this.signalNodeSprite = this.track(
      this.scene.add
        .image(x, y, 'prop_signal_node')
        .setOrigin(0.5, 0.88)
        .setScale(0.42)
        .setDepth(y)
        .setInteractive({ useHandCursor: true })
    );
    this.signalNodeSprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      this.callbacks.onInteractableClicked('subway_signal_node');
    });

    const nodeCol = this.scene.add.rectangle(x, y - 6, 48, 32);
    nodeCol.setVisible(false);
    this.solids.add(nodeCol);

    this.signalNodeTag = this.track(
      this.scene.add
        .text(x, y - 94, '★ SIGNAL NODE #2', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#67e8f9',
          stroke: '#090f17',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(y + 40)
    );

    for (let i = 0; i < 4; i++) {
      const sp = this.track(
        this.scene.add
          .rectangle(x, y - 34, 18, 3, i % 2 === 0 ? 0x22d3ee : 0xf43f5e, 0.7)
          .setDepth(y + 25)
      );
      this.nodeSparks.push(sp);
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
      for (const p of this.pickups) {
        if (p.collected) {
          p.ring.setVisible(false);
          p.sprite.setVisible(false);
        }
      }
      for (const ts of this.turnstiles) {
        if (ts.phase === 'idle' || ts.phase === 'stabilized') {
          ts.warnText.setVisible(false);
        }
      }
    }
  }

  update(
    dt: number,
    partyUnits: Array<{ id: KidId; x: number; y: number; isLeader: boolean; ko: boolean }>,
    paused: boolean
  ): void {
    if (!this.visible) return;
    this.elapsed += dt;

    // Tick per-kid turnstile hit cooldowns
    for (const key of Object.keys(this.hitCooldownByKid) as KidId[]) {
      const rem = (this.hitCooldownByKid[key] ?? 0) - dt;
      if (rem <= 0) {
        delete this.hitCooldownByKid[key];
      } else {
        this.hitCooldownByKid[key] = rem;
      }
    }

    // 1. Overhead flickering fluorescent lights
    for (const light of this.lights) {
      if (this.nodeRecovered) {
        light.tube.setAlpha(0.88);
        light.pool.setAlpha(0.13);
      } else {
        const wave = Math.sin(this.elapsed * light.flickerSpeed + light.phase);
        const sputter = Math.sin(this.elapsed * (light.flickerSpeed * 2.3) + light.phase);
        const dim = wave > 0.84 && sputter > 0.2 ? 0.24 : 0.8 + wave * 0.12;
        light.tube.setAlpha(dim);
        light.pool.setAlpha(dim * 0.14);
      }
    }

    // 2. Signal Node #2 hover & glitch sparks
    const nodeBob = Math.sin(this.elapsed * 3.2) * 3.5;
    this.signalNodeSprite.setY(SUBWAY_SIGNAL_NODE_POS.y + nodeBob);
    this.signalNodeRing.setScale(0.92 + Math.sin(this.elapsed * 4.2) * 0.14);

    this.nodeSparkTimer -= dt;
    if (this.nodeSparkTimer <= 0) {
      this.nodeSparkTimer = 0.18;
      for (const sp of this.nodeSparks) {
        if (this.nodeRecovered) {
          sp.setAlpha(0);
        } else {
          sp.setPosition(
            SUBWAY_SIGNAL_NODE_POS.x + (Math.random() - 0.5) * 48,
            SUBWAY_SIGNAL_NODE_POS.y - 36 + (Math.random() - 0.5) * 42
          );
          sp.setAlpha(Math.random() > 0.35 ? 0.78 : 0);
        }
      }
    }

    // 3. Collectible Scrap Parts & Pocket Change pickups
    for (const p of this.pickups) {
      if (p.collected) continue;
      p.phase += dt * 4.0;
      const bob = Math.sin(p.phase) * 2.4;
      p.sprite.setY(p.def.y + bob);
      p.ring.setScale(0.9 + Math.sin(p.phase) * 0.14);

      if (!paused && partyUnits.length > 0) {
        const leader = partyUnits[0];
        if (Phaser.Math.Distance.Between(leader.x, leader.y, p.def.x, p.def.y) <= 34) {
          p.collected = true;
          this.pickupsCollected += 1;
          p.ring.setVisible(false);
          p.sprite.setVisible(false);
          this.audio.playPurchase();
          this.callbacks.onPickupCollected(
            p.def.type,
            p.def.amount,
            p.def.x,
            p.def.y
          );
        }
      }
    }

    // 4. Rogue Turnstiles cycle (idle -> telegraph -> active spin) & Energy drain check
    for (const ts of this.turnstiles) {
      if (this.nodeRecovered) {
        if (ts.phase !== 'stabilized') {
          ts.phase = 'stabilized';
          ts.ring.setFillStyle(0x34d399, 0.08).setStrokeStyle(2, 0x34d399, 0.55);
          ts.led.setFillStyle(0x34d399, 1);
          ts.warnText.setVisible(false);
          for (const sp of ts.sparks) sp.setAlpha(0);
          this.drawTurnstileArms(ts);
        }
        continue;
      }

      const cycleLen =
        ts.def.idleDuration + ts.def.telegraphDuration + ts.def.activeDuration;
      const t = (this.elapsed + ts.def.phaseOffset) % cycleLen;

      let nextPhase: TurnstilePhase = 'idle';
      if (t >= ts.def.idleDuration + ts.def.telegraphDuration) {
        nextPhase = 'active';
      } else if (t >= ts.def.idleDuration) {
        nextPhase = 'telegraph';
      }
      ts.phase = nextPhase;

      if (ts.phase === 'active') {
        ts.angle += dt * 11.5;
        const pulse = 0.72 + Math.sin(this.elapsed * 22) * 0.25;
        ts.ring
          .setFillStyle(0xf43f5e, 0.22)
          .setStrokeStyle(3, 0xf43f5e, pulse)
          .setScale(1.0 + Math.sin(this.elapsed * 18) * 0.07);
        ts.led.setFillStyle(0xf43f5e, 1);
        ts.warnText.setText('⚡ SPIN!').setColor('#fb7185').setVisible(true);
      } else if (ts.phase === 'telegraph') {
        ts.angle += dt * 2.2;
        const blink = Math.sin(this.elapsed * 28) > 0;
        ts.ring
          .setFillStyle(0xfacc15, blink ? 0.2 : 0.08)
          .setStrokeStyle(2.5, 0xfacc15, blink ? 0.98 : 0.45)
          .setScale(0.96 + (blink ? 0.08 : 0));
        ts.led.setFillStyle(0xfacc15, blink ? 1 : 0.35);
        ts.warnText.setText('! CHARGE').setColor('#fde047').setVisible(true);
      } else {
        ts.ring
          .setFillStyle(0x22d3ee, 0.06)
          .setStrokeStyle(1.5, 0x38bdf8, 0.4)
          .setScale(1);
        ts.led.setFillStyle(0x38bdf8, 0.85);
        ts.warnText.setVisible(false);
      }

      this.drawTurnstileArms(ts);

      // Spark particles during telegraph & active spin
      ts.sparkTimer -= dt;
      if (ts.sparkTimer <= 0) {
        ts.sparkTimer = ts.phase === 'active' ? 0.09 : 0.16;
        for (const sp of ts.sparks) {
          if (ts.phase === 'idle') {
            sp.setAlpha(0);
          } else {
            const rad = ts.phase === 'active' ? 30 : 22;
            const ang = Math.random() * Math.PI * 2;
            sp.setPosition(
              ts.def.x + Math.cos(ang) * rad,
              ts.def.y + Math.sin(ang) * rad * 0.75
            );
            sp.setFillStyle(
              ts.phase === 'active'
                ? Math.random() > 0.4
                  ? 0xf43f5e
                  : 0x22d3ee
                : 0xfacc15
            );
            sp.setAlpha(0.85);
          }
        }
      }

      // Active hazard collision: drain Battery (Energy) of any touching standing party member
      if (!paused && ts.phase === 'active') {
        for (const unit of partyUnits) {
          if (unit.ko) continue;
          if ((this.hitCooldownByKid[unit.id] ?? 0) > 0) continue;
          const dist = Phaser.Math.Distance.Between(
            unit.x,
            unit.y,
            ts.def.x,
            ts.def.y
          );
          if (dist <= ts.def.radius) {
            this.hitCooldownByKid[unit.id] = 0.95;
            this.turnstileHits += 1;
            this.callbacks.onTurnstileHit({
              kidId: unit.id,
              damage: ts.def.damage,
              turnstileX: ts.def.x,
              turnstileY: ts.def.y,
              isLeader: unit.isLeader,
            });
          }
        }
      }
    }
  }

  stabilizeSignalNode(): void {
    if (this.nodeRecovered) return;
    this.nodeRecovered = true;
    this.signalNodeRing
      .setFillStyle(0x34d399, 0.2)
      .setStrokeStyle(2.5, 0x34d399, 0.96);
    this.signalNodeTag.setText('✓ NODE #2 STABILIZED').setColor('#6ee7b7');
  }

  getNearbyInteractable(px: number, py: number): SubwayInteractableDef | null {
    let best: SubwayInteractableDef | null = null;
    let bestDist = Infinity;
    for (const item of SUBWAY_INTERACTABLES) {
      const d = Phaser.Math.Distance.Between(px, py, item.x, item.y);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  isNodeRecovered(): boolean {
    return this.nodeRecovered;
  }

  getPickupsCollected(): number {
    return this.pickupsCollected;
  }

  getTurnstileHits(): number {
    return this.turnstileHits;
  }

  getCollectedPickupIds(): string[] {
    return this.pickups.filter((p) => p.collected).map((p) => p.def.id);
  }

  restoreSavedState(state: {
    nodeRecovered: boolean;
    collectedPickupIds: string[];
  }): void {
    const collectedSet = new Set(state.collectedPickupIds);
    this.pickupsCollected = 0;
    for (const p of this.pickups) {
      p.collected = collectedSet.has(p.def.id);
      if (p.collected) {
        this.pickupsCollected += 1;
        p.ring.setVisible(false);
        p.sprite.setVisible(false);
      } else if (this.visible) {
        p.ring.setVisible(true);
        p.sprite.setVisible(true);
      }
    }
    if (state.nodeRecovered) {
      this.stabilizeSignalNode();
    }
  }
}
