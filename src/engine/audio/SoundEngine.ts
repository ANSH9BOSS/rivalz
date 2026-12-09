import { AUDIO_ASSET_CONFIG, type AudioPreferences } from '../../config/audio';

export type SoundEffectKind =
  | 'click'
  | 'hover'
  | 'copy'
  | 'transition'
  | 'nav-retract'
  | 'nav-enter'
  | 'shutter-close'
  | 'shutter-open'
  | 'shutter-corrupted'
  | 'shutter-ranked'
  | 'shutter-weapons'
  | 'menu-open'
  | 'menu-close'
  | 'logo-pulse'
  | 'intro-awakening'
  | 'intro-assemble'
  | 'intro-impact'
  | 'intro-reveal'
  | 'intro-enter'
  | 'weapon-dagger'
  | 'weapon-blade'
  | 'weapon-mace'
  | 'weapon-metallic'
  | 'watt-charge'
  | 'watt-drain'
  | 'watt-unlock'
  | 'watt-critical'
  | 'watt-reset';

class RivalzSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private ambientNoiseSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientEl: HTMLAudioElement | null = null;
  private userUnlocked = false;
  private ambientRunning = false;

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
      const amb =
        next.muted || !this.userUnlocked ? 0 : next.ambientVolume * 0.14;
      this.ambientGain.gain.setTargetAtTime(amb, this.ctx.currentTime, 0.25);
    }

    if (this.ambientEl) {
      this.ambientEl.volume = next.muted
        ? 0
        : next.masterVolume * next.ambientVolume;
      if (next.muted && !this.ambientEl.paused) {
        this.ambientEl.pause();
      } else if (!next.muted && this.userUnlocked && this.ambientEl.paused) {
        void this.ambientEl.play().catch(() => {});
      }
    }
  }

  public markUserUnlocked(): void {
    this.userUnlocked = true;
  }

  public unlockAndStartAmbient(): void {
    this.userUnlocked = true;
    if (this.prefs.muted) return;

    if (AUDIO_ASSET_CONFIG.ambientLoopUrl) {
      if (!this.ambientEl) {
        this.ambientEl = new Audio(AUDIO_ASSET_CONFIG.ambientLoopUrl);
        this.ambientEl.loop = true;
      }
      this.ambientEl.volume =
        this.prefs.masterVolume * this.prefs.ambientVolume;
      if (this.ambientEl.paused) {
        void this.ambientEl.play().catch(() => {});
      }
      this.ambientRunning = true;
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    // Prevent multiple overlapping ambient beds
    if (!this.ambientGain) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 165;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.value = 55; // A1 sub-drone

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 82.41; // E2 fifth harmonic

      // Seamless brown noise bed mixed softly under oscillators
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = ((lastOut + 0.02 * white) / 1.02) * 2.4;
        lastOut = data[i] / 2.4;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.18;

      const oscGainA = ctx.createGain();
      oscGainA.gain.value = 0.42;
      const oscGainB = ctx.createGain();
      oscGainB.gain.value = 0.25;

      oscA.connect(oscGainA);
      oscB.connect(oscGainB);
      oscGainA.connect(filter);
      oscGainB.connect(filter);
      noise.connect(noiseGain);
      noiseGain.connect(filter);

      filter.connect(gain);
      gain.connect(this.masterGain);

      oscA.start();
      oscB.start();
      noise.start();

      this.ambientFilter = filter;
      this.ambientGain = gain;
      this.ambientOscA = oscA;
      this.ambientOscB = oscB;
      this.ambientNoiseSource = noise;
    }

    this.ambientRunning = true;
    const targetGain = this.prefs.ambientVolume * 0.14;
    this.ambientGain.gain.cancelScheduledValues(ctx.currentTime);
    this.ambientGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.35);
  }

  public pauseAmbient(): void {
    this.ambientRunning = false;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
    }
    if (this.ambientEl && !this.ambientEl.paused) {
      this.ambientEl.pause();
    }
  }

  public modulateAmbient(scrollProgress: number): void {
    if (this.prefs.muted || !this.ambientRunning || !this.ctx || !this.ambientFilter) {
      return;
    }
    const cutoff = 135 + Math.min(1, Math.max(0, scrollProgress)) * 115;
    this.ambientFilter.frequency.setTargetAtTime(
      cutoff,
      this.ctx.currentTime,
      0.18,
    );
  }

  public triggerChapterCue(chapterIndex: number): void {
    if (this.prefs.muted || !this.userUnlocked) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state === 'suspended') return;
    const baseFreqs = [110, 130.81, 146.83, 164.81, 196];
    const freq = baseFreqs[chapterIndex % baseFreqs.length];
    this.tone(
      ctx,
      'sine',
      freq,
      freq * 1.01,
      0.4,
      this.prefs.ambientVolume * 0.045,
      ctx.currentTime,
    );
  }

  public playSfx(kind: SoundEffectKind): void {
    if (this.prefs.muted || !this.userUnlocked) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    if (kind === 'hover') {
      this.tone(ctx, 'sine', 520, 640, 0.055, this.prefs.sfxVolume * 0.04, now);
      return;
    }
    if (kind === 'click') {
      this.tone(ctx, 'triangle', 240, 110, 0.08, this.prefs.sfxVolume * 0.09, now);
      return;
    }
    if (kind === 'copy') {
      this.tone(ctx, 'sine', 587.33, 587.33, 0.06, this.prefs.sfxVolume * 0.095, now);
      this.tone(ctx, 'sine', 880, 880, 0.14, this.prefs.sfxVolume * 0.105, now + 0.055);
      return;
    }
    if (kind === 'nav-retract') {
      this.tone(ctx, 'sine', 360, 210, 0.12, this.prefs.sfxVolume * 0.045, now);
      return;
    }
    if (kind === 'nav-enter') {
      this.tone(ctx, 'sine', 280, 420, 0.14, this.prefs.sfxVolume * 0.05, now);
      return;
    }
    if (kind === 'shutter-close') {
      this.tone(ctx, 'triangle', 142, 62, 0.28, this.prefs.transitionVolume * 0.095, now);
      return;
    }
    if (kind === 'shutter-open') {
      this.tone(ctx, 'sine', 96, 172, 0.3, this.prefs.transitionVolume * 0.085, now);
      return;
    }
    if (kind === 'shutter-corrupted') {
      this.tone(ctx, 'sine', 98, 164.81, 0.34, this.prefs.transitionVolume * 0.09, now);
      this.tone(ctx, 'triangle', 65.4, 49, 0.38, this.prefs.transitionVolume * 0.08, now + 0.05);
      return;
    }
    if (kind === 'shutter-ranked') {
      this.tone(ctx, 'triangle', 320, 440, 0.18, this.prefs.transitionVolume * 0.075, now);
      this.tone(ctx, 'sine', 660, 587.33, 0.24, this.prefs.transitionVolume * 0.05, now + 0.06);
      return;
    }
    if (kind === 'shutter-weapons') {
      this.tone(ctx, 'triangle', 120, 48, 0.36, this.prefs.transitionVolume * 0.12, now);
      this.tone(ctx, 'sine', 293.66, 220, 0.22, this.prefs.transitionVolume * 0.06, now + 0.04);
      return;
    }
    if (kind === 'menu-open') {
      this.tone(ctx, 'sine', 110, 164.81, 0.24, this.prefs.transitionVolume * 0.075, now);
      return;
    }
    if (kind === 'menu-close') {
      this.tone(ctx, 'sine', 164.81, 98, 0.22, this.prefs.transitionVolume * 0.065, now);
      return;
    }
    if (kind === 'logo-pulse') {
      this.tone(ctx, 'sine', 329.63, 440, 0.18, this.prefs.sfxVolume * 0.08, now);
      this.tone(ctx, 'triangle', 164.81, 110, 0.22, this.prefs.sfxVolume * 0.065, now + 0.02);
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
    if (kind === 'weapon-dagger') {
      this.tone(ctx, 'sine', 640, 1280, 0.11, this.prefs.sfxVolume * 0.08, now);
      this.tone(ctx, 'triangle', 420, 210, 0.14, this.prefs.sfxVolume * 0.06, now + 0.04);
      return;
    }
    if (kind === 'weapon-blade') {
      this.tone(ctx, 'sine', 165, 330, 0.34, this.prefs.transitionVolume * 0.09, now);
      this.tone(ctx, 'triangle', 98, 65, 0.38, this.prefs.transitionVolume * 0.08, now + 0.05);
      return;
    }
    if (kind === 'weapon-mace') {
      this.tone(ctx, 'triangle', 110, 38, 0.42, this.prefs.transitionVolume * 0.14, now);
      this.tone(ctx, 'sine', 220, 146.83, 0.22, this.prefs.sfxVolume * 0.06, now + 0.08);
      return;
    }
    if (kind === 'weapon-metallic') {
      this.tone(ctx, 'triangle', 440, 520, 0.06, this.prefs.sfxVolume * 0.045, now);
      return;
    }
    if (kind === 'watt-charge') {
      this.tone(ctx, 'sine', 220, 440, 0.18, this.prefs.sfxVolume * 0.085, now);
      this.tone(ctx, 'triangle', 440, 660, 0.14, this.prefs.sfxVolume * 0.05, now + 0.06);
      return;
    }
    if (kind === 'watt-drain') {
      this.tone(ctx, 'triangle', 260, 96, 0.22, this.prefs.sfxVolume * 0.09, now);
      return;
    }
    if (kind === 'watt-unlock') {
      const vol = this.prefs.transitionVolume * 0.11;
      this.tone(ctx, 'sine', 196, 392, 0.35, vol, now);
      this.tone(ctx, 'triangle', 392, 587.33, 0.42, vol * 0.8, now + 0.08);
      this.tone(ctx, 'sine', 783.99, 783.99, 0.45, vol * 0.55, now + 0.16);
      return;
    }
    if (kind === 'watt-critical') {
      this.tone(ctx, 'sawtooth', 98, 44, 0.38, this.prefs.sfxVolume * 0.08, now);
      this.tone(ctx, 'triangle', 146, 73, 0.28, this.prefs.sfxVolume * 0.09, now + 0.04);
      return;
    }
    if (kind === 'watt-reset') {
      this.tone(ctx, 'sine', 330, 185, 0.2, this.prefs.sfxVolume * 0.065, now);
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
    this.ambientRunning = false;
    try {
      this.ambientOscA?.stop();
      this.ambientOscB?.stop();
      this.ambientNoiseSource?.stop();
      this.ambientEl?.pause();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // ignore cleanup errors
    }
    this.ambientOscA = null;
    this.ambientOscB = null;
    this.ambientNoiseSource = null;
    this.ambientFilter = null;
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
    gain.gain.linearRampToValueAtTime(
      peakGain,
      startTime + Math.min(0.025, duration * 0.25),
    );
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
