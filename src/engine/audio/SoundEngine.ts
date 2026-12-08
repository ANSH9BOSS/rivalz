import { AUDIO_ASSET_CONFIG, type AudioPreferences } from '../../config/audio';

export type SoundEffectKind =
  | 'click'
  | 'hover'
  | 'copy'
  | 'transition'
  | 'intro-awakening'
  | 'intro-assemble'
  | 'intro-impact'
  | 'intro-reveal'
  | 'intro-enter';

class RivalzSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientEl: HTMLAudioElement | null = null;
  private prefs: AudioPreferences = {
    muted: true,
    masterVolume: 0.75,
    ambientVolume: 0.35,
    sfxVolume: 0.55,
    transitionVolume: 0.5,
  };

  public syncPreferences(next: AudioPreferences): void {
    this.prefs = next;
    if (this.masterGain && this.ctx) {
      const target = next.muted ? 0 : next.masterVolume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    }
    if (this.ambientGain && this.ctx) {
      const amb = next.muted ? 0 : next.ambientVolume * 0.14;
      this.ambientGain.gain.setTargetAtTime(amb, this.ctx.currentTime, 0.25);
    }
    if (this.ambientEl) {
      this.ambientEl.volume = next.muted
        ? 0
        : next.masterVolume * next.ambientVolume;
      if (next.muted && !this.ambientEl.paused) {
        this.ambientEl.pause();
      } else if (!next.muted && this.ambientEl.paused) {
        void this.ambientEl.play().catch(() => {});
      }
    }
  }

  public unlockAndStartAmbient(): void {
    if (this.prefs.muted) return;

    if (AUDIO_ASSET_CONFIG.ambientLoopUrl) {
      if (!this.ambientEl) {
        this.ambientEl = new Audio(AUDIO_ASSET_CONFIG.ambientLoopUrl);
        this.ambientEl.loop = true;
      }
      this.ambientEl.volume =
        this.prefs.masterVolume * this.prefs.ambientVolume;
      void this.ambientEl.play().catch(() => {});
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    if (!this.ambientGain) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 185;

      const gain = ctx.createGain();
      gain.gain.value = this.prefs.ambientVolume * 0.14;

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.value = 55; // A1 sub-drone

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 82.41; // E2 fifth harmonic

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      oscA.start();
      oscB.start();

      this.ambientGain = gain;
      this.ambientOscA = oscA;
      this.ambientOscB = oscB;
    }
  }

  public playSfx(kind: SoundEffectKind): void {
    if (this.prefs.muted) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    if (kind === 'hover') {
      this.tone(ctx, 'sine', 520, 640, 0.055, this.prefs.sfxVolume * 0.045, now);
      return;
    }

    if (kind === 'click') {
      this.tone(ctx, 'triangle', 240, 110, 0.085, this.prefs.sfxVolume * 0.1, now);
      return;
    }

    if (kind === 'copy') {
      this.tone(ctx, 'sine', 587.33, 587.33, 0.06, this.prefs.sfxVolume * 0.1, now);
      this.tone(ctx, 'sine', 880, 880, 0.14, this.prefs.sfxVolume * 0.11, now + 0.055);
      return;
    }

    if (kind === 'intro-awakening') {
      this.tone(ctx, 'sine', 48, 72, 0.55, this.prefs.ambientVolume * 0.18, now);
      return;
    }

    if (kind === 'intro-assemble') {
      this.tone(ctx, 'triangle', 320, 480, 0.07, this.prefs.sfxVolume * 0.08, now);
      this.tone(ctx, 'sine', 640, 520, 0.08, this.prefs.sfxVolume * 0.06, now + 0.09);
      return;
    }

    if (kind === 'intro-impact') {
      this.tone(ctx, 'triangle', 128, 42, 0.34, this.prefs.sfxVolume * 0.18, now);
      return;
    }

    if (kind === 'intro-reveal') {
      const vol = this.prefs.transitionVolume * 0.1;
      this.tone(ctx, 'sine', 110, 110, 0.75, vol, now);
      this.tone(ctx, 'triangle', 164.81, 164.81, 0.75, vol * 0.7, now + 0.03);
      this.tone(ctx, 'sine', 220, 220, 0.8, vol * 0.6, now + 0.06);
      return;
    }

    if (kind === 'intro-enter' || kind === 'transition') {
      this.tone(
        ctx,
        'sine',
        145,
        66,
        0.32,
        this.prefs.transitionVolume * 0.11,
        now,
      );
    }
  }

  public dispose(): void {
    try {
      this.ambientOscA?.stop();
      this.ambientOscB?.stop();
      this.ambientEl?.pause();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // ignore cleanup errors
    }
    this.ambientOscA = null;
    this.ambientOscB = null;
    this.ambientGain = null;
    this.ambientEl = null;
    this.ctx = null;
    this.masterGain = null;
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.masterGain) return;
    const gain = ctx.createGain();
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        startTime + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.prefs.muted
        ? 0
        : this.prefs.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }
}

export const soundEngine = new RivalzSoundEngine();
