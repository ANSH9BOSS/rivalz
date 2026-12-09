import type { AbilityAudioCue } from './AbilitySimulationEngine';

/**
 * Procedural Web Audio synthesizer reproducing Minecraft RankedSMPX cues
 * (ENTITY_BREEZE_DEFLECT, BLOCK_ANVIL_LAND, ITEM_TRIDENT_THUNDER,
 * NOTE_BLOCK_HAT pitch progression, PLAYER_LEVELUP, TOAST_CHALLENGE_COMPLETE).
 * Respects global mute/volume gates cleanly with zero external .mp3/.ogg dependencies.
 */
class MinecraftAbilitySoundSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public enabled = true;
  public volume = 0.55;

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
      const length = Math.floor(this.ctx.sampleRate * 1.2);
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

  public playCue(cue: AbilityAudioCue): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.enabled) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.02, Math.min(1, cue.volume)) * 0.25;
    const pitch = Math.max(0.4, Math.min(2.2, cue.pitch));

    switch (cue.sound) {
      case 'ENTITY_BREEZE_DEFLECT': {
        // Airy whoosh + high crystalline deflect sweep (vol 0.75, pitch 0.7)
        this.playNoiseSweep(ctx, 420 * pitch, 1450 * pitch, 0.34, vol * 0.9, now);
        this.playTone(ctx, 'sine', 280 * pitch, 560 * pitch, 0.22, vol * 0.7, now);
        break;
      }
      case 'BLOCK_ANVIL_LAND': {
        // Heavy metallic clang
        this.playTone(ctx, 'triangle', 180 * pitch, 82 * pitch, 0.42, vol * 1.15, now);
        this.playTone(ctx, 'square', 460 * pitch, 340 * pitch, 0.22, vol * 0.45, now);
        this.playNoiseSweep(ctx, 1800, 320, 0.14, vol * 0.5, now);
        break;
      }
      case 'ITEM_TRIDENT_THUNDER': {
        // Crackling electric thunder burst
        this.playNoiseSweep(ctx, 2600 * pitch, 95 * pitch, 0.65, vol * 1.1, now);
        this.playTone(ctx, 'sawtooth', 140 * pitch, 48 * pitch, 0.55, vol * 0.65, now);
        break;
      }
      case 'ENTITY_GENERIC_EXPLODE': {
        this.playNoiseSweep(ctx, 900, 60, 0.55, vol * 1.25, now);
        this.playTone(ctx, 'triangle', 95, 32, 0.48, vol * 0.9, now);
        break;
      }
      case 'MACE_SMASH': {
        this.playTone(ctx, 'triangle', 165 * pitch, 55, 0.3, vol * 1.1, now);
        this.playNoiseSweep(ctx, 1200, 220, 0.22, vol * 0.7, now);
        break;
      }
      case 'SPEAR_LUNGE': {
        this.playNoiseSweep(ctx, 680, 1950, 0.18, vol * 0.65, now);
        this.playTone(ctx, 'sine', 340, 620, 0.16, vol * 0.5, now);
        break;
      }
      case 'NOTE_BLOCK_HAT': {
        // Crisp wooden/hi-hat click pitched by 0.8 + 0.02 * frame
        this.playNoiseSweep(ctx, 3200 * pitch, 1400 * pitch, 0.045, vol * 0.75, now);
        this.playTone(ctx, 'triangle', 520 * pitch, 420 * pitch, 0.045, vol * 0.55, now);
        break;
      }
      case 'PLAYER_LEVELUP': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, idx) => {
          this.playTone(ctx, 'triangle', f, f, 0.18, vol * 0.65, now + idx * 0.07);
        });
        break;
      }
      case 'TOAST_CHALLENGE_COMPLETE': {
        const chord = [587.33, 739.99, 880, 1174.66];
        chord.forEach((f, idx) => {
          this.playTone(ctx, 'sine', f, f * 1.005, 0.38, vol * 0.55, now + idx * 0.06);
        });
        break;
      }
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
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        startTime + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseSweep(
    ctx: AudioContext,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.masterGain || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      startTime + duration,
    );
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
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
  }
}

export const minecraftAbilitySoundSynth = new MinecraftAbilitySoundSynth();
