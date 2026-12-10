import type { WeaponSoundCueId } from '../../data/weaponsSmpRegistry';

export interface WeaponsAudioEvent {
  sound: WeaponSoundCueId;
  volume?: number;
  pitch?: number;
  tick: number;
}

const MAX_CONCURRENT_VOICES = 14;

/**
 * Procedural Web Audio synthesizer for Weapons SMP combat, utility, and relic cues.
 * Respects global mute/volume preferences, prevents clipping via bounded polyphony,
 * and cleans up all active oscillators/buffers immediately on disposal or pause.
 */
class WeaponsSoundSynthesizer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices = 0;
  public enabled = false;
  public volume = 0.5;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.enabled) return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer) {
      const length = Math.floor(this.ctx.sampleRate * 1.4);
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public syncSettings(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.volume : 0,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public play(sound: WeaponSoundCueId, volume = 0.85, pitch = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.enabled) return;
    if (this.activeVoices >= MAX_CONCURRENT_VOICES) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.02, Math.min(1, volume)) * 0.22;
    const p = Math.max(0.45, Math.min(2.1, pitch));

    switch (sound) {
      case 'SWORD_SWEEP':
        this.playNoise(ctx, 900 * p, 2400 * p, 0.14, vol * 0.75, now);
        this.playTone(ctx, 'triangle', 320 * p, 190 * p, 0.11, vol * 0.45, now);
        break;
      case 'HEAVY_CLANG':
        this.playTone(ctx, 'triangle', 145 * p, 70 * p, 0.34, vol * 1.1, now);
        this.playTone(ctx, 'square', 380 * p, 240 * p, 0.16, vol * 0.4, now);
        this.playNoise(ctx, 1100 * p, 260 * p, 0.15, vol * 0.5, now);
        break;
      case 'CRIT_STRIKE':
        this.playTone(ctx, 'sawtooth', 420 * p, 180 * p, 0.12, vol * 0.55, now);
        this.playNoise(ctx, 2200 * p, 650 * p, 0.11, vol * 0.7, now);
        break;
      case 'VOID_SLASH':
        this.playNoise(ctx, 2600 * p, 420 * p, 0.22, vol * 0.8, now);
        this.playTone(ctx, 'sawtooth', 260 * p, 95 * p, 0.26, vol * 0.65, now);
        break;
      case 'VOID_PULL':
        this.playTone(ctx, 'sine', 95 * p, 390 * p, 0.32, vol * 0.85, now);
        this.playNoise(ctx, 320 * p, 1450 * p, 0.28, vol * 0.55, now);
        break;
      case 'TRIDENT_THUNDER':
        this.playNoise(ctx, 3000 * p, 110 * p, 0.58, vol * 1.1, now);
        this.playTone(ctx, 'sawtooth', 160 * p, 52 * p, 0.45, vol * 0.65, now);
        break;
      case 'WATER_SPLASH':
        this.playNoise(ctx, 500 * p, 1950 * p, 0.32, vol * 0.85, now);
        this.playTone(ctx, 'sine', 240 * p, 480 * p, 0.18, vol * 0.45, now);
        break;
      case 'WITHER_SHOOT':
        this.playTone(ctx, 'sawtooth', 190 * p, 72 * p, 0.28, vol * 0.7, now);
        this.playNoise(ctx, 900 * p, 210 * p, 0.24, vol * 0.6, now);
        break;
      case 'WITHER_AMBIENT':
        this.playTone(ctx, 'triangle', 92 * p, 68 * p, 0.46, vol * 0.75, now);
        this.playTone(ctx, 'sine', 138 * p, 102 * p, 0.44, vol * 0.45, now);
        break;
      case 'GENERIC_EXPLODE':
        this.playNoise(ctx, 880 * p, 55 * p, 0.5, vol * 1.15, now);
        this.playTone(ctx, 'triangle', 96 * p, 34 * p, 0.44, vol * 0.85, now);
        break;
      case 'SONIC_BOOM':
        this.playTone(ctx, 'sawtooth', 520 * p, 62 * p, 0.48, vol * 0.9, now);
        this.playNoise(ctx, 2100 * p, 120 * p, 0.42, vol * 0.95, now);
        break;
      case 'ICE_SHATTER':
        this.playNoise(ctx, 4200 * p, 1400 * p, 0.22, vol * 0.8, now);
        this.playTone(ctx, 'sine', 1320 * p, 640 * p, 0.18, vol * 0.5, now);
        break;
      case 'ANVIL_LAND':
        this.playTone(ctx, 'triangle', 175 * p, 84 * p, 0.38, vol * 1.05, now);
        this.playTone(ctx, 'square', 450 * p, 330 * p, 0.2, vol * 0.42, now);
        break;
      case 'BREEZE_DEFLECT':
        this.playNoise(ctx, 460 * p, 1650 * p, 0.28, vol * 0.8, now);
        this.playTone(ctx, 'sine', 290 * p, 590 * p, 0.2, vol * 0.65, now);
        break;
      case 'BOW_SHOOT':
        this.playNoise(ctx, 1800 * p, 650 * p, 0.11, vol * 0.65, now);
        this.playTone(ctx, 'triangle', 480 * p, 220 * p, 0.09, vol * 0.5, now);
        break;
      case 'SHIELD_BLOCK':
        this.playTone(ctx, 'square', 230 * p, 140 * p, 0.14, vol * 0.6, now);
        this.playNoise(ctx, 1400 * p, 420 * p, 0.12, vol * 0.6, now);
        break;
      case 'FIRE_BLAST':
        this.playNoise(ctx, 640 * p, 160 * p, 0.36, vol * 0.9, now);
        this.playTone(ctx, 'sawtooth', 160 * p, 80 * p, 0.28, vol * 0.5, now);
        break;
      case 'STONE_BREAK':
        this.playNoise(ctx, 1200 * p, 320 * p, 0.12, vol * 0.75, now);
        this.playTone(ctx, 'triangle', 140 * p, 75 * p, 0.08, vol * 0.55, now);
        break;
      case 'WOOD_BREAK':
        this.playNoise(ctx, 720 * p, 220 * p, 0.14, vol * 0.7, now);
        this.playTone(ctx, 'triangle', 195 * p, 110 * p, 0.11, vol * 0.55, now);
        break;
      case 'LEVELUP': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, idx) => {
          this.playTone(ctx, 'triangle', f, f, 0.16, vol * 0.55, now + idx * 0.06);
        });
        break;
      }
      case 'HEARTBEAT_CRASH':
        this.playTone(ctx, 'sine', 78 * p, 42 * p, 0.22, vol * 0.95, now);
        this.playTone(ctx, 'sine', 68 * p, 36 * p, 0.24, vol * 0.8, now + 0.16);
        break;
    }
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.masterGain || this.activeVoices >= MAX_CONCURRENT_VOICES) return;
    this.activeVoices += 1;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(24, freqEnd),
        startTime + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoise(
    ctx: AudioContext,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.masterGain || !this.noiseBuffer || this.activeVoices >= MAX_CONCURRENT_VOICES) {
      return;
    }
    this.activeVoices += 1;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.5;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      startTime + duration,
    );
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  public stopAll(): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
    }
  }

  public dispose(): void {
    try {
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // ignore
    }
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.activeVoices = 0;
  }
}

export const weaponsSoundSynth = new WeaponsSoundSynthesizer();
