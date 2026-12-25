import Phaser from 'phaser';
import { GameAudio } from '../audio';
import {
  ARCADE_BACK_DOOR_RECT,
  ARCADE_BACK_ROOM,
  ARCADE_CABINETS,
  ARCADE_HEIGHT,
  ARCADE_INTERACTABLES,
  ARCADE_NEON_SIGNS,
  ARCADE_PRESSURE_SWITCHES,
  ARCADE_SIGNAL_NODE_POS,
  ARCADE_SOLIDS,
  ARCADE_TOKENS,
  ARCADE_WIDTH,
  ArcadeInteractableDef,
} from '../data/arcadeMap';

export interface ArcadeLayerCallbacks {
  onTokenCollected: (value: number, x: number, y: number) => void;
  onPuzzleSolved: () => void;
  onHeroMachineClicked: (id: 'arcade_claw' | 'arcade_highscore' | 'arcade_signal_node') => void;
}

interface NeonSignRuntime {
  def: (typeof ARCADE_NEON_SIGNS)[number];
  bg: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  glow: Phaser.GameObjects.Rectangle;
}

interface TokenRuntime {
  id: string;
  x: number;
  y: number;
  value: number;
  collected: boolean;
  ring: Phaser.GameObjects.Arc;
  coin: Phaser.GameObjects.Arc;
  glint: Phaser.GameObjects.Rectangle;
  phase: number;
}

interface SwitchRuntime {
  id: string;
  x: number;
  y: number;
  radius: number;
  charge: number;
  wasLit: boolean;
  pad: Phaser.GameObjects.Rectangle;
  inner: Phaser.GameObjects.Rectangle;
  conduit: Phaser.GameObjects.Rectangle;
}

interface CabinetSpark {
  rect: Phaser.GameObjects.Rectangle;
  baseX: number;
  baseY: number;
  color: number;
  timer: number;
  period: number;
}

export class ArcadeDungeonLayer {
  private scene: Phaser.Scene;
  private audio: GameAudio;
  private solids: Phaser.Physics.Arcade.StaticGroup;
  private callbacks: ArcadeLayerCallbacks;

  private objects: Phaser.GameObjects.GameObject[] = [];
  private neonSigns: NeonSignRuntime[] = [];
  private tokens: TokenRuntime[] = [];
  private switches: SwitchRuntime[] = [];
  private cabinetSparks: CabinetSpark[] = [];
  private crtGlows: Phaser.GameObjects.Rectangle[] = [];

  private doorCollider!: Phaser.GameObjects.Rectangle;
  private doorLeftPanel!: Phaser.GameObjects.Rectangle;
  private doorRightPanel!: Phaser.GameObjects.Rectangle;
  private doorLockLight!: Phaser.GameObjects.Arc;
  private switchHintText!: Phaser.GameObjects.Text;

  private signalNodeSprite!: Phaser.GameObjects.Image;
  private signalNodeRing!: Phaser.GameObjects.Arc;
  private signalNodeTag!: Phaser.GameObjects.Text;

  private puzzleSolved = false;
  private nodeRecovered = false;
  private tokensCollected = 0;
  private switchesLitCount = 0;
  private elapsed = 0;
  private visible = false;

  constructor(
    scene: Phaser.Scene,
    audio: GameAudio,
    solids: Phaser.Physics.Arcade.StaticGroup,
    callbacks: ArcadeLayerCallbacks
  ) {
    this.scene = scene;
    this.audio = audio;
    this.solids = solids;
    this.callbacks = callbacks;

    this.ensureArcadeGroundTexture();
    this.buildFloorAndWalls();
    this.buildPressureSwitchesAndDoor();
    this.buildCabinetsAndHeroProps();
    this.buildNeonSigns();
    this.buildTokens();
    this.buildSignalNode();

    this.setVisible(false);
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  private ensureArcadeGroundTexture(): void {
    if (this.scene.textures.exists('arcade_ground')) return;
    const tex = this.scene.textures.createCanvas(
      'arcade_ground',
      ARCADE_WIDTH,
      ARCADE_HEIGHT
    );
    if (!tex) return;
    const ctx = tex.getContext();

    // 1. Deep midnight-violet arcade exterior fill
    ctx.fillStyle = '#090714';
    ctx.fillRect(0, 0, ARCADE_WIDTH, ARCADE_HEIGHT);

    // 2. Main Arcade Floor: classic 90s dark-indigo arcade carpet
    ctx.fillStyle = '#171232';
    ctx.fillRect(64, 348, ARCADE_WIDTH - 128, 548);

    // Subtle 32x32 carpet grid + retro neon confetti specks (magenta, cyan, gold)
    for (let y = 352; y < 896; y += 32) {
      for (let x = 64; x < ARCADE_WIDTH - 64; x += 32) {
        const hash = ((x * 2654435761) ^ (y * 2246822519)) >>> 0;
        if (hash % 3 === 0) {
          ctx.fillStyle = '#1c163d';
          ctx.fillRect(x, y, 32, 32);
        }
        if (hash % 5 === 0) {
          ctx.fillStyle = '#e879f9';
          ctx.fillRect(x + 6, y + 8, 5, 3);
        } else if (hash % 7 === 0) {
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(x + 18, y + 14, 4, 4);
        } else if (hash % 11 === 0) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(x + 10, y + 22, 6, 2);
        }
      }
    }

    // Center aisle neon carpet runner leading from entrance to pressure switches
    ctx.fillStyle = '#221a4a';
    ctx.fillRect(468, 354, 184, 538);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.fillRect(468, 354, 4, 538);
    ctx.fillRect(648, 354, 4, 538);

    // Floor glitch-cable traces connecting Claw Machine (west) & High-Score Cabinet (east) to the Back Room
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(210, 486);
    ctx.lineTo(210, 404);
    ctx.lineTo(514, 404);
    ctx.lineTo(514, 348);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(910, 486);
    ctx.lineTo(910, 404);
    ctx.lineTo(606, 404);
    ctx.lineTo(606, 348);
    ctx.stroke();

    // 3. Back Room interior floor (dark metallic server-room tile grid)
    ctx.fillStyle = '#111827';
    ctx.fillRect(
      ARCADE_BACK_ROOM.x,
      ARCADE_BACK_ROOM.y,
      ARCADE_BACK_ROOM.w,
      ARCADE_BACK_ROOM.h
    );
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    for (let x = ARCADE_BACK_ROOM.x; x <= ARCADE_BACK_ROOM.x + ARCADE_BACK_ROOM.w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, ARCADE_BACK_ROOM.y);
      ctx.lineTo(x, ARCADE_BACK_ROOM.y + ARCADE_BACK_ROOM.h);
      ctx.stroke();
    }
    for (let y = ARCADE_BACK_ROOM.y; y <= ARCADE_BACK_ROOM.y + ARCADE_BACK_ROOM.h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(ARCADE_BACK_ROOM.x, y);
      ctx.lineTo(ARCADE_BACK_ROOM.x + ARCADE_BACK_ROOM.w, y);
      ctx.stroke();
    }

    // Glowing server floor pad beneath Signal Node #1
    ctx.fillStyle = 'rgba(34, 211, 238, 0.12)';
    ctx.beginPath();
    ctx.arc(ARCADE_SIGNAL_NODE_POS.x, ARCADE_SIGNAL_NODE_POS.y + 8, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 4. Walls & Partition Masonry with Neon Trim Baseboards
    const drawWallBlock = (x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#2e2766';
      ctx.fillRect(x + 4, y + 4, Math.max(0, w - 8), Math.max(0, h - 14));
      ctx.strokeStyle = '#0f0c24';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      // Neon cyan lower trim strip
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(x + 2, y + h - 5, Math.max(0, w - 4), 3);
    };

    for (const s of ARCADE_SOLIDS) {
      if (s.id === 'arc_counter_sw') continue;
      drawWallBlock(s.x, s.y, s.w, s.h);
    }

    // 5. SW Token Exchange Counter
    ctx.fillStyle = '#312e81';
    ctx.fillRect(96, 774, 132, 56);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(102, 780, 120, 18);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(97, 775, 130, 54);

    // 6. South Exit Doorway Mat ("EXIT TO OAKRIDGE")
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(496, 864, 128, 38);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.strokeRect(498, 866, 124, 34);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.2)';
    ctx.fillRect(502, 870, 116, 26);

    tex.refresh();
  }

  private buildFloorAndWalls(): void {
    this.track(
      this.scene.add.image(0, 0, 'arcade_ground').setOrigin(0, 0).setDepth(-100)
    );

    // Exit mat label
    this.track(
      this.scene.add
        .text(560, 883, '▼ EXIT TO OAKRIDGE ▼', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#6ee7b7',
        })
        .setOrigin(0.5, 0.5)
        .setDepth(-20)
    );

    // Static collision walls
    for (const s of ARCADE_SOLIDS) {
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

  private buildPressureSwitchesAndDoor(): void {
    // Locked Back Room door collider
    this.doorCollider = this.scene.add.rectangle(
      ARCADE_BACK_DOOR_RECT.x + ARCADE_BACK_DOOR_RECT.w / 2,
      ARCADE_BACK_DOOR_RECT.y + ARCADE_BACK_DOOR_RECT.h / 2,
      ARCADE_BACK_DOOR_RECT.w,
      ARCADE_BACK_DOOR_RECT.h
    );
    this.doorCollider.setVisible(false);
    this.solids.add(this.doorCollider);

    // Visual double security door panels
    this.doorLeftPanel = this.track(
      this.scene.add
        .rectangle(530, 329, 60, 42, 0x334155, 1)
        .setStrokeStyle(2, 0xfb7185, 0.95)
        .setDepth(348)
    );
    this.doorRightPanel = this.track(
      this.scene.add
        .rectangle(590, 329, 60, 42, 0x334155, 1)
        .setStrokeStyle(2, 0xfb7185, 0.95)
        .setDepth(348)
    );
    this.doorLockLight = this.track(
      this.scene.add.circle(560, 329, 7, 0xf43f5e, 1).setDepth(350)
    );

    // 3 linked glowing floor pressure switches + power conduits to the door
    for (const sw of ARCADE_PRESSURE_SWITCHES) {
      const conduitHeight = sw.y - 348;
      const conduit = this.track(
        this.scene.add
          .rectangle(sw.x, 348 + conduitHeight / 2, 5, conduitHeight, 0x334155, 0.85)
          .setDepth(-30)
      );
      const pad = this.track(
        this.scene.add
          .rectangle(sw.x, sw.y, 38, 38, 0x1e293b, 0.95)
          .setStrokeStyle(2.5, 0x38bdf8, 0.8)
          .setDepth(-25)
      );
      const inner = this.track(
        this.scene.add
          .rectangle(sw.x, sw.y, 22, 22, 0x0ea5e9, 0.25)
          .setDepth(-24)
      );
      this.switches.push({
        id: sw.id,
        x: sw.x,
        y: sw.y,
        radius: sw.radius,
        charge: 0,
        wasLit: false,
        pad,
        inner,
        conduit,
      });
    }

    this.switchHintText = this.track(
      this.scene.add
        .text(560, 474, 'STEP TOGETHER (0/3)', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#7dd3fc',
          stroke: '#090714',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(-20)
    );
  }

  private buildCabinetsAndHeroProps(): void {
    for (const cab of ARCADE_CABINETS) {
      // Drop shadow
      this.track(
        this.scene.add
          .ellipse(cab.x, cab.y - 2, cab.isHero ? 68 : 54, 18, 0x05030c, 0.55)
          .setDepth(cab.y - 4)
      );

      const sprite = this.track(
        this.scene.add.image(cab.x, cab.y, cab.key, cab.frame)
      );
      sprite.setOrigin(0.5, 0.95);
      sprite.setScale(cab.scale);
      if (cab.flipX) sprite.setFlipX(true);
      sprite.setDepth(cab.y);

      // Solid collider footprint
      const col = this.scene.add.rectangle(
        cab.x + cab.collider.offsetX,
        cab.y + cab.collider.offsetY,
        cab.collider.width,
        cab.collider.height
      );
      col.setVisible(false);
      this.solids.add(col);

      // Ambient CRT floor glow spill in front of each buzzing cabinet
      const glow = this.track(
        this.scene.add
          .rectangle(cab.x, cab.y + 8, cab.isHero ? 56 : 40, 14, cab.buzzColor, 0.16)
          .setDepth(-18)
      );
      this.crtGlows.push(glow);

      // Buzzing static sparks on cabinets (extra intense on Claw Machine & High-Score Cabinet)
      const sparkCount = cab.isHero ? 4 : 1;
      for (let i = 0; i < sparkCount; i++) {
        const spark = this.track(
          this.scene.add
            .rectangle(cab.x, cab.y - 46, 16, 3, cab.buzzColor, 0.7)
            .setDepth(cab.y + 20)
        );
        this.cabinetSparks.push({
          rect: spark,
          baseX: cab.x,
          baseY: cab.y - 48,
          color: cab.buzzColor,
          timer: Math.random() * 0.5,
          period: cab.isHero ? 0.16 + Math.random() * 0.25 : 0.35 + Math.random() * 0.5,
        });
      }

      // Hero interactive machines get glowing rings, tags, and click-to-inspect
      if (cab.isHero) {
        const ringColor = cab.isHero === 'claw' ? 0xe879f9 : 0x22d3ee;
        const ring = this.track(
          this.scene.add
            .circle(cab.x, cab.y + 4, 24, ringColor, 0.14)
            .setStrokeStyle(2, ringColor, 0.8)
            .setDepth(-15)
        );
        this.scene.tweens.add({
          targets: ring,
          scaleX: 1.3,
          scaleY: 1.3,
          alpha: 0.25,
          duration: 1100,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });

        const tagLabel =
          cab.isHero === 'claw' ? '★ OLD CLAW MACHINE' : '★ HIGH-SCORE CABINET';
        const tagY = cab.y - 116;
        const txt = this.track(
          this.scene.add
            .text(cab.x, tagY, tagLabel, {
              fontFamily: 'Silkscreen, monospace',
              fontSize: '9px',
              fontStyle: 'bold',
              color: cab.isHero === 'claw' ? '#f5d0fe' : '#a5f3fc',
            })
            .setOrigin(0.5, 0.5)
            .setDepth(cab.y + 30)
        );
        const bg = this.track(this.scene.add.graphics().setDepth(cab.y + 29));
        const bw = txt.width + 12;
        const bh = 17;
        bg.fillStyle(0x090714, 0.92);
        bg.fillRoundedRect(cab.x - bw / 2, tagY - bh / 2, bw, bh, 4);
        bg.lineStyle(1.5, ringColor, 0.9);
        bg.strokeRoundedRect(cab.x - bw / 2, tagY - bh / 2, bw, bh, 4);

        sprite.setInteractive({ useHandCursor: true });
        sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          pointer.event?.stopPropagation?.();
          this.callbacks.onHeroMachineClicked(
            cab.isHero === 'claw' ? 'arcade_claw' : 'arcade_highscore'
          );
        });
      }
    }
  }

  private buildNeonSigns(): void {
    for (const def of ARCADE_NEON_SIGNS) {
      const text = this.track(
        this.scene.add
          .text(def.x, def.y, def.text, {
            fontFamily: 'Silkscreen, monospace',
            fontSize: '10px',
            fontStyle: 'bold',
            color: def.color,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(2100)
      );

      const bw = text.width + 16;
      const bh = 20;
      const glow = this.track(
        this.scene.add
          .rectangle(def.x, def.y, bw + 12, bh + 10, def.colorHex, 0.16)
          .setDepth(2098)
      );
      const bg = this.track(this.scene.add.graphics().setDepth(2099));
      bg.fillStyle(0x090714, 0.92);
      bg.fillRoundedRect(def.x - bw / 2, def.y - bh / 2, bw, bh, 4);
      bg.lineStyle(1.8, def.colorHex, 0.95);
      bg.strokeRoundedRect(def.x - bw / 2, def.y - bh / 2, bw, bh, 4);

      this.neonSigns.push({ def, bg, text, glow });
    }
  }

  private buildTokens(): void {
    for (const t of ARCADE_TOKENS) {
      const ring = this.track(
        this.scene.add
          .circle(t.x, t.y, 11, 0xfacc15, 0.18)
          .setStrokeStyle(1.5, 0xfde047, 0.7)
          .setDepth(t.y - 3)
      );
      const coin = this.track(
        this.scene.add
          .circle(t.x, t.y, 6, 0xfacc15, 1)
          .setStrokeStyle(1.5, 0x92400e, 1)
          .setDepth(t.y - 1)
      );
      const glint = this.track(
        this.scene.add
          .rectangle(t.x - 1, t.y - 1, 3, 3, 0xfef9c3, 0.95)
          .setDepth(t.y)
      );
      this.tokens.push({
        id: t.id,
        x: t.x,
        y: t.y,
        value: t.value,
        collected: false,
        ring,
        coin,
        glint,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildSignalNode(): void {
    const { x, y } = ARCADE_SIGNAL_NODE_POS;

    this.signalNodeRing = this.track(
      this.scene.add
        .circle(x, y + 6, 30, 0x22d3ee, 0.16)
        .setStrokeStyle(2.5, 0x22d3ee, 0.85)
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
      this.callbacks.onHeroMachineClicked('arcade_signal_node');
    });

    const nodeCol = this.scene.add.rectangle(x, y - 6, 48, 32);
    nodeCol.setVisible(false);
    this.solids.add(nodeCol);

    this.signalNodeTag = this.track(
      this.scene.add
        .text(x, y - 94, '★ SIGNAL NODE #1', {
          fontFamily: 'Silkscreen, monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#67e8f9',
          stroke: '#090714',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(y + 40)
    );
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    for (const obj of this.objects) {
      if ('setVisible' in obj && typeof (obj as { setVisible: (v: boolean) => void }).setVisible === 'function') {
        (obj as { setVisible: (v: boolean) => void }).setVisible(visible);
      }
    }
    // Keep collected tokens hidden even when entering arcade again
    if (visible) {
      for (const tok of this.tokens) {
        if (tok.collected) {
          tok.ring.setVisible(false);
          tok.coin.setVisible(false);
          tok.glint.setVisible(false);
        }
      }
    }
  }

  update(dt: number, partyPositions: Array<{ x: number; y: number }>, paused: boolean): void {
    if (!this.visible) return;
    this.elapsed += dt;

    // 1. Flickering neon signs
    for (let i = 0; i < this.neonSigns.length; i++) {
      const sign = this.neonSigns[i];
      const wave = Math.sin(this.elapsed * sign.def.flickerSpeed + i * 2.1);
      const glitchDip = wave > 0.92 ? 0.32 : 0.94 + Math.sin(this.elapsed * 4 + i) * 0.06;
      sign.text.setAlpha(glitchDip);
      sign.glow.setAlpha(glitchDip * 0.22);
    }

    // 2. Buzzing cabinet CRT floor glow & static sparks
    this.crtGlows.forEach((g, idx) => {
      const pulse = 0.12 + (Math.sin(this.elapsed * 8 + idx * 1.4) + 1) * 0.06;
      g.setAlpha(this.nodeRecovered ? pulse * 0.5 : pulse);
    });

    for (const sp of this.cabinetSparks) {
      sp.timer -= dt;
      if (sp.timer <= 0) {
        sp.timer = sp.period;
        if (this.nodeRecovered) {
          sp.rect.setAlpha(0);
        } else {
          sp.rect.setPosition(
            sp.baseX + (Math.random() - 0.5) * 44,
            sp.baseY + (Math.random() - 0.5) * 38
          );
          sp.rect.setAlpha(Math.random() > 0.35 ? 0.72 : 0);
        }
      }
    }

    // 3. Signal Node #1 hover & aura pulse
    const nodeBob = Math.sin(this.elapsed * 3.2) * 3.5;
    this.signalNodeSprite.setY(ARCADE_SIGNAL_NODE_POS.y + nodeBob);
    const ringScale = 0.92 + Math.sin(this.elapsed * 4.2) * 0.14;
    this.signalNodeRing.setScale(ringScale);

    // 4. Scattered arcade tokens bob & pickup
    for (const tok of this.tokens) {
      if (tok.collected) continue;
      tok.phase += dt * 4.2;
      const bob = Math.sin(tok.phase) * 2.2;
      tok.coin.setY(tok.y + bob);
      tok.glint.setY(tok.y - 1 + bob);
      tok.ring.setScale(0.9 + Math.sin(tok.phase) * 0.14);

      if (!paused && partyPositions.length > 0) {
        const leader = partyPositions[0];
        if (Phaser.Math.Distance.Between(leader.x, leader.y, tok.x, tok.y) <= 32) {
          tok.collected = true;
          this.tokensCollected += 1;
          tok.ring.setVisible(false);
          tok.coin.setVisible(false);
          tok.glint.setVisible(false);
          this.audio.playPurchase();
          this.callbacks.onTokenCollected(tok.value, tok.x, tok.y);
        }
      }
    }

    // 5. Pressure-switch tile puzzle (party steps across all 3 tiles together)
    if (!this.puzzleSolved && !paused) {
      let litCount = 0;
      let newlyLit = false;

      for (const sw of this.switches) {
        let stepped = false;
        for (const p of partyPositions) {
          if (Phaser.Math.Distance.Between(p.x, p.y, sw.x, sw.y) <= sw.radius) {
            stepped = true;
            break;
          }
        }
        if (stepped) {
          sw.charge = 1.65; // generous latch so the 5-kid caterpillar syncs cleanly
        } else {
          sw.charge = Math.max(0, sw.charge - dt);
        }

        const isLit = sw.charge > 0;
        if (isLit) {
          litCount += 1;
          if (!sw.wasLit) {
            newlyLit = true;
          }
        }
        sw.wasLit = isLit;

        if (isLit) {
          sw.pad.setFillStyle(0x065f46, 0.98).setStrokeStyle(3, 0x34d399, 1);
          sw.inner.setFillStyle(0x34d399, 0.85);
          sw.conduit.setFillStyle(0x34d399, 0.95);
        } else {
          sw.pad.setFillStyle(0x1e293b, 0.95).setStrokeStyle(2.5, 0x38bdf8, 0.75);
          sw.inner.setFillStyle(0x0ea5e9, 0.22);
          sw.conduit.setFillStyle(0x334155, 0.8);
        }
      }

      this.switchesLitCount = litCount;
      if (newlyLit && litCount < this.switches.length) {
        this.audio.playSwitchTile(litCount);
      }

      this.switchHintText.setText(
        litCount > 0 ? `SYNCING (${litCount}/3)` : 'STEP TOGETHER (0/3)'
      );
      this.switchHintText.setColor(litCount > 0 ? '#6ee7b7' : '#7dd3fc');

      if (litCount >= this.switches.length) {
        this.unlockBackRoom();
      }
    }
  }

  private unlockBackRoom(): void {
    if (this.puzzleSolved) return;
    this.puzzleSolved = true;
    this.switchesLitCount = this.switches.length;

    // Lock all 3 pads & conduits bright gold-emerald
    for (const sw of this.switches) {
      sw.pad.setFillStyle(0x065f46, 1).setStrokeStyle(3, 0xfde047, 1);
      sw.inner.setFillStyle(0xfde047, 0.9);
      sw.conduit.setFillStyle(0xfde047, 1);
    }
    this.switchHintText.setText('✓ BACK ROOM UNLOCKED!').setColor('#fde047');

    // Disable solid door physics body
    const body = this.doorCollider.body as Phaser.Physics.Arcade.StaticBody | null;
    if (body) {
      body.enable = false;
    }

    // Slide security door panels open + green unlock light
    this.doorLockLight.setFillStyle(0x34d399, 1);
    this.scene.tweens.add({
      targets: this.doorLeftPanel,
      x: 472,
      alpha: 0.4,
      duration: 480,
      ease: 'Cubic.easeOut',
    });
    this.scene.tweens.add({
      targets: this.doorRightPanel,
      x: 648,
      alpha: 0.4,
      duration: 480,
      ease: 'Cubic.easeOut',
    });
    this.scene.tweens.add({
      targets: this.doorLockLight,
      alpha: 0,
      duration: 360,
    });

    // Update Back Room neon sign to bright emerald OPEN
    const backSign = this.neonSigns.find((s) => s.def.isBackRoomSign);
    if (backSign) {
      backSign.text.setText('BACK ROOM • OPEN').setColor('#34d399');
      const bw = backSign.text.width + 16;
      const bh = 20;
      backSign.bg.clear();
      backSign.bg.fillStyle(0x090714, 0.92);
      backSign.bg.fillRoundedRect(backSign.def.x - bw / 2, backSign.def.y - bh / 2, bw, bh, 4);
      backSign.bg.lineStyle(1.8, 0x34d399, 0.95);
      backSign.bg.strokeRoundedRect(backSign.def.x - bw / 2, backSign.def.y - bh / 2, bw, bh, 4);
      backSign.glow.setFillStyle(0x34d399, 0.22);
    }

    this.scene.cameras.main.shake(180, 0.005);
    this.audio.playDoorUnlock();
    this.callbacks.onPuzzleSolved();
  }

  stabilizeSignalNode(): void {
    if (this.nodeRecovered) return;
    this.nodeRecovered = true;
    this.signalNodeRing
      .setFillStyle(0x34d399, 0.18)
      .setStrokeStyle(2.5, 0x34d399, 0.95);
    this.signalNodeTag.setText('✓ NODE #1 STABILIZED').setColor('#6ee7b7');
  }

  getNearbyInteractable(px: number, py: number): ArcadeInteractableDef | null {
    let best: ArcadeInteractableDef | null = null;
    let bestDist = Infinity;
    for (const item of ARCADE_INTERACTABLES) {
      if (item.id === 'arcade_backroom_door' && this.puzzleSolved) continue;
      if (item.id === 'arcade_signal_node' && !this.puzzleSolved) continue;
      const d = Phaser.Math.Distance.Between(px, py, item.x, item.y);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  isPuzzleSolved(): boolean {
    return this.puzzleSolved;
  }

  getSwitchesLitCount(): number {
    return this.switchesLitCount;
  }

  getTokensCollected(): number {
    return this.tokensCollected;
  }

  getCollectedTokenIds(): string[] {
    return this.tokens.filter((t) => t.collected).map((t) => t.id);
  }

  isNodeRecovered(): boolean {
    return this.nodeRecovered;
  }

  restoreSavedState(opts: {
    puzzleSolved: boolean;
    nodeRecovered: boolean;
    collectedTokenIds: string[];
  }): void {
    const collectedSet = new Set(opts.collectedTokenIds);
    this.tokensCollected = 0;
    for (const tok of this.tokens) {
      if (collectedSet.has(tok.id)) {
        tok.collected = true;
        tok.ring.setVisible(false);
        tok.coin.setVisible(false);
        tok.glint.setVisible(false);
        this.tokensCollected++;
      } else {
        tok.collected = false;
        tok.ring.setVisible(this.visible);
        tok.coin.setVisible(this.visible);
        tok.glint.setVisible(this.visible);
      }
    }

    if (opts.puzzleSolved && !this.puzzleSolved) {
      this.puzzleSolved = true;
      this.switchesLitCount = 3;
      for (const sw of this.switches) {
        sw.charge = 1;
        sw.wasLit = true;
        sw.pad.setFillStyle(0x064e3b, 0.95).setStrokeStyle(2.5, 0x34d399, 1);
        sw.inner.setFillStyle(0x34d399, 0.95);
        sw.conduit.setFillStyle(0x34d399, 0.95);
      }
      if (this.doorCollider?.body) {
        (this.doorCollider.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      }
      this.doorLeftPanel.setX(ARCADE_BACK_DOOR_RECT.x - 16).setAlpha(0.4);
      this.doorRightPanel
        .setX(ARCADE_BACK_DOOR_RECT.x + ARCADE_BACK_DOOR_RECT.w + 16)
        .setAlpha(0.4);
      this.doorLockLight.setAlpha(0);
      this.switchHintText
        .setText('✓ BACK ROOM UNLOCKED! ENTER TO RECOVER SIGNAL NODE #1')
        .setColor('#6ee7b7');
      const backSign = this.neonSigns.find((s) => s.def.isBackRoomSign);
      if (backSign) {
        backSign.text.setText('BACK ROOM • OPEN').setColor('#34d399');
      }
    }

    if (opts.nodeRecovered && !this.nodeRecovered) {
      this.stabilizeSignalNode();
    }
  }
}
