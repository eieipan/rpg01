import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';
import { MusicMode, MusicTrackId } from './types';

interface ChiptunePattern {
  bpm: number;
  stepsPerBeat: number;
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  arpWave: OscillatorType;
  leadGain: number;
  bassGain: number;
  arpGain: number;
  leadNotes: Array<number | null>; // MIDI note numbers
  bassNotes: Array<number | null>;
  arpNotes: Array<number | null>;
  hatPattern: number[]; // 0 = off, 1 = soft hat, 2 = snare/accent
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 3 distinct retro-modern chiptune tracks (32-step loops)
const CHIPTUNE_TRACKS: Record<MusicTrackId, ChiptunePattern> = {
  // 1. Calm Town: warm, upbeat suburban JRPG melody (C Major / pentatonic sunshine)
  calm_town: {
    bpm: 118,
    stepsPerBeat: 2, // 8th notes
    leadWave: 'triangle',
    bassWave: 'triangle',
    arpWave: 'square',
    leadGain: 0.14,
    bassGain: 0.15,
    arpGain: 0.045,
    leadNotes: [
      72, null, 76, 79, 84, null, 79, 76,
      74, null, 77, 81, 79, null, 76, null,
      72, null, 76, 79, 81, null, 84, 79,
      76, 74, 72, null, 74, null, null, null,
    ],
    bassNotes: [
      48, null, 55, null, 48, null, 55, null,
      53, null, 57, null, 55, null, 50, null,
      45, null, 52, null, 53, null, 57, null,
      55, null, 50, null, 48, null, 55, null,
    ],
    arpNotes: [
      60, 64, 67, 64, 60, 64, 67, 64,
      65, 69, 72, 69, 67, 71, 74, 71,
      57, 60, 64, 60, 65, 69, 72, 69,
      67, 71, 74, 71, 60, 64, 67, 72,
    ],
    hatPattern: [
      1, 0, 1, 0, 2, 0, 1, 0,
      1, 0, 1, 0, 2, 0, 1, 1,
      1, 0, 1, 0, 2, 0, 1, 0,
      1, 0, 1, 0, 2, 0, 1, 0,
    ],
  },

  // 2. Glitch Tension: syncopated synth bass + neon minor arpeggios (D Minor / Phrygian)
  glitch_tension: {
    bpm: 136,
    stepsPerBeat: 2,
    leadWave: 'square',
    bassWave: 'sawtooth',
    arpWave: 'square',
    leadGain: 0.095,
    bassGain: 0.11,
    arpGain: 0.055,
    leadNotes: [
      74, null, 77, null, 81, 80, 77, null,
      74, null, null, 72, 74, null, 69, null,
      70, null, 74, null, 77, 76, 74, null,
      73, null, 76, 79, 81, null, 76, null,
    ],
    bassNotes: [
      38, 38, null, 38, 45, null, 38, 41,
      38, null, 45, 38, null, 41, 43, null,
      34, 34, null, 34, 41, null, 34, 38,
      33, null, 40, 33, 45, null, 40, 37,
    ],
    arpNotes: [
      62, 65, 69, 74, 69, 65, 62, 65,
      62, 65, 69, 72, 69, 65, 62, 69,
      58, 62, 65, 70, 65, 62, 58, 62,
      57, 61, 64, 69, 64, 61, 57, 64,
    ],
    hatPattern: [
      2, 1, 0, 1, 2, 0, 1, 1,
      2, 1, 0, 1, 2, 1, 0, 1,
      2, 1, 0, 1, 2, 0, 1, 1,
      2, 1, 1, 1, 2, 0, 2, 1,
    ],
  },

  // 3. Boss Theme: high-energy driving chiptune for The 404 Golem (E Minor / heroic urgency)
  boss_theme: {
    bpm: 158,
    stepsPerBeat: 2,
    leadWave: 'square',
    bassWave: 'sawtooth',
    arpWave: 'triangle',
    leadGain: 0.115,
    bassGain: 0.125,
    arpGain: 0.065,
    leadNotes: [
      76, 76, 79, 83, 82, 83, 79, 76,
      74, 74, 78, 81, 79, null, 76, null,
      72, 76, 79, 84, 83, 79, 76, 79,
      81, 83, 86, 83, 88, null, 83, null,
    ],
    bassNotes: [
      40, 40, 52, 40, 40, 52, 43, 40,
      38, 38, 50, 38, 38, 50, 42, 38,
      36, 36, 48, 36, 36, 48, 39, 36,
      35, 35, 47, 35, 38, 42, 47, 40,
    ],
    arpNotes: [
      64, 67, 71, 76, 71, 67, 64, 71,
      62, 66, 69, 74, 69, 66, 62, 69,
      60, 64, 67, 72, 67, 64, 60, 67,
      59, 63, 66, 71, 66, 63, 71, 75,
    ],
    hatPattern: [
      2, 1, 1, 1, 2, 1, 1, 1,
      2, 1, 1, 1, 2, 1, 2, 1,
      2, 1, 1, 1, 2, 1, 1, 1,
      2, 1, 2, 1, 2, 2, 1, 2,
    ],
  },
};

export const MUSIC_TRACK_LABELS: Record<MusicTrackId, string> = {
  calm_town: 'CALM TOWN',
  glitch_tension: 'GLITCH TENSION',
  boss_theme: 'BOSS THEME',
};

export class GameAudio {
  private manager: AudioManager;
  private loaded = false;
  private bgmRequested = false;

  private musicMode: MusicMode = 'auto';
  private autoTrack: MusicTrackId = 'calm_town';
  private activeTrack: MusicTrackId = 'calm_town';
  private seqTimer: number | null = null;
  private seqStep = 0;
  private noiseBuffer: AudioBuffer | null = null;

  constructor() {
    this.manager = createAudio({
      bgmVolume: 0.44,
      sfxVolume: 0.68,
      muteStorageKey: 'signal_break_muted',
      defaultSfxMinGapMs: 45,
    });
  }

  async preload(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    await this.manager.load({
      sfx_step: 'assets/audio/sfx_step.wav',
      sfx_click: 'assets/audio/sfx_click.wav',
      sfx_switch: 'assets/audio/sfx_switch.wav',
      sfx_panel: 'assets/audio/sfx_panel.wav',
      sfx_glitch: 'assets/audio/sfx_glitch.wav',
      sfx_hit: 'assets/audio/sfx_hit.wav',
      sfx_crit: 'assets/audio/sfx_crit.wav',
      sfx_skill: 'assets/audio/sfx_skill.wav',
      sfx_heal: 'assets/audio/sfx_heal.wav',
      sfx_enemy_hit: 'assets/audio/sfx_enemy_hit.wav',
      sfx_victory: 'assets/audio/sfx_victory.wav',
    });
    if (this.bgmRequested && !this.manager.isMuted()) {
      this.startChiptuneLoop();
    }
  }

  unlockAndStartBgm(): void {
    this.manager.unlock();
    this.bgmRequested = true;
    this.startChiptuneLoop();
    void this.preload();
  }

  getMusicMode(): MusicMode {
    return this.musicMode;
  }

  getActiveTrack(): MusicTrackId {
    return this.activeTrack;
  }

  setMusicMode(mode: MusicMode): void {
    this.musicMode = mode;
    const nextTrack: MusicTrackId =
      mode === 'auto' ? this.autoTrack : mode;
    this.switchActiveTrack(nextTrack);
  }

  cycleMusicMode(): MusicMode {
    const order: MusicMode[] = [
      'auto',
      'calm_town',
      'glitch_tension',
      'boss_theme',
    ];
    const idx = order.indexOf(this.musicMode);
    const next = order[(idx + 1) % order.length];
    this.setMusicMode(next);
    return next;
  }

  setAutoTrack(track: MusicTrackId): void {
    this.autoTrack = track;
    if (this.musicMode === 'auto') {
      this.switchActiveTrack(track);
    }
  }

  // Legacy helper mapped to new chiptune tracks
  setBgmTrack(track: 'bgm_oakridge' | 'bgm_arcade' | 'bgm_boss'): void {
    const mapped: MusicTrackId =
      track === 'bgm_boss'
        ? 'boss_theme'
        : track === 'bgm_arcade'
        ? 'glitch_tension'
        : 'calm_town';
    this.setAutoTrack(mapped);
  }

  private switchActiveTrack(track: MusicTrackId): void {
    if (this.activeTrack === track && this.seqTimer !== null) return;
    this.activeTrack = track;
    this.seqStep = 0;
    if (this.bgmRequested && !this.manager.isMuted()) {
      this.startChiptuneLoop();
    }
  }

  private stopChiptuneLoop(): void {
    if (this.seqTimer !== null) {
      window.clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
  }

  private startChiptuneLoop(): void {
    this.stopChiptuneLoop();
    if (this.manager.isMuted() || !this.bgmRequested) return;
    const pattern = CHIPTUNE_TRACKS[this.activeTrack];
    const stepMs = Math.round((60 / pattern.bpm / pattern.stepsPerBeat) * 1000);
    this.scheduleChiptuneStep();
    this.seqTimer = window.setInterval(() => {
      this.scheduleChiptuneStep();
    }, stepMs);
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private scheduleChiptuneStep(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.bgmGain;
    if (!ctx || !dest || ctx.state !== 'running') return;

    const pattern = CHIPTUNE_TRACKS[this.activeTrack];
    const stepIdx = this.seqStep % pattern.leadNotes.length;
    this.seqStep = (this.seqStep + 1) % pattern.leadNotes.length;

    const stepSec = 60 / pattern.bpm / pattern.stepsPerBeat;
    const now = ctx.currentTime + 0.015;

    try {
      // Lead voice
      const leadMidi = pattern.leadNotes[stepIdx];
      if (leadMidi !== null) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = pattern.leadWave;
        osc.frequency.setValueAtTime(midiToHz(leadMidi), now);
        const dur = stepSec * 0.88;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(pattern.leadGain, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      }

      // Bass voice
      const bassMidi = pattern.bassNotes[stepIdx];
      if (bassMidi !== null) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(
          this.activeTrack === 'calm_town' ? 680 : 960,
          now
        );
        osc.type = pattern.bassWave;
        osc.frequency.setValueAtTime(midiToHz(bassMidi), now);
        const dur = stepSec * 0.92;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(pattern.bassGain, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      }

      // Arpeggio / chord shimmer voice
      const arpMidi = pattern.arpNotes[stepIdx];
      if (arpMidi !== null) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = pattern.arpWave;
        osc.frequency.setValueAtTime(midiToHz(arpMidi), now);
        const dur = stepSec * 0.55;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(pattern.arpGain, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + dur + 0.015);
      }

      // Light chiptune percussion (hi-hat / snare)
      const perc = pattern.hatPattern[stepIdx] ?? 0;
      if (perc > 0) {
        const src = ctx.createBufferSource();
        src.buffer = this.getNoiseBuffer(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = perc === 2 ? 'bandpass' : 'highpass';
        filter.frequency.setValueAtTime(perc === 2 ? 2200 : 6400, now);
        const gain = ctx.createGain();
        const vol =
          this.activeTrack === 'calm_town'
            ? perc === 2
              ? 0.032
              : 0.014
            : perc === 2
            ? 0.055
            : 0.024;
        const dur = perc === 2 ? 0.065 : 0.03;
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        src.start(now);
        src.stop(now + dur + 0.01);
      }
    } catch {
      // Ignore transient scheduling errors
    }
  }

  playStep(): void {
    this.manager.playSfx('sfx_step', {
      volume: 0.36,
      jitter: 0.14,
      minGapMs: 220,
    });
  }

  playClick(): void {
    this.manager.playSfx('sfx_click', { volume: 0.55, jitter: 0.05 });
  }

  playSwitch(): void {
    this.manager.playSfx('sfx_switch', { volume: 0.6, jitter: 0.04 });
  }

  playPanel(): void {
    this.manager.playSfx('sfx_panel', { volume: 0.5 });
  }

  playGlitch(): void {
    this.manager.playSfx('sfx_glitch', { volume: 0.55, minGapMs: 320 });
  }

  playProximityAlert(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playGlitch();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [660, 990];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        const start = now + idx * 0.055;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.075);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + 0.085);
      });
    } catch {
      this.playGlitch();
    }
  }

  playHit(): void {
    this.manager.playSfx('sfx_hit', { volume: 0.55, jitter: 0.1, minGapMs: 65 });
  }

  playCrit(): void {
    this.manager.playSfx('sfx_crit', { volume: 0.7, jitter: 0.05, minGapMs: 80 });
  }

  playSkill(): void {
    this.manager.playSfx('sfx_skill', { volume: 0.65, jitter: 0.04, minGapMs: 80 });
  }

  playHeal(): void {
    this.manager.playSfx('sfx_heal', { volume: 0.65, minGapMs: 100 });
  }

  playEnemyHit(): void {
    this.manager.playSfx('sfx_enemy_hit', { volume: 0.5, jitter: 0.1, minGapMs: 85 });
  }

  playVictory(): void {
    this.manager.playSfx('sfx_victory', { volume: 0.68, minGapMs: 180 });
  }

  playKioskSave(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playQuestUpdate();
      return;
    }
    try {
      const now = ctx.currentTime;
      // Retro payphone dial chirp + ascending save confirmation triad
      const notes = [697, 880, 1046.5, 1318.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        const start = now + idx * 0.075;
        const dur = idx === notes.length - 1 ? 0.32 : 0.095;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playQuestUpdate();
    }
  }

  playKioskLoad(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playPanel();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + idx * 0.06;
        const dur = idx === notes.length - 1 ? 0.25 : 0.08;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playPanel();
    }
  }

  playTowerRestore(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playDoorUnlock();
      return;
    }
    try {
      const now = ctx.currentTime;
      // Radiant 6-note rising fanfare for Oakridge Wi-Fi coming back online
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'square';
        const start = now + idx * 0.09;
        const dur = idx === notes.length - 1 ? 0.55 : 0.14;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.03);
      });
    } catch {
      this.playDoorUnlock();
    }
  }

  playLevelUp(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playVictory();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5-E5-G5-C6 bright JRPG arpeggio
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === notes.length - 1 ? 'triangle' : 'square';
        const start = now + idx * 0.085;
        const dur = idx === notes.length - 1 ? 0.36 : 0.11;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playVictory();
    }
  }

  private lastBlipMs = 0;

  playTypewriterBlip(pitchHz = 440, glitchy = false): void {
    if (this.manager.isMuted()) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBlipMs < 42) return;
    this.lastBlipMs = nowMs;

    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const jitter = 1 + (Math.random() - 0.5) * (glitchy ? 0.22 : 0.1);
      osc.type = glitchy ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(pitchHz * jitter, now);
      if (glitchy) {
        osc.frequency.setValueAtTime(pitchHz * 0.72, now + 0.015);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(glitchy ? 0.085 : 0.1, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.042);
    } catch {
      // Ignore audio scheduling errors before gesture unlock
    }
  }

  playPriceGunBeep(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playGlitch();
      return;
    }
    try {
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const g1 = ctx.createGain();
      osc1.type = 'square';
      osc1.frequency.setValueAtTime(1680, now);
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(0.11, now + 0.008);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc1.connect(g1);
      g1.connect(dest);
      osc1.start(now);
      osc1.stop(now + 0.12);

      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(195, now + 0.13);
      osc2.frequency.linearRampToValueAtTime(120, now + 0.28);
      g2.gain.setValueAtTime(0.0001, now + 0.13);
      g2.gain.linearRampToValueAtTime(0.1, now + 0.145);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      osc2.connect(g2);
      g2.connect(dest);
      osc2.start(now + 0.13);
      osc2.stop(now + 0.32);
    } catch {
      this.playGlitch();
    }
  }

  playQuestUpdate(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playSwitch();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [587.33, 880.0];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + idx * 0.095;
        const dur = idx === 1 ? 0.24 : 0.1;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playSwitch();
    }
  }

  playPurchase(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playClick();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [880, 1174.66];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + idx * 0.065;
        const dur = idx === 1 ? 0.2 : 0.08;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.15, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playClick();
    }
  }

  playCraftUpgrade(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playLevelUp();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'square' : 'triangle';
        const start = now + idx * 0.07;
        const dur = idx === notes.length - 1 ? 0.3 : 0.1;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playLevelUp();
    }
  }

  playSwitchTile(litCount: number): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playSwitch();
      return;
    }
    try {
      const now = ctx.currentTime;
      const freqs = [440, 554.37, 659.25];
      const freq = freqs[Math.min(Math.max(0, litCount - 1), freqs.length - 1)];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      this.playSwitch();
    }
  }

  playDoorUnlock(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playVictory();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'square';
        const start = now + idx * 0.075;
        const dur = idx === notes.length - 1 ? 0.4 : 0.11;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playVictory();
    }
  }

  playShieldBreak(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playCrit();
      return;
    }
    try {
      const now = ctx.currentTime;
      const notes = [880, 659.25, 440, 220];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const start = now + idx * 0.045;
        const dur = 0.14;
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.65, start + dur);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playCrit();
    }
  }

  playBossPhase2(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playGlitch();
      return;
    }
    try {
      const now = ctx.currentTime;
      const low = ctx.createOscillator();
      const lg = ctx.createGain();
      low.type = 'sawtooth';
      low.frequency.setValueAtTime(140, now);
      low.frequency.exponentialRampToValueAtTime(52, now + 0.45);
      lg.gain.setValueAtTime(0.0001, now);
      lg.gain.linearRampToValueAtTime(0.22, now + 0.02);
      lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      low.connect(lg);
      lg.connect(dest);
      low.start(now);
      low.stop(now + 0.5);

      const notes = [293.66, 369.99, 440, 587.33];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        const start = now + 0.14 + idx * 0.07;
        const dur = idx === notes.length - 1 ? 0.34 : 0.1;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.13, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } catch {
      this.playGlitch();
    }
  }

  toggleMute(): boolean {
    this.manager.unlock();
    const muted = this.manager.toggleMute();
    if (muted) {
      this.stopChiptuneLoop();
    } else if (this.bgmRequested) {
      this.startChiptuneLoop();
    }
    return muted;
  }

  isMuted(): boolean {
    return this.manager.isMuted();
  }
}
