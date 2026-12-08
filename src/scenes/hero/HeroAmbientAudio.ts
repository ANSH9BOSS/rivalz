/**
 * HeroAmbientAudio — Dedicated procedural filtered brown-noise resonance & quiet
 * chapter transition cues for the scroll-driven Rivalz Hero Engine V4.
 * Strictly OFF by default until explicit user toggle; suspends cleanly on route exit.
 */
class HeroAmbientAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private harmonicOsc: OscillatorNode | null = null;
  private active = false;

  public isEnabled(): boolean {
    return this.active;
  }

  public enable(): void {
    if (this.active) return;
    if (typeof window === 'undefined') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    if (!this.masterGain) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.masterGain.connect(ctx.destination);

      this.filterNode = ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.setValueAtTime(160, ctx.currentTime);
      this.filterNode.Q.setValueAtTime(0.7, ctx.currentTime);
      this.filterNode.connect(this.masterGain);

      // Generate seamless 3-second procedural brown noise buffer
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.45, ctx.currentTime);
      noise.connect(noiseGain);
      noiseGain.connect(this.filterNode);
      noise.start();
      this.noiseSource = noise;

      // Quiet warm sub-octave harmonic bed
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(55, ctx.currentTime);
      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.14, ctx.currentTime);
      osc.connect(oscGain);
      oscGain.connect(this.filterNode);
      osc.start();
      this.harmonicOsc = osc;
    }

    this.active = true;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.09, now, 0.35);
  }

  public disable(): void {
    this.active = false;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.22);
    }
  }

  public setEnabled(next: boolean): void {
    if (next) this.enable();
    else this.disable();
  }

  /** Modulate filter warmth smoothly with scroll progress (0..1) */
  public updateScroll(progress: number): void {
    if (!this.active || !this.ctx || !this.filterNode) return;
    const targetCutoff = 135 + Math.min(1, Math.max(0, progress)) * 110;
    this.filterNode.frequency.setTargetAtTime(
      targetCutoff,
      this.ctx.currentTime,
      0.18,
    );
  }

  /** Subtle quiet transition pulse when crossing chapter checkpoints */
  public triggerChapterCue(chapterIndex: number): void {
    if (!this.active || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;
    const baseFreqs = [110, 130.81, 146.83, 164.81, 196];
    const freq = baseFreqs[chapterIndex % baseFreqs.length];

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  public dispose(): void {
    this.active = false;
    try {
      this.noiseSource?.stop();
      this.harmonicOsc?.stop();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // ignore audio context cleanup errors
    }
    this.noiseSource = null;
    this.harmonicOsc = null;
    this.filterNode = null;
    this.masterGain = null;
    this.ctx = null;
  }
}

export const heroAmbientAudio = new HeroAmbientAudioController();
