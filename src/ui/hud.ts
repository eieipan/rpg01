import { MUSIC_TRACK_LABELS } from '../audio';
import { STATUS_EFFECT_META } from '../data/enemies';
import { MODERN_STATS, PARTY_BY_ID, PARTY_KIDS } from '../data/party';
import {
  getAllTraits,
  getStatBarScale,
  getXpForNextLevel,
  MAX_LEVEL,
} from '../data/progression';
import { formatSaveTimestamp } from '../data/saveSystem';
import {
  CORNER_STORE_ITEMS,
  createInitialGearTiers,
  getDiscountedPrice,
  getFamilyDiscountPercent,
  getGearCurrentName,
  getGearTierBonus,
  MAX_GEAR_TIER,
  MODERN_GEAR_SLOTS,
} from '../data/shops';
import { SPEAKER_PROFILES } from '../data/story';
import {
  ActiveStatusView,
  BossHudSnapshot,
  CombatHudSnapshot,
  DialogueLine,
  EpilogueSummary,
  GearSlotId,
  KidId,
  KidProfile,
  KidStats,
  LandmarkZone,
  LevelUpEvent,
  MusicMode,
  MusicTrackId,
  PassiveTrait,
  PayphoneKioskDef,
  QuestItem,
  SaveSlotSummary,
  ShopId,
  ShopItemId,
  StatKey,
} from '../types';

export interface HudCallbacks {
  onStartGame: () => void;
  onContinueSavedGame: () => void;
  onSelectLeadKid: (id: KidId) => void;
  onTogglePartyModal: (open: boolean) => void;
  onToggleMute: () => boolean;
  onCycleMusicMode: () => void;
  onInteract: () => void;
  onAdvanceDialogue: () => void;
  onSkipCutscene: () => void;
  onToggleQuestLog: () => void;
  onUseSkill: (slot: 0 | 1) => void;
  onUseHealItem: () => void;
  onUseBatteryPack: () => void;
  onDismissLevelUp: () => void;
  onCloseShop: () => void;
  onBuyShopItem: (itemId: ShopItemId) => boolean;
  onUseShopConsumable: (itemId: 'energy_bar' | 'cocoa_thermos') => boolean;
  onUpgradeGear: (slotId: GearSlotId) => boolean;
  onCloseKiosk: () => void;
  onSaveAtKiosk: () => void;
  onLoadAtKiosk: () => void;
  onCloseCredits: () => void;
}

const STAT_META_BY_KEY = MODERN_STATS.reduce((acc, m) => {
  acc[m.key] = m;
  return acc;
}, {} as Record<StatKey, (typeof MODERN_STATS)[number]>);

export class GameHud {
  private callbacks: HudCallbacks;
  private activeKidId: KidId = 'leo';
  private inspectedKidId: KidId = 'leo';
  private modalOpen = false;
  private activeShop: ShopId | null = null;
  private kioskOpen = false;
  private creditsOpen = false;
  private levelUpOpen = false;
  private titleVisible = true;
  private dialogueOpen = false;
  private cutsceneMode = false;
  private questLogExpanded = false;
  private isTouch = false;
  private lastCombatSnapshot: CombatHudSnapshot | null = null;
  private toastTimeout: number | null = null;
  private questPulseTimeout: number | null = null;

  // Typewriter dialogue state
  private typewriterFullText = '';
  private typewriterVisibleChars = 0;
  private typewriterElapsed = 0;
  private typewriterPitch = 440;
  private typewriterGlitchy = false;
  private typewriterHasMore = false;
  private readonly charsPerSecond = 44;

  // Cached DOM references
  private titleOverlay: HTMLElement;
  private startBtn: HTMLButtonElement;
  private titleContinueBtn: HTMLButtonElement;
  private hudRoot: HTMLElement;
  private cutsceneTopBar: HTMLElement;
  private cutsceneBottomBar: HTMLElement;
  private cutsceneTitleBanner: HTMLElement;
  private activePortrait: HTMLImageElement;
  private activeName: HTMLElement;
  private activeLevel: HTMLElement;
  private activeRole: HTMLElement;
  private activeStatusRow: HTMLElement;
  private energyText: HTMLElement;
  private energyBar: HTMLElement;
  private focusText: HTMLElement;
  private focusBar: HTMLElement;
  private xpText: HTMLElement;
  private xpBar: HTMLElement;
  private quickSwitchBar: HTMLElement;
  private zoneBanner: HTMLElement;
  private zoneLabel: HTMLElement;
  private coinsVal: HTMLElement;
  private scrapVal: HTMLElement;
  private partyBtn: HTMLButtonElement;
  private musicTrackBtn: HTMLButtonElement;
  private muteBtn: HTMLButtonElement;
  private questTracker: HTMLElement;
  private questToggleBtn: HTMLButtonElement;
  private questActiveTitle: HTMLElement;
  private questChevron: HTMLElement;
  private questListEl: HTMLElement;
  private interactPrompt: HTMLButtonElement;
  private interactText: HTMLElement;
  private dialogueBox: HTMLElement;
  private dialoguePortraitWrap: HTMLElement;
  private dialoguePortrait: HTMLImageElement;
  private dialogueSpeaker: HTMLElement;
  private dialogueMood: HTMLElement;
  private dialogueSkipBtn: HTMLButtonElement;
  private dialogueBody: HTMLElement;
  private dialogueProgress: HTMLElement;
  private dialogueHint: HTMLElement;
  private combatBar: HTMLElement;
  private combatStatusPill: HTMLElement;
  private skillBtn0: HTMLButtonElement;
  private skillBtn1: HTMLButtonElement;
  private healBtn: HTMLButtonElement;
  private batteryBtn: HTMLButtonElement;
  private toastEl: HTMLElement;
  private modalBackdrop: HTMLElement;
  private modalTabs: HTMLElement;
  private modalDetail: HTMLElement;
  private modalCloseBtn: HTMLButtonElement;
  private shopBackdrop: HTMLElement;
  private shopCard: HTMLElement;
  private shopKeeperPortrait: HTMLImageElement;
  private shopTitle: HTMLElement;
  private shopSubtitle: HTMLElement;
  private shopCoinsVal: HTMLElement;
  private shopScrapPill: HTMLElement;
  private shopScrapVal: HTMLElement;
  private shopBanner: HTMLElement;
  private shopBody: HTMLElement;
  private shopFooter: HTMLElement;
  private shopCloseBtn: HTMLButtonElement;
  private kioskBackdrop: HTMLElement;
  private kioskTitle: HTMLElement;
  private kioskSubtitle: HTMLElement;
  private kioskChargeBanner: HTMLElement;
  private kioskSaveTime: HTMLElement;
  private kioskSaveSummary: HTMLElement;
  private kioskFeedback: HTMLElement;
  private kioskSaveBtn: HTMLButtonElement;
  private kioskLoadBtn: HTMLButtonElement;
  private kioskCloseBtn: HTMLButtonElement;
  private creditsOverlay: HTMLElement;
  private creditsStatsGrid: HTMLElement;
  private creditsContinueBtn: HTMLButtonElement;
  private levelUpBackdrop: HTMLElement;
  private levelUpCards: HTMLElement;
  private levelUpCloseBtn: HTMLButtonElement;
  private bossBar: HTMLElement;
  private bossName: HTMLElement;
  private bossPhase: HTMLElement;
  private bossHpFill: HTMLElement;
  private bossHpVal: HTMLElement;
  private bossShieldFill: HTMLElement;
  private bossShieldVal: HTMLElement;
  private bossNodes: HTMLElement;
  private bossHint: HTMLElement;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;
    this.isTouch =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches;

    this.titleOverlay = document.getElementById('title-overlay')!;
    this.startBtn = document.getElementById('btn-start') as HTMLButtonElement;
    this.titleContinueBtn = document.getElementById(
      'btn-title-continue'
    ) as HTMLButtonElement;
    this.hudRoot = document.getElementById('hud-root')!;
    this.cutsceneTopBar = document.getElementById('cutscene-letterbox-top')!;
    this.cutsceneBottomBar = document.getElementById('cutscene-letterbox-bottom')!;
    this.cutsceneTitleBanner = document.getElementById('cutscene-title-banner')!;
    this.activePortrait = document.getElementById(
      'hud-portrait'
    ) as HTMLImageElement;
    this.activeName = document.getElementById('hud-kid-name')!;
    this.activeLevel = document.getElementById('hud-kid-level')!;
    this.activeRole = document.getElementById('hud-kid-role')!;
    this.activeStatusRow = document.getElementById('hud-status-row')!;
    this.energyText = document.getElementById('hud-energy-val')!;
    this.energyBar = document.getElementById('hud-energy-fill')!;
    this.focusText = document.getElementById('hud-focus-val')!;
    this.focusBar = document.getElementById('hud-focus-fill')!;
    this.xpText = document.getElementById('hud-xp-val')!;
    this.xpBar = document.getElementById('hud-xp-fill')!;
    this.quickSwitchBar = document.getElementById('hud-quick-switch')!;
    this.zoneBanner = document.getElementById('hud-zone-banner')!;
    this.zoneLabel = document.getElementById('hud-zone-label')!;
    this.coinsVal = document.getElementById('hud-coins-val')!;
    this.scrapVal = document.getElementById('hud-scrap-val')!;
    this.partyBtn = document.getElementById('btn-party') as HTMLButtonElement;
    this.musicTrackBtn = document.getElementById(
      'btn-music-track'
    ) as HTMLButtonElement;
    this.muteBtn = document.getElementById('btn-mute') as HTMLButtonElement;
    this.questTracker = document.getElementById('hud-quest-tracker')!;
    this.questToggleBtn = document.getElementById(
      'btn-quest-toggle'
    ) as HTMLButtonElement;
    this.questActiveTitle = document.getElementById('hud-quest-active-title')!;
    this.questChevron = document.getElementById('hud-quest-chevron')!;
    this.questListEl = document.getElementById('hud-quest-list')!;
    this.interactPrompt = document.getElementById(
      'hud-interact-btn'
    ) as HTMLButtonElement;
    this.interactText = document.getElementById('hud-interact-text')!;
    this.dialogueBox = document.getElementById('hud-dialogue')!;
    this.dialoguePortraitWrap = document.getElementById(
      'hud-dialogue-portrait-wrap'
    )!;
    this.dialoguePortrait = document.getElementById(
      'hud-dialogue-portrait'
    ) as HTMLImageElement;
    this.dialogueSpeaker = document.getElementById('hud-dialogue-speaker')!;
    this.dialogueMood = document.getElementById('hud-dialogue-mood')!;
    this.dialogueSkipBtn = document.getElementById(
      'btn-dialogue-skip'
    ) as HTMLButtonElement;
    this.dialogueBody = document.getElementById('hud-dialogue-body')!;
    this.dialogueProgress = document.getElementById('hud-dialogue-progress')!;
    this.dialogueHint = document.getElementById('hud-dialogue-hint')!;
    this.combatBar = document.getElementById('hud-combat-bar')!;
    this.combatStatusPill = document.getElementById('hud-combat-status')!;
    this.skillBtn0 = document.getElementById(
      'btn-skill-0'
    ) as HTMLButtonElement;
    this.skillBtn1 = document.getElementById(
      'btn-skill-1'
    ) as HTMLButtonElement;
    this.healBtn = document.getElementById('btn-heal-item') as HTMLButtonElement;
    this.batteryBtn = document.getElementById(
      'btn-battery-item'
    ) as HTMLButtonElement;
    this.toastEl = document.getElementById('hud-toast')!;
    this.modalBackdrop = document.getElementById('party-modal-backdrop')!;
    this.modalTabs = document.getElementById('party-modal-tabs')!;
    this.modalDetail = document.getElementById('party-modal-detail')!;
    this.modalCloseBtn = document.getElementById(
      'btn-close-party'
    ) as HTMLButtonElement;
    this.shopBackdrop = document.getElementById('shop-modal-backdrop')!;
    this.shopCard = document.getElementById('shop-modal-card')!;
    this.shopKeeperPortrait = document.getElementById(
      'shop-keeper-portrait'
    ) as HTMLImageElement;
    this.shopTitle = document.getElementById('shop-modal-title')!;
    this.shopSubtitle = document.getElementById('shop-modal-subtitle')!;
    this.shopCoinsVal = document.getElementById('shop-coins-val')!;
    this.shopScrapPill = document.getElementById('shop-scrap-pill')!;
    this.shopScrapVal = document.getElementById('shop-scrap-val')!;
    this.shopBanner = document.getElementById('shop-banner')!;
    this.shopBody = document.getElementById('shop-modal-body')!;
    this.shopFooter = document.getElementById('shop-modal-footer')!;
    this.shopCloseBtn = document.getElementById(
      'btn-close-shop'
    ) as HTMLButtonElement;
    this.kioskBackdrop = document.getElementById('kiosk-modal-backdrop')!;
    this.kioskTitle = document.getElementById('kiosk-title')!;
    this.kioskSubtitle = document.getElementById('kiosk-subtitle')!;
    this.kioskChargeBanner = document.getElementById('kiosk-charge-banner')!;
    this.kioskSaveTime = document.getElementById('kiosk-save-time')!;
    this.kioskSaveSummary = document.getElementById('kiosk-save-summary')!;
    this.kioskFeedback = document.getElementById('kiosk-feedback')!;
    this.kioskSaveBtn = document.getElementById(
      'btn-kiosk-save'
    ) as HTMLButtonElement;
    this.kioskLoadBtn = document.getElementById(
      'btn-kiosk-load'
    ) as HTMLButtonElement;
    this.kioskCloseBtn = document.getElementById(
      'btn-close-kiosk'
    ) as HTMLButtonElement;
    this.creditsOverlay = document.getElementById('credits-overlay')!;
    this.creditsStatsGrid = document.getElementById('credits-stats-grid')!;
    this.creditsContinueBtn = document.getElementById(
      'btn-credits-continue'
    ) as HTMLButtonElement;
    this.levelUpBackdrop = document.getElementById('levelup-modal-backdrop')!;
    this.levelUpCards = document.getElementById('levelup-cards')!;
    this.levelUpCloseBtn = document.getElementById(
      'btn-close-levelup'
    ) as HTMLButtonElement;
    this.bossBar = document.getElementById('hud-boss-bar')!;
    this.bossName = document.getElementById('hud-boss-name')!;
    this.bossPhase = document.getElementById('hud-boss-phase')!;
    this.bossHpFill = document.getElementById('hud-boss-hp-fill')!;
    this.bossHpVal = document.getElementById('hud-boss-hp-val')!;
    this.bossShieldFill = document.getElementById('hud-boss-shield-fill')!;
    this.bossShieldVal = document.getElementById('hud-boss-shield-val')!;
    this.bossNodes = document.getElementById('hud-boss-nodes')!;
    this.bossHint = document.getElementById('hud-boss-hint')!;

    // Preload all speaker portraits (including NPCs) so cutscene & dialogue swap instantaneously
    for (const profile of Object.values(SPEAKER_PROFILES)) {
      const img = new Image();
      img.src = profile.portraitPath;
    }

    this.buildQuickSwitchButtons();
    this.buildModalTabs();
    this.bindEvents();
    this.renderActiveKid(PARTY_BY_ID[this.activeKidId]);
    this.renderSkillButtons();
    this.renderModalDetail(PARTY_BY_ID[this.inspectedKidId]);
  }

  private bindEvents(): void {
    const startAction = (e: Event) => {
      e.stopPropagation();
      if (!this.titleVisible) return;
      this.callbacks.onStartGame();
    };
    this.startBtn.addEventListener('click', startAction);
    this.titleContinueBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.titleVisible) return;
      this.callbacks.onContinueSavedGame();
    });
    this.titleOverlay.addEventListener('click', (e) => {
      if (e.target === this.titleOverlay) {
        startAction(e);
      }
    });

    this.partyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (
        this.levelUpOpen ||
        this.cutsceneMode ||
        this.activeShop ||
        this.kioskOpen ||
        this.creditsOpen
      ) {
        return;
      }
      this.callbacks.onTogglePartyModal(!this.modalOpen);
    });

    this.questToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.cutsceneMode) return;
      this.callbacks.onToggleQuestLog();
    });

    this.modalCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePartyModal(false);
    });

    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) {
        this.callbacks.onTogglePartyModal(false);
      }
    });

    this.shopCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseShop();
    });

    this.shopBackdrop.addEventListener('click', (e) => {
      if (e.target === this.shopBackdrop) {
        this.callbacks.onCloseShop();
      }
    });

    this.kioskCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseKiosk();
    });

    this.kioskBackdrop.addEventListener('click', (e) => {
      if (e.target === this.kioskBackdrop) {
        this.callbacks.onCloseKiosk();
      }
    });

    this.kioskSaveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSaveAtKiosk();
    });

    this.kioskLoadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onLoadAtKiosk();
    });

    this.creditsContinueBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCloseCredits();
    });

    this.levelUpCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onDismissLevelUp();
    });

    this.levelUpBackdrop.addEventListener('click', (e) => {
      if (e.target === this.levelUpBackdrop) {
        this.callbacks.onDismissLevelUp();
      }
    });

    this.musicTrackBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onCycleMusicMode();
    });

    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const muted = this.callbacks.onToggleMute();
      this.setMuted(muted);
    });

    this.interactPrompt.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onInteract();
    });

    this.dialogueSkipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSkipCutscene();
    });

    this.dialogueBox.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onAdvanceDialogue();
    });

    this.skillBtn0.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUseSkill(0);
    });

    this.skillBtn1.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUseSkill(1);
    });

    this.healBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUseHealItem();
    });

    this.batteryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUseBatteryPack();
    });
  }

  private buildQuickSwitchButtons(): void {
    this.quickSwitchBar.innerHTML = '';
    for (const kid of PARTY_KIDS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-kid-btn';
      btn.dataset.kid = kid.id;
      btn.title = `${kid.index}. ${kid.name} (${kid.role})`;
      btn.innerHTML = `
        <img src="${kid.portraitPath}" alt="${kid.name}" />
        <span class="quick-kid-key">${kid.index}</span>
        <span class="quick-kid-status-dot hidden"></span>
        <span class="quick-kid-hp-track"><span class="quick-kid-hp-fill" style="width:100%"></span></span>
        <span class="quick-kid-ko hidden">Zzz</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectLeadKid(kid.id);
      });
      this.quickSwitchBar.appendChild(btn);
    }
  }

  private buildModalTabs(): void {
    this.modalTabs.innerHTML = '';
    for (const kid of PARTY_KIDS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'party-tab-btn';
      btn.dataset.kid = kid.id;
      btn.innerHTML = `
        <img class="tab-portrait" src="${kid.portraitPath}" alt="${kid.name}" />
        <div class="tab-meta">
          <div class="tab-name-line">
            <span class="tab-name">${kid.index}. ${kid.name}</span>
            <span class="tab-lv-pill">LV 1</span>
          </div>
          <div class="tab-role">${kid.role}</div>
        </div>
        <span class="tab-lead-pill">LEAD</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.inspectedKidId = kid.id;
        this.updateModalTabStates();
        this.renderModalDetail(PARTY_BY_ID[kid.id]);
      });
      this.modalTabs.appendChild(btn);
    }
  }

  setTitleReady(): void {
    this.startBtn.disabled = false;
    this.startBtn.textContent = this.isTouch
      ? 'TAP TO EXPLORE OAKRIDGE'
      : 'EXPLORE OAKRIDGE';
  }

  hideTitle(): void {
    this.titleVisible = false;
    this.titleOverlay.classList.add('hidden');
    this.hudRoot.classList.remove('hidden');
  }

  setActiveKid(id: KidId): void {
    this.activeKidId = id;
    this.inspectedKidId = id;
    const kid = PARTY_BY_ID[id];
    this.renderActiveKid(kid);
    this.renderSkillButtons();
    this.updateModalTabStates();
    if (this.modalOpen) {
      this.renderModalDetail(kid);
    }
  }

  private getRuntimeStats(kid: KidProfile): {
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
    statuses: ActiveStatusView[];
  } {
    const found = this.lastCombatSnapshot?.party.find((p) => p.id === kid.id);
    if (found) {
      return {
        level: found.level,
        xp: found.xp,
        xpToNext: found.xpToNext,
        totalXp: found.totalXp,
        energy: found.energy,
        maxEnergy: found.maxEnergy,
        focus: found.focus,
        maxFocus: found.maxFocus,
        stats: found.stats,
        unlockedTraits: found.unlockedTraits,
        ko: found.ko,
        statuses: found.statuses,
      };
    }
    return {
      level: 1,
      xp: 0,
      xpToNext: getXpForNextLevel(1),
      totalXp: 0,
      energy: kid.stats.energy,
      maxEnergy: kid.stats.maxEnergy,
      focus: kid.stats.focus,
      maxFocus: kid.stats.maxFocus,
      stats: kid.stats,
      unlockedTraits: [],
      ko: false,
      statuses: [],
    };
  }

  private renderStatusBadgesHtml(statuses: ActiveStatusView[]): string {
    return statuses
      .map((s) => {
        const meta = STATUS_EFFECT_META[s.id];
        return `<span class="status-pill status-${s.id}" title="${meta.label}: ${meta.description}" style="border-color:${meta.color}; color:${meta.color}">${meta.shortLabel} ${s.remaining}s</span>`;
      })
      .join('');
  }

  private renderActiveKid(kid: KidProfile): void {
    const rt = this.getRuntimeStats(kid);
    this.activePortrait.src = kid.portraitPath;
    this.activePortrait.alt = kid.name;
    this.activePortrait.style.borderColor = kid.accentColor;
    this.activeName.textContent = kid.name;
    this.activeLevel.textContent = `LV ${rt.level}`;
    this.activeRole.textContent = rt.ko ? 'NAPPING (KO)' : kid.role;

    const ePct = Math.round((rt.energy / rt.maxEnergy) * 100);
    const fPct = Math.round((rt.focus / rt.maxFocus) * 100);
    const isMax = rt.level >= MAX_LEVEL || rt.xpToNext <= 0;
    const xpPct = isMax
      ? 100
      : Math.min(100, Math.round((rt.xp / rt.xpToNext) * 100));

    this.energyText.textContent = `${rt.energy}/${rt.maxEnergy}`;
    this.energyBar.style.width = `${ePct}%`;
    this.energyBar.style.background = ePct <= 30 ? '#fb7185' : '#34d399';
    this.focusText.textContent = `${rt.focus}/${rt.maxFocus}`;
    this.focusBar.style.width = `${fPct}%`;
    this.xpText.textContent = isMax ? 'MAX' : `${rt.xp}/${rt.xpToNext}`;
    this.xpBar.style.width = `${xpPct}%`;

    // Render active status effect pills
    if (rt.statuses.length > 0) {
      this.activeStatusRow.innerHTML = this.renderStatusBadgesHtml(rt.statuses);
      this.activeStatusRow.classList.remove('hidden');
    } else {
      this.activeStatusRow.innerHTML = '';
      this.activeStatusRow.classList.add('hidden');
    }

    const buttons = this.quickSwitchBar.querySelectorAll<HTMLButtonElement>(
      '.quick-kid-btn'
    );
    buttons.forEach((btn) => {
      const isActive = btn.dataset.kid === kid.id;
      btn.classList.toggle('active', isActive);
      btn.style.borderColor = isActive ? kid.accentColor : '';
    });
  }

  updateCombatHud(snap: CombatHudSnapshot): void {
    this.lastCombatSnapshot = snap;

    // Update top-left active kid bars
    const activeKid = PARTY_BY_ID[this.activeKidId];
    this.renderActiveKid(activeKid);

    // Update 1-5 quick-switch mini HP strips, KO badges & status dots
    const buttons = this.quickSwitchBar.querySelectorAll<HTMLButtonElement>(
      '.quick-kid-btn'
    );
    buttons.forEach((btn) => {
      const kidId = btn.dataset.kid as KidId;
      const member = snap.party.find((p) => p.id === kidId);
      if (!member) return;
      const profile = PARTY_BY_ID[kidId];
      const statusNames = member.statuses
        .map((s) => STATUS_EFFECT_META[s.id].label)
        .join(', ');
      btn.title = statusNames
        ? `${profile.index}. ${profile.name} — Lv.${member.level} (${statusNames})`
        : `${profile.index}. ${profile.name} — Lv.${member.level} (${profile.role})`;
      const fill = btn.querySelector<HTMLElement>('.quick-kid-hp-fill');
      const koBadge = btn.querySelector<HTMLElement>('.quick-kid-ko');
      const statusDot = btn.querySelector<HTMLElement>('.quick-kid-status-dot');
      const pct = Math.max(
        0,
        Math.round((member.energy / member.maxEnergy) * 100)
      );
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.style.background = pct <= 30 ? '#fb7185' : '#34d399';
      }
      if (koBadge) {
        koBadge.classList.toggle('hidden', !member.ko);
      }
      if (statusDot) {
        if (member.statuses.length > 0 && !member.ko) {
          const primary = STATUS_EFFECT_META[member.statuses[0].id];
          statusDot.style.background = primary.color;
          statusDot.classList.remove('hidden');
        } else {
          statusDot.classList.add('hidden');
        }
      }
      btn.classList.toggle('is-ko', member.ko);
    });

    // Update Pocket Change & Scrap Parts counters
    this.coinsVal.textContent = `${snap.pocketChange}¢`;
    this.scrapVal.textContent = `${snap.scrapParts}`;

    // Update combat bar visibility & engaged indicator
    const hideBar =
      this.dialogueOpen ||
      this.cutsceneMode ||
      this.modalOpen ||
      this.activeShop !== null ||
      this.kioskOpen ||
      this.creditsOpen ||
      this.levelUpOpen ||
      this.titleVisible;
    this.combatBar.classList.toggle('hidden', hideBar);
    this.combatBar.classList.toggle('in-combat', snap.inCombat);

    if (snap.inCombat && snap.targetName) {
      const targetTags =
        snap.targetStatuses.length > 0
          ? ` [${snap.targetStatuses
              .map((s) => STATUS_EFFECT_META[s.id].shortLabel)
              .join(' ')}]`
          : '';
      const targetStr =
        snap.engagedCount > 1
          ? `AUTO-BATTLE • ${snap.targetName} (${snap.targetHp}/${snap.targetMaxHp})${targetTags} +${snap.engagedCount - 1}`
          : `AUTO-BATTLE • ${snap.targetName} (${snap.targetHp}/${snap.targetMaxHp})${targetTags}`;
      this.combatStatusPill.textContent = targetStr;
      this.combatStatusPill.classList.remove('hidden');
    } else {
      this.combatStatusPill.classList.add('hidden');
    }

    this.renderSkillButtons();

    if (this.modalOpen) {
      this.updateModalTabStates();
      this.renderModalDetail(PARTY_BY_ID[this.inspectedKidId]);
    }
    if (this.activeShop) {
      this.renderShopModal();
    }
  }

  private renderSkillButtons(): void {
    const kid = PARTY_BY_ID[this.activeKidId];
    const rt = this.getRuntimeStats(kid);
    const snap = this.lastCombatSnapshot;
    const isMuted = rt.statuses.some((s) => s.id === 'muted');

    const btns = [this.skillBtn0, this.skillBtn1];
    const keys = this.isTouch ? ['TAP', 'TAP'] : ['Q', 'R'];
    const hasHonorRoll =
      kid.id === 'maya' &&
      rt.unlockedTraits.some((t) => t.id === 'maya_honor_roll');

    btns.forEach((btn, idx) => {
      const skill = kid.skills[idx];
      if (!skill) return;
      const cd = snap ? snap.skillCooldowns[idx] : 0;
      const effCost =
        hasHonorRoll && skill.focusCost > 0
          ? Math.max(1, skill.focusCost - 2)
          : skill.focusCost;
      const blockedByMute = isMuted && effCost > 0;
      const canAfford =
        !blockedByMute && rt.focus >= effCost && !rt.ko && cd <= 0;
      btn.classList.toggle('skill-disabled', !canAfford);
      btn.classList.toggle('skill-muted', blockedByMute);
      btn.innerHTML = `
        <span class="skill-hotkey">${keys[idx]}</span>
        <span class="skill-btn-body">
          <span class="skill-btn-name">${skill.name}</span>
          <span class="skill-btn-meta">
            <span class="skill-mini-tag ${
              blockedByMute
                ? 'skill-tag-muted'
                : `skill-tag-${skill.tag.toLowerCase()}`
            }">${blockedByMute ? 'MUTED' : skill.tag}</span>
            <span class="skill-mini-cost">${
              effCost > 0 ? `${effCost} FOC` : 'FREE'
            }</span>
          </span>
        </span>
      `;
    });

    // Juice Box (Energy + Caffeinated)
    const juiceBoxes = snap ? snap.juiceBoxes : 5;
    const healCd = snap ? snap.healCooldown : 0;
    const healReady = juiceBoxes > 0 && healCd <= 0;
    const chloeMember = snap?.party.find((p) => p.id === 'chloe');
    let juiceMult = 1.0;
    if (chloeMember?.unlockedTraits.some((t) => t.id === 'chloe_warm_oven')) {
      juiceMult += 0.25;
    }
    if (
      chloeMember?.unlockedTraits.some(
        (t) => t.id === 'chloe_heart_of_oakridge'
      )
    ) {
      juiceMult += 0.4;
    }
    const juiceHealVal = Math.round(62 * juiceMult);

    this.healBtn.classList.toggle('skill-disabled', !healReady);
    this.healBtn.innerHTML = `
      <span class="skill-hotkey">${this.isTouch ? 'TAP' : 'F'}</span>
      <span class="skill-btn-body">
        <span class="skill-btn-name">Juice Box</span>
        <span class="skill-btn-meta">
          <span class="skill-mini-tag skill-tag-heal">+${juiceHealVal} EN</span>
          <span class="skill-mini-cost">x${juiceBoxes}</span>
        </span>
      </span>
    `;

    // Battery Pack (Focus + Cleanse Low Battery / Muted)
    const batteryPacks = snap ? snap.batteryPacks : 3;
    const batCd = snap ? snap.batteryCooldown : 0;
    const batReady = batteryPacks > 0 && batCd <= 0;
    this.batteryBtn.classList.toggle('skill-disabled', !batReady);
    this.batteryBtn.innerHTML = `
      <span class="skill-hotkey">${this.isTouch ? 'TAP' : 'G'}</span>
      <span class="skill-btn-body">
        <span class="skill-btn-name">Battery Pack</span>
        <span class="skill-btn-meta">
          <span class="skill-mini-tag skill-tag-tech">+36 FOC</span>
          <span class="skill-mini-cost">x${batteryPacks}</span>
        </span>
      </span>
    `;
  }

  showToast(
    message: string,
    tone: 'info' | 'combat' | 'loot' | 'warn' = 'info'
  ): void {
    this.toastEl.textContent = message;
    this.toastEl.className = `hud-toast toast-${tone}`;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimeout = null;
    }, 3200);
  }

  setZone(label: string, isGlitch: boolean): void {
    if (this.zoneLabel.textContent !== label) {
      this.zoneLabel.textContent = label;
    }
    this.zoneBanner.classList.toggle('glitch-zone', isGlitch);
  }

  updateBossHud(snap: BossHudSnapshot): void {
    const show =
      snap.visible &&
      !this.cutsceneMode &&
      !this.titleVisible &&
      !this.modalOpen &&
      !this.activeShop &&
      !this.levelUpOpen;

    this.bossBar.classList.toggle('hidden', !show);
    this.hudRoot.classList.toggle('boss-hud-active', show);
    this.zoneBanner.classList.toggle('hidden', show);
    if (!show) return;

    this.bossBar.classList.toggle('phase-2', snap.phase === 2);
    this.bossBar.classList.toggle('shield-broken', snap.shieldBroken);

    this.bossName.textContent = snap.name;
    this.bossPhase.textContent = snap.subtitle;

    const hpPct = Math.max(0, Math.min(100, Math.round((snap.hp / snap.maxHp) * 100)));
    this.bossHpFill.style.width = `${hpPct}%`;
    this.bossHpVal.textContent = `${snap.hp}/${snap.maxHp}`;

    const shPct = Math.max(
      0,
      Math.min(100, Math.round((snap.shield / snap.maxShield) * 100))
    );
    this.bossShieldFill.style.width = `${shPct}%`;
    this.bossShieldVal.textContent =
      snap.shield <= 0
        ? 'BROKEN!'
        : snap.shieldWeakenedTimer > 0
        ? `WEAK ${shPct}%`
        : `${shPct}%`;

    if (snap.phase === 1) {
      const pips: string[] = [];
      for (let i = 0; i < snap.antennaNodesTotal; i++) {
        const alive = i < snap.antennaNodesAlive;
        pips.push(`<span class="boss-node-pip${alive ? '' : ' destroyed'}"></span>`);
      }
      this.bossNodes.innerHTML = `<span>NODES</span>${pips.join('')}`;
      this.bossNodes.classList.remove('hidden');
    } else {
      this.bossNodes.innerHTML =
        snap.shieldWeakenedTimer > 0
          ? `<span style="color:#5eead4">POP QUIZ -DEF (${snap.shieldWeakenedTimer}s)</span>`
          : `<span style="color:#fda4af">CORE EXPOSED</span>`;
      this.bossNodes.classList.remove('hidden');
    }

    this.bossHint.textContent = snap.hintText;
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? 'AUDIO: OFF' : 'AUDIO: ON';
    this.muteBtn.classList.toggle('muted', muted);
  }

  setCutsceneMode(active: boolean, titleText?: string): void {
    this.cutsceneMode = active;
    this.hudRoot.classList.toggle('cutscene-mode', active);
    this.cutsceneTopBar.classList.toggle('hidden', !active);
    this.cutsceneBottomBar.classList.toggle('hidden', !active);
    this.cutsceneTitleBanner.classList.toggle('hidden', !active);
    if (titleText) {
      this.cutsceneTitleBanner.textContent = titleText;
    }
    if (active) {
      this.interactPrompt.classList.add('hidden');
      this.combatBar.classList.add('hidden');
    } else if (!this.dialogueOpen && !this.modalOpen && !this.levelUpOpen && !this.titleVisible) {
      this.combatBar.classList.remove('hidden');
    }
  }

  updateQuests(
    quests: QuestItem[],
    pulse = false,
    preferQuestIds?: string[]
  ): void {
    const preferredActive = preferQuestIds
      ? quests.find((q) => q.status === 'active' && preferQuestIds.includes(q.id))
      : undefined;
    const activeQuest = preferredActive ?? quests.find((q) => q.status === 'active');
    const visibleQuests = quests.filter((q) => q.status !== 'locked');

    if (activeQuest) {
      this.questActiveTitle.textContent = activeQuest.title;
    } else if (visibleQuests.length > 0) {
      this.questActiveTitle.textContent = 'All Current Quests Done!';
    } else {
      this.questActiveTitle.textContent = 'Explore Oakridge';
    }

    this.questListEl.innerHTML = visibleQuests
      .map((q) => {
        const isDone = q.status === 'completed';
        const icon = isDone ? '✓' : '▸';
        return `
          <div class="quest-row quest-${q.status}">
            <span class="quest-status-icon">${icon}</span>
            <div class="quest-row-body">
              <div class="quest-row-title">${q.title}</div>
              <div class="quest-row-detail">${q.detail}</div>
            </div>
          </div>
        `;
      })
      .join('');

    if (pulse) {
      this.questTracker.classList.add('quest-pulse');
      if (this.questPulseTimeout !== null) {
        window.clearTimeout(this.questPulseTimeout);
      }
      this.questPulseTimeout = window.setTimeout(() => {
        this.questTracker.classList.remove('quest-pulse');
        this.questPulseTimeout = null;
      }, 2200);
    }
  }

  setQuestLogExpanded(expanded: boolean): void {
    this.questLogExpanded = expanded;
    this.questListEl.classList.toggle('hidden', !expanded);
    this.questChevron.textContent = expanded ? '▴' : '▾';
  }

  isQuestLogExpanded(): boolean {
    return this.questLogExpanded;
  }

  setNearbyPrompt(promptText: string | null, isGlitch = false): void {
    if (
      !promptText ||
      this.dialogueOpen ||
      this.cutsceneMode ||
      this.modalOpen ||
      this.activeShop !== null ||
      this.levelUpOpen ||
      this.titleVisible
    ) {
      this.interactPrompt.classList.add('hidden');
      return;
    }
    const keyHint = this.isTouch ? 'TAP' : 'E';
    this.interactText.textContent = `[${keyHint}] ${promptText}`;
    this.interactPrompt.classList.toggle('glitch-btn', isGlitch);
    this.interactPrompt.classList.remove('hidden');
  }

  setNearbyLandmark(landmark: LandmarkZone | null): void {
    this.setNearbyPrompt(
      landmark ? landmark.inspectPrompt : null,
      Boolean(landmark?.isGlitch)
    );
  }

  showDialogueLine(
    line: DialogueLine,
    index: number,
    total: number,
    isCutscene: boolean
  ): void {
    this.dialogueOpen = true;
    const profile = SPEAKER_PROFILES[line.speakerId];
    const hasMore = index < total - 1;

    this.dialoguePortrait.src = profile.portraitPath;
    this.dialoguePortrait.alt = profile.name;
    this.dialoguePortraitWrap.style.borderColor = profile.accentColor;
    this.dialoguePortraitWrap.classList.toggle(
      'portrait-glitch',
      Boolean(profile.isGlitched)
    );
    this.dialoguePortraitWrap.classList.add('talking');

    this.dialogueSpeaker.textContent = profile.name;
    this.dialogueSpeaker.style.color = profile.accentColor;

    const moodLabel = line.emotion || profile.roleTag;
    if (moodLabel) {
      this.dialogueMood.textContent = moodLabel;
      this.dialogueMood.classList.toggle(
        'mood-glitch',
        Boolean(profile.isGlitched)
      );
      this.dialogueMood.classList.remove('hidden');
    } else {
      this.dialogueMood.classList.add('hidden');
    }

    this.dialogueSkipBtn.classList.toggle('hidden', !isCutscene);
    this.dialogueProgress.textContent =
      total > 1 ? `${index + 1} / ${total}` : '';

    // Initialize typewriter reveal
    this.typewriterFullText = line.text;
    this.typewriterVisibleChars = 0;
    this.typewriterElapsed = 0;
    this.typewriterPitch = profile.blipPitch;
    this.typewriterGlitchy = Boolean(profile.isGlitched);
    this.typewriterHasMore = hasMore;

    this.renderTypewriterText();
    this.updateDialogueHint(false);

    this.dialogueBox.style.borderColor = profile.accentColor;
    this.dialogueBox.classList.remove('hidden');
    this.interactPrompt.classList.add('hidden');
    this.combatBar.classList.add('hidden');
  }

  updateDialogueTypewriter(
    dt: number,
    onBlip: (pitchHz: number, glitchy: boolean) => void
  ): void {
    if (!this.dialogueOpen) return;
    if (this.typewriterVisibleChars >= this.typewriterFullText.length) return;

    this.typewriterElapsed += dt;
    const targetChars = Math.min(
      this.typewriterFullText.length,
      Math.floor(this.typewriterElapsed * this.charsPerSecond)
    );
    if (targetChars > this.typewriterVisibleChars) {
      const prev = this.typewriterVisibleChars;
      this.typewriterVisibleChars = targetChars;
      const latestChar = this.typewriterFullText[targetChars - 1];
      if (latestChar && !/\s/.test(latestChar) && targetChars !== prev) {
        onBlip(this.typewriterPitch, this.typewriterGlitchy);
      }
      this.renderTypewriterText();
      if (this.typewriterVisibleChars >= this.typewriterFullText.length) {
        this.dialoguePortraitWrap.classList.remove('talking');
        this.updateDialogueHint(true);
      }
    }
  }

  isTypewriterComplete(): boolean {
    return this.typewriterVisibleChars >= this.typewriterFullText.length;
  }

  completeTypewriter(): void {
    this.typewriterVisibleChars = this.typewriterFullText.length;
    this.dialoguePortraitWrap.classList.remove('talking');
    this.renderTypewriterText();
    this.updateDialogueHint(true);
  }

  private renderTypewriterText(): void {
    const visible = this.typewriterFullText.slice(0, this.typewriterVisibleChars);
    const done = this.typewriterVisibleChars >= this.typewriterFullText.length;
    this.dialogueBody.textContent = visible;
    if (!done) {
      const cursor = document.createElement('span');
      cursor.className = 'typewriter-cursor';
      cursor.textContent = '▌';
      this.dialogueBody.appendChild(cursor);
    }
  }

  private updateDialogueHint(finished: boolean): void {
    if (!finished) {
      this.dialogueHint.textContent = this.isTouch
        ? 'Tap to finish ▸'
        : 'SPACE / ENTER / CLICK ▸';
      return;
    }
    if (this.isTouch) {
      this.dialogueHint.textContent = this.typewriterHasMore
        ? 'Tap for next ▸'
        : 'Tap to continue ✓';
    } else {
      this.dialogueHint.textContent = this.typewriterHasMore
        ? 'SPACE / ENTER ▸'
        : 'SPACE / ENTER to close';
    }
  }

  hideDialogue(): void {
    this.dialogueOpen = false;
    this.dialoguePortraitWrap.classList.remove('talking');
    this.dialogueBox.classList.add('hidden');
    if (
      !this.modalOpen &&
      !this.levelUpOpen &&
      !this.titleVisible &&
      !this.cutsceneMode
    ) {
      this.combatBar.classList.remove('hidden');
    }
  }

  // ===== LEVEL-UP POP-UP MODAL =====
  showLevelUpModal(events: LevelUpEvent[]): void {
    if (events.length === 0) return;
    this.levelUpOpen = true;
    this.interactPrompt.classList.add('hidden');
    this.combatBar.classList.add('hidden');

    this.levelUpCards.innerHTML = events
      .map((ev) => {
        const gainEntries = Object.entries(ev.statGains) as Array<
          [StatKey, number]
        >;
        const statPillsHtml = gainEntries
          .map(([key, delta]) => {
            const meta = STAT_META_BY_KEY[key];
            return `
              <span class="lu-stat-pill" style="border-color:${meta.color}; color:${meta.color}">
                +${delta} ${meta.label}
              </span>
            `;
          })
          .join('');

        const traitsHtml =
          ev.unlockedTraits.length > 0
            ? ev.unlockedTraits
                .map(
                  (t) => `
                  <div class="lu-trait-banner">
                    <div class="lu-trait-title">★ PASSIVE UNLOCKED (LV ${t.unlockLevel}): ${t.name}</div>
                    <div class="lu-trait-desc">${t.description}</div>
                  </div>
                `
                )
                .join('')
            : '';

        return `
          <div class="lu-card" style="border-left-color:${ev.accentColor}">
            <div class="lu-card-head">
              <img class="lu-portrait" src="${ev.portraitPath}" alt="${ev.kidName}" style="border-color:${ev.accentColor}" />
              <div class="lu-card-meta">
                <div class="lu-kid-name">${ev.kidName}</div>
                <div class="lu-level-jump">
                  <span class="lu-old-lv">LV ${ev.oldLevel}</span>
                  <span class="lu-arrow">→</span>
                  <span class="lu-new-lv">LV ${ev.newLevel}</span>
                  <span class="lu-refresh-tag">FULL ENERGY &amp; FOCUS!</span>
                </div>
              </div>
            </div>
            <div class="lu-stat-grid">${statPillsHtml}</div>
            ${traitsHtml}
          </div>
        `;
      })
      .join('');

    this.levelUpCloseBtn.textContent = this.isTouch
      ? 'TAP TO CONTINUE'
      : 'CONTINUE [SPACE / ENTER]';
    this.levelUpBackdrop.classList.remove('hidden');
  }

  hideLevelUpModal(): void {
    this.levelUpOpen = false;
    this.levelUpBackdrop.classList.add('hidden');
    if (!this.modalOpen && !this.dialogueOpen && !this.titleVisible) {
      this.combatBar.classList.remove('hidden');
    }
  }

  isLevelUpModalOpen(): boolean {
    return this.levelUpOpen;
  }

  // ===== TOWN SHOPS MODAL (CORNER STORE & BIKE SHOP) =====
  openShopModal(shopId: ShopId): void {
    this.activeShop = shopId;
    this.shopBackdrop.classList.remove('hidden');
    this.interactPrompt.classList.add('hidden');
    this.combatBar.classList.add('hidden');
    this.renderShopModal();
  }

  closeShopModal(): void {
    this.activeShop = null;
    this.shopBackdrop.classList.add('hidden');
    if (
      !this.modalOpen &&
      !this.dialogueOpen &&
      !this.levelUpOpen &&
      !this.titleVisible &&
      !this.cutsceneMode
    ) {
      this.combatBar.classList.remove('hidden');
    }
  }

  isShopModalOpen(): boolean {
    return this.activeShop !== null;
  }

  getActiveShop(): ShopId | null {
    return this.activeShop;
  }

  private renderShopModal(): void {
    if (!this.activeShop) return;
    const snap = this.lastCombatSnapshot;
    const pocketChange = snap ? snap.pocketChange : 25;
    const scrapParts = snap ? snap.scrapParts : 2;

    this.shopCoinsVal.textContent = `${pocketChange}¢`;
    this.shopScrapVal.textContent = `${scrapParts}`;

    if (this.activeShop === 'corner_store') {
      const leoVibe = snap ? snap.leoVibe : PARTY_BY_ID.leo.stats.vibe;
      const discountPct = snap
        ? snap.familyDiscountPct
        : getFamilyDiscountPercent(leoVibe);

      this.shopCard.classList.remove('shop-bike');
      this.shopKeeperPortrait.src = PARTY_BY_ID.leo.portraitPath;
      this.shopKeeperPortrait.alt = 'Leo';
      this.shopKeeperPortrait.style.borderColor = PARTY_BY_ID.leo.accentColor;
      this.shopTitle.textContent = "LEO'S CORNER STORE";
      this.shopSubtitle.textContent =
        'Snacks, drinks & pocket power banks for the Oakridge crew!';
      this.shopScrapPill.classList.add('hidden');

      this.shopBanner.innerHTML = `
        <span class="shop-banner-strong">★ LEO'S FAMILY DISCOUNT: -${discountPct}% OFF</span>
        <span class="shop-banner-note">Tied to Leo's Vibe (${leoVibe}) • +1% every 3 Vibe above 28 (up to 30%)</span>
      `;
      this.shopFooter.textContent =
        'BUY SNACKS WITH POCKET CHANGE • [F] JUICE BOX • [G] BATTERY PACK • [ESC] EXIT';

      this.renderCornerStoreBody(pocketChange, discountPct);
    } else {
      this.shopCard.classList.add('shop-bike');
      this.shopKeeperPortrait.src = PARTY_BY_ID.sam.portraitPath;
      this.shopKeeperPortrait.alt = 'Sam';
      this.shopKeeperPortrait.style.borderColor = PARTY_BY_ID.sam.accentColor;
      this.shopTitle.textContent = "SAM'S BIKE SHOP";
      this.shopSubtitle.textContent =
        'Modern crew gear crafted with Pocket Change & Scrap Parts!';
      this.shopScrapPill.classList.remove('hidden');

      this.shopBanner.innerHTML = `
        <span class="shop-banner-strong">★ PARTY-WIDE MODERN GEAR UPGRADES</span>
        <span class="shop-banner-note">Upgrades apply immediately to all 5 kids in combat &amp; Party Stats [TAB]!</span>
      `;
      this.shopFooter.textContent =
        'DEFEAT GLITCHES FOR POCKET CHANGE & SCRAP PARTS • [ESC] EXIT';

      this.renderBikeShopBody(pocketChange, scrapParts);
    }
  }

  private renderCornerStoreBody(
    pocketChange: number,
    discountPct: number
  ): void {
    const snap = this.lastCombatSnapshot;
    const counts: Record<ShopItemId, number> = {
      juice_box: snap ? snap.juiceBoxes : 5,
      battery_pack: snap ? snap.batteryPacks : 3,
      energy_bar: snap ? snap.energyBars : 1,
      cocoa_thermos: snap ? snap.cocoaThermoses : 0,
    };

    const cardsHtml = CORNER_STORE_ITEMS.map((item) => {
      const owned = counts[item.id] ?? 0;
      const discountedPrice = getDiscountedPrice(item.basePrice, discountPct);
      const isFull = owned >= item.maxStack;
      const canAfford = pocketChange >= discountedPrice && !isFull;

      const tagsHtml = item.effectTags
        .map((tag) => `<span class="shop-effect-tag">${tag}</span>`)
        .join('');

      const hotkeyTag = item.hotkeyHint
        ? `<span class="shop-effect-tag" style="color:#38bdf8">KEY [${item.hotkeyHint}]</span>`
        : '';

      const useBtnHtml =
        item.usableInModal && owned > 0
          ? `<button type="button" class="shop-action-btn use-btn" data-use-item="${item.id}">USE</button>`
          : '';

      return `
        <div class="shop-card">
          <div>
            <div class="shop-card-top">
              <div class="shop-card-name-group">
                <div class="shop-card-name">${item.name}</div>
                <div class="shop-owned-label">IN BAG: x${owned} / ${item.maxStack}</div>
              </div>
              <span class="shop-card-badge" style="color:${item.badgeColor}">${item.badge}</span>
            </div>
            <div class="shop-card-tags" style="margin-top:7px">
              ${tagsHtml}
              ${hotkeyTag}
            </div>
            <div class="shop-card-desc" style="margin-top:7px">${item.description}</div>
          </div>
          <div class="shop-card-footer">
            <div class="shop-price-col">
              <div class="shop-price-line">
                <span class="shop-price-orig">${item.basePrice}¢</span>
                <span class="shop-price-final ${
                  pocketChange < discountedPrice ? 'shop-cost-unmet' : ''
                }">${discountedPrice}¢</span>
              </div>
              <span class="shop-owned-label">-${discountPct}% Family Price</span>
            </div>
            <div class="shop-card-actions">
              ${useBtnHtml}
              <button
                type="button"
                class="shop-action-btn"
                data-buy-item="${item.id}"
                ${canAfford ? '' : 'disabled'}
              >
                ${isFull ? 'BAG FULL' : `BUY ${discountedPrice}¢`}
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    this.shopBody.innerHTML = `<div class="shop-grid">${cardsHtml}</div>`;

    this.shopBody
      .querySelectorAll<HTMLButtonElement>('[data-buy-item]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const itemId = btn.dataset.buyItem as ShopItemId;
          this.callbacks.onBuyShopItem(itemId);
        });
      });

    this.shopBody
      .querySelectorAll<HTMLButtonElement>('[data-use-item]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const itemId = btn.dataset.useItem as 'energy_bar' | 'cocoa_thermos';
          this.callbacks.onUseShopConsumable(itemId);
        });
      });
  }

  private renderBikeShopBody(pocketChange: number, scrapParts: number): void {
    const tiers = this.lastCombatSnapshot?.gearTiers ?? createInitialGearTiers();

    const cardsHtml = MODERN_GEAR_SLOTS.map((slot) => {
      const currentTier = tiers[slot.id] ?? 0;
      const currentBonus = getGearTierBonus(slot.id, currentTier);
      const currentName = getGearCurrentName(slot.id, currentTier);
      const nextTierDef = slot.tiers.find((t) => t.tier === currentTier + 1);
      const isMaxed = !nextTierDef || currentTier >= MAX_GEAR_TIER;
      const statMeta = STAT_META_BY_KEY[slot.stat];

      const pipsHtml = Array.from({ length: MAX_GEAR_TIER }, (_, i) => {
        const filled = i < currentTier;
        return `<span class="gear-pip ${filled ? 'filled' : ''}"></span>`;
      }).join('');

      const canAfford =
        !isMaxed &&
        pocketChange >= nextTierDef.costCoins &&
        scrapParts >= nextTierDef.costScrap;

      const statPreviewHtml = isMaxed
        ? `
          <div class="gear-stat-upgrade-line">
            <span style="color:${statMeta.color}">CREW ${statMeta.label.toUpperCase()} (${statMeta.classicEquiv})</span>
            <span style="color:#fde047">+${currentBonus} MAX</span>
          </div>
        `
        : `
          <div class="gear-stat-upgrade-line">
            <span style="color:${statMeta.color}">CREW ${statMeta.label.toUpperCase()} (${statMeta.classicEquiv})</span>
            <span>+${currentBonus} → <span style="color:#34d399">+${nextTierDef.bonus}</span></span>
          </div>
        `;

      const footerLeftHtml = isMaxed
        ? `
          <div class="shop-price-col">
            <span class="shop-price-final" style="font-size:12px">★ MAX TIER</span>
            <span class="shop-owned-label">Fully Upgraded</span>
          </div>
        `
        : `
          <div class="shop-price-col">
            <div class="shop-price-line">
              <span class="shop-price-final ${
                pocketChange < nextTierDef.costCoins ? 'shop-cost-unmet' : ''
              }">${nextTierDef.costCoins}¢</span>
              <span class="shop-price-scrap ${
                scrapParts < nextTierDef.costScrap ? 'shop-cost-unmet' : ''
              }">+ ${nextTierDef.costScrap} SCRAP</span>
            </div>
            <span class="shop-owned-label">Next: ${nextTierDef.name}</span>
          </div>
        `;

      const actionBtnHtml = isMaxed
        ? `<button type="button" class="shop-action-btn maxed-btn" disabled>★ MAXED</button>`
        : `
          <button
            type="button"
            class="shop-action-btn craft-btn"
            data-upgrade-gear="${slot.id}"
            ${canAfford ? '' : 'disabled'}
          >
            UPGRADE T${nextTierDef.tier}
          </button>
        `;

      return `
        <div class="shop-card" style="border-left: 3px solid ${slot.accentColor}">
          <div style="display:flex; flex-direction:column; gap:7px">
            <div class="shop-card-top">
              <div class="shop-card-name-group">
                <div class="shop-card-name">${slot.slotLabel}</div>
                <div class="shop-card-sub">EQUIPPED: ${currentName}</div>
              </div>
              <span class="shop-card-badge" style="color:${slot.accentColor}">${slot.replacesLabel}</span>
            </div>
            <div class="gear-tier-row">
              <span class="shop-owned-label">TIER ${currentTier} / ${MAX_GEAR_TIER}</span>
              <div class="gear-pips">${pipsHtml}</div>
            </div>
            ${statPreviewHtml}
            <div class="shop-card-desc">${slot.description}</div>
          </div>
          <div class="shop-card-footer">
            ${footerLeftHtml}
            <div class="shop-card-actions">
              ${actionBtnHtml}
            </div>
          </div>
        </div>
      `;
    }).join('');

    this.shopBody.innerHTML = `<div class="shop-grid">${cardsHtml}</div>`;

    this.shopBody
      .querySelectorAll<HTMLButtonElement>('[data-upgrade-gear]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const slotId = btn.dataset.upgradeGear as GearSlotId;
          this.callbacks.onUpgradeGear(slotId);
        });
      });
  }

  // ===== PARTY & MODERN STATS MODAL =====
  setPartyModalOpen(open: boolean): void {
    this.modalOpen = open;
    this.modalBackdrop.classList.toggle('hidden', !open);
    this.partyBtn.classList.toggle('active', open);
    if (open) {
      this.inspectedKidId = this.activeKidId;
      this.updateModalTabStates();
      this.renderModalDetail(PARTY_BY_ID[this.inspectedKidId]);
      this.interactPrompt.classList.add('hidden');
      this.combatBar.classList.add('hidden');
    } else if (
      !this.dialogueOpen &&
      !this.levelUpOpen &&
      !this.activeShop &&
      !this.titleVisible
    ) {
      this.combatBar.classList.remove('hidden');
    }
  }

  isPartyModalOpen(): boolean {
    return this.modalOpen;
  }

  private updateModalTabStates(): void {
    const tabs =
      this.modalTabs.querySelectorAll<HTMLButtonElement>('.party-tab-btn');
    tabs.forEach((tab) => {
      const kidId = tab.dataset.kid as KidId;
      tab.classList.toggle('selected', kidId === this.inspectedKidId);
      tab.classList.toggle('is-lead', kidId === this.activeKidId);
      const lvPill = tab.querySelector<HTMLElement>('.tab-lv-pill');
      if (lvPill) {
        const rt = this.getRuntimeStats(PARTY_BY_ID[kidId]);
        lvPill.textContent = `LV ${rt.level}`;
      }
    });
  }

  private renderModalDetail(kid: KidProfile): void {
    const isLead = kid.id === this.activeKidId;
    const highlightSet = new Set(kid.highlightStats);
    const rt = this.getRuntimeStats(kid);
    const snap = this.lastCombatSnapshot;
    const gearTiers = snap ? snap.gearTiers : createInitialGearTiers();
    const gearBonuses = snap ? snap.gearBonuses : {};
    const isMax = rt.level >= MAX_LEVEL || rt.xpToNext <= 0;
    const xpPct = isMax
      ? 100
      : Math.min(100, Math.round((rt.xp / rt.xpToNext) * 100));

    const skillsHtml = kid.skills
      .map(
        (skill, idx) => `
          <div class="skill-card">
            <div class="skill-card-top">
              <span class="skill-name">[${idx === 0 ? 'Q' : 'R'}] ${skill.name}</span>
              <span class="skill-meta-pills">
                <span class="skill-tag skill-tag-${skill.tag.toLowerCase()}">${skill.tag}</span>
                <span class="skill-cost">${skill.focusCost > 0 ? `${skill.focusCost} FOC` : 'FREE'}</span>
              </span>
            </div>
            <div class="skill-desc">${skill.description}</div>
          </div>
        `
      )
      .join('');

    const statsHtml = MODERN_STATS.map((meta) => {
      const value =
        meta.key === 'energy'
          ? `${rt.energy}/${rt.maxEnergy}`
          : meta.key === 'focus'
          ? `${rt.focus}/${rt.maxFocus}`
          : `${rt.stats[meta.key]}`;
      const numVal =
        meta.key === 'energy'
          ? rt.maxEnergy
          : meta.key === 'focus'
          ? rt.maxFocus
          : rt.stats[meta.key];
      const barScale = getStatBarScale(meta.key, numVal);
      const pct = Math.min(100, Math.round((numVal / barScale) * 100));
      const isHighlight = highlightSet.has(meta.key);
      const gBonus = gearBonuses[meta.key] ?? 0;
      const gearTagHtml =
        gBonus > 0
          ? `<span class="stat-gear-tag" title="From Sam's Bike Shop Gear">(+${gBonus} GEAR)</span>`
          : '';
      return `
        <div class="stat-row ${isHighlight ? 'stat-highlight' : ''}" title="${meta.description}">
          <div class="stat-row-top">
            <span class="stat-label">
              <span class="stat-dot" style="background:${meta.color}"></span>
              ${meta.label}
              <span class="stat-equiv">(${meta.classicEquiv})</span>
              ${isHighlight ? '<span class="stat-star" title="High Growth Specialty">★</span>' : ''}
            </span>
            <span class="stat-num">${value}${gearTagHtml}</span>
          </div>
          <div class="stat-track">
            <div class="stat-fill" style="width:${pct}%; background:${meta.color}"></div>
          </div>
          <div class="stat-desc">${meta.description}</div>
        </div>
      `;
    }).join('');

    const gearGridHtml = MODERN_GEAR_SLOTS.map((slot) => {
      const tier = gearTiers[slot.id] ?? 0;
      const bonus = getGearTierBonus(slot.id, tier);
      const name = getGearCurrentName(slot.id, tier);
      const statMeta = STAT_META_BY_KEY[slot.stat];
      const tierClass =
        tier >= MAX_GEAR_TIER
          ? 'tier-max'
          : tier > 0
          ? 'tier-upgraded'
          : '';
      return `
        <div class="party-gear-card" style="border-left-color:${slot.accentColor}">
          <div class="party-gear-top">
            <span class="party-gear-name">${name}</span>
            <span class="party-gear-tier ${tierClass}">TIER ${tier}/${MAX_GEAR_TIER}</span>
          </div>
          <div class="party-gear-meta">
            <span>${slot.slotLabel}</span>
            <span class="party-gear-bonus" style="color:${statMeta.color}">
              ${bonus > 0 ? `+${bonus} ${statMeta.label.toUpperCase()}` : 'STOCK (+0)'}
            </span>
          </div>
        </div>
      `;
    }).join('');

    const allTraits = getAllTraits(kid.id);
    const unlockedIds = new Set(rt.unlockedTraits.map((t) => t.id));
    const passivesHtml = allTraits
      .map((trait) => {
        const unlocked = unlockedIds.has(trait.id);
        return `
          <div class="passive-card ${unlocked ? 'passive-unlocked' : 'passive-locked'}">
            <div class="passive-card-top">
              <span class="passive-name">${unlocked ? '★ ' : ''}${trait.name}</span>
              <span class="passive-lv-tag ${unlocked ? 'unlocked' : ''}">
                ${unlocked ? `LV ${trait.unlockLevel} ACTIVE` : `LV ${trait.unlockLevel}`}
              </span>
            </div>
            <div class="passive-desc">${trait.description}</div>
          </div>
        `;
      })
      .join('');

    const statusSectionHtml =
      rt.statuses.length > 0
        ? `<div class="modal-status-row">${this.renderStatusBadgesHtml(rt.statuses)}</div>`
        : '';

    const pocketChange = snap ? snap.pocketChange : 25;
    const juiceBoxes = snap ? snap.juiceBoxes : 5;
    const batteryPacks = snap ? snap.batteryPacks : 3;
    const energyBars = snap ? snap.energyBars : 1;
    const cocoaThermoses = snap ? snap.cocoaThermoses : 0;
    const scrapParts = snap ? snap.scrapParts : 2;

    this.modalDetail.innerHTML = `
      <div class="kid-header">
        <img class="kid-detail-portrait" src="${kid.portraitPath}" alt="${kid.name}" style="border-color:${kid.accentColor}" />
        <div class="kid-header-info">
          <div class="kid-name-row">
            <h3>${kid.name}</h3>
            <span class="kid-lv-badge">LV ${rt.level} / ${MAX_LEVEL}</span>
            <span class="kid-title-tag">${kid.title}</span>
          </div>
          <div class="kid-role-line" style="color:${kid.accentColor}">${kid.role}</div>
          ${statusSectionHtml}
          <div class="kid-xp-bar-wrap">
            <span class="kid-xp-label">XP</span>
            <div class="kid-xp-track">
              <div class="kid-xp-fill" style="width:${xpPct}%"></div>
            </div>
            <span class="kid-xp-val">${isMax ? 'MAX LEVEL' : `${rt.xp} / ${rt.xpToNext}`}</span>
          </div>
          <p class="kid-bio">${kid.bio}</p>
        </div>
        <button type="button" class="lead-action-btn ${isLead ? 'active-lead' : ''}" id="btn-set-lead">
          ${isLead ? '★ PARTY LEAD' : 'SET AS LEAD'}
        </button>
      </div>

      <div class="stats-section-heading">CREW BACKPACK • LOOT &amp; CORNER STORE SNACKS</div>
      <div class="bag-loot-grid">
        <div class="bag-loot-card">
          <span class="bag-loot-label">Pocket Change</span>
          <span class="bag-loot-val" style="color:#fde047">${pocketChange}¢</span>
        </div>
        <div class="bag-loot-card">
          <span class="bag-loot-label">Scrap Parts</span>
          <span class="bag-loot-val" style="color:#fb923c">x${scrapParts}</span>
        </div>
        <div class="bag-loot-card">
          <span class="bag-loot-label">Juice Boxes [F]</span>
          <span class="bag-loot-val" style="color:#34d399">x${juiceBoxes}</span>
        </div>
        <div class="bag-loot-card">
          <span class="bag-loot-label">Battery Packs [G]</span>
          <span class="bag-loot-val" style="color:#38bdf8">x${batteryPacks}</span>
        </div>
        <div class="bag-loot-card">
          <span class="bag-loot-label">Energy Bars</span>
          <div class="bag-loot-card-row">
            <span class="bag-loot-val" style="color:#facc15">x${energyBars}</span>
            ${
              energyBars > 0
                ? '<button type="button" class="bag-use-btn" data-bag-use="energy_bar">USE</button>'
                : ''
            }
          </div>
        </div>
        <div class="bag-loot-card">
          <span class="bag-loot-label">Cocoa Thermos</span>
          <div class="bag-loot-card-row">
            <span class="bag-loot-val" style="color:#f472b6">x${cocoaThermoses}</span>
            ${
              cocoaThermoses > 0
                ? '<button type="button" class="bag-use-btn" data-bag-use="cocoa_thermos">USE</button>'
                : ''
            }
          </div>
        </div>
      </div>

      <div class="stats-section-heading" style="margin-top:9px">EQUIPPED MODERN GEAR (UPGRADE AT SAM'S BIKE SHOP)</div>
      <div class="party-gear-grid">
        ${gearGridHtml}
      </div>

      <div class="stats-section-heading" style="margin-top:9px">MODERN STATUS PROFILE (★ = HIGH GROWTH SPECIALTY)</div>
      <div class="stats-grid">
        ${statsHtml}
      </div>

      <div class="stats-section-heading" style="margin-top:9px">PASSIVE TRAITS (UNLOCKED EVERY 5 LEVELS)</div>
      <div class="passive-traits-grid">
        ${passivesHtml}
      </div>

      <div class="stats-section-heading" style="margin-top:9px">SIGNATURE OVERRIDE SKILLS (Q / R)</div>
      <div class="skills-grid">
        ${skillsHtml}
      </div>

      <div class="kid-loadout-row">
        <div class="loadout-card">
          <div class="loadout-heading">NEIGHBORHOOD TRAITS</div>
          <div class="pill-group">
            ${kid.traits.map((t) => `<span class="info-pill trait-pill">${t}</span>`).join('')}
          </div>
        </div>
        <div class="loadout-card">
          <div class="loadout-heading">SIGNATURE TOOLS</div>
          <div class="pill-group">
            ${kid.tools.map((t) => `<span class="info-pill gear-pill">${t}</span>`).join('')}
          </div>
        </div>
      </div>
    `;

    const leadBtn = document.getElementById('btn-set-lead');
    if (leadBtn) {
      leadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectLeadKid(kid.id);
      });
    }

    this.modalDetail
      .querySelectorAll<HTMLButtonElement>('[data-bag-use]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const itemId = btn.dataset.bagUse as 'energy_bar' | 'cocoa_thermos';
          this.callbacks.onUseShopConsumable(itemId);
        });
      });
  }

  setTitleHasSave(summary: SaveSlotSummary | null): void {
    if (!summary) {
      this.titleContinueBtn.classList.add('hidden');
      return;
    }
    this.titleContinueBtn.classList.remove('hidden');
    this.titleContinueBtn.title = `Saved at ${summary.kioskName} (Lv.${summary.avgLevel} • ${summary.coins}¢)`;
  }

  setMusicState(mode: MusicMode, activeTrack: MusicTrackId): void {
    const shortTrack =
      activeTrack === 'boss_theme'
        ? 'BOSS'
        : activeTrack === 'glitch_tension'
        ? 'GLITCH'
        : 'TOWN';
    if (mode === 'auto') {
      this.musicTrackBtn.textContent = `♪ AUTO:${shortTrack}`;
    } else {
      this.musicTrackBtn.textContent = `♪ ${MUSIC_TRACK_LABELS[mode]}`;
    }
    this.musicTrackBtn.classList.remove(
      'track-calm',
      'track-glitch',
      'track-boss'
    );
    if (activeTrack === 'boss_theme') {
      this.musicTrackBtn.classList.add('track-boss');
    } else if (activeTrack === 'glitch_tension') {
      this.musicTrackBtn.classList.add('track-glitch');
    } else {
      this.musicTrackBtn.classList.add('track-calm');
    }
  }

  openKioskModal(
    kiosk: PayphoneKioskDef,
    summary: SaveSlotSummary | null,
    charged: boolean
  ): void {
    this.kioskOpen = true;
    this.kioskTitle.textContent = kiosk.name;
    this.kioskSubtitle.textContent = kiosk.subtitle;
    this.kioskChargeBanner.textContent = charged
      ? '⚡ Crew devices plugged in! Restored +50% Energy & Focus and cleared static glitches.'
      : '⚡ Crew devices are already fully charged! Ready to save or load your progress.';
    this.kioskFeedback.classList.add('hidden');
    this.kioskFeedback.textContent = '';
    this.updateKioskSaveSummary(summary);
    this.kioskBackdrop.classList.remove('hidden');
    this.interactPrompt.classList.add('hidden');
  }

  updateKioskSaveSummary(summary: SaveSlotSummary | null): void {
    if (!summary) {
      this.kioskSaveTime.textContent = 'Empty Slot';
      this.kioskSaveSummary.innerHTML =
        'No saved progress yet. Click <strong>SAVE GAME</strong> to record your party levels, gear, quests, and location!';
      this.kioskLoadBtn.disabled = true;
      return;
    }
    this.kioskSaveTime.textContent = `Saved ${formatSaveTimestamp(summary.savedAt)}`;
    const statusLabel = summary.rooftopBossDefeated
      ? '★ Signal Restored (Post-Game)'
      : summary.arcadeNodeRecovered
      ? 'Arcade Node Stabilized'
      : 'Investigating Oakridge';
    this.kioskSaveSummary.innerHTML = `
      <div><strong>${summary.kioskName}</strong> • ${summary.zone}</div>
      <div class="kiosk-summary-grid">
        <div class="kiosk-summary-item">Crew Avg: <strong>LV ${summary.avgLevel}</strong></div>
        <div class="kiosk-summary-item">Change: <strong>${summary.coins}¢</strong> • Scrap: <strong>${summary.scrapParts}</strong></div>
        <div class="kiosk-summary-item">Quests: <strong>${summary.questsCompleted}/${summary.questsTotal}</strong></div>
        <div class="kiosk-summary-item">Status: <strong>${statusLabel}</strong></div>
      </div>
    `;
    this.kioskLoadBtn.disabled = false;
  }

  setKioskFeedback(message: string): void {
    this.kioskFeedback.textContent = message;
    this.kioskFeedback.classList.remove('hidden');
  }

  closeKioskModal(): void {
    this.kioskOpen = false;
    this.kioskBackdrop.classList.add('hidden');
  }

  isKioskModalOpen(): boolean {
    return this.kioskOpen;
  }

  showCredits(summary: EpilogueSummary): void {
    this.creditsOpen = true;
    this.creditsStatsGrid.innerHTML = `
      <div class="credits-stat-box">
        <span class="credits-stat-label">CREW LEVEL</span>
        <span class="credits-stat-val">LV ${summary.avgLevel}</span>
      </div>
      <div class="credits-stat-box">
        <span class="credits-stat-label">FINAL SCORE</span>
        <span class="credits-stat-val">${summary.score}</span>
      </div>
      <div class="credits-stat-box">
        <span class="credits-stat-label">GLITCHES CLEARED</span>
        <span class="credits-stat-val">${summary.defeatedEnemies}</span>
      </div>
      <div class="credits-stat-box">
        <span class="credits-stat-label">QUESTS DONE</span>
        <span class="credits-stat-val">${summary.questsCompleted}/${summary.questsTotal}</span>
      </div>
      <div class="credits-stat-box">
        <span class="credits-stat-label">POCKET CHANGE</span>
        <span class="credits-stat-val">${summary.coins}¢</span>
      </div>
      <div class="credits-stat-box">
        <span class="credits-stat-label">ARCADE NODE</span>
        <span class="credits-stat-val">${summary.arcadeNodeRecovered ? 'ONLINE' : 'ACTIVE'}</span>
      </div>
    `;
    this.creditsOverlay.classList.remove('hidden');
  }

  hideCredits(): void {
    this.creditsOpen = false;
    this.creditsOverlay.classList.add('hidden');
  }

  isCreditsOpen(): boolean {
    return this.creditsOpen;
  }
}
