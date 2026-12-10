import type { CorruptionChoreographyKind } from '../../data/corruptionRegistry';
import type { CorruptionEnvironmentInstance } from './CorruptionEnvironmentFactory';
import type { CorruptionSculptureHandle } from './OriginalCorruptionModelRenderer';

export type TransitionMachineState = 'IDLE' | 'EXITING' | 'PREPARING' | 'ENTERING';

export interface ActiveCorruptionSlot {
  index: number;
  kind: CorruptionChoreographyKind;
  sculpture: CorruptionSculptureHandle;
  environment: CorruptionEnvironmentInstance;
  progress: number; // 0 .. 1
}

/**
 * Deterministic finite-state transition engine (§08):
 * IDLE -> EXITING -> PREPARING -> ENTERING -> IDLE
 * Guarantees AT MOST ONE centered Corruption + Environment occupies the scene at any instant.
 */
export class CorruptionTransitionEngine {
  public state: TransitionMachineState = 'IDLE';
  public mounted: ActiveCorruptionSlot | null = null;
  public desiredIndex = 0;
  public requestSeq = 0;

  private readonly exitSpeed = 4.6; // ~0.22s clean exit
  private readonly enterSpeed = 3.8; // ~0.26s clean enter

  public requestSwitch(
    nextIndex: number,
    immediate: boolean,
  ): {
    seq: number;
    shouldPrepareNow: boolean;
    disposedImmediate: ActiveCorruptionSlot | null;
  } {
    this.desiredIndex = nextIndex;
    const seq = ++this.requestSeq;

    if (immediate || !this.mounted) {
      const disposedImmediate = this.mounted;
      this.mounted = null;
      this.state = 'PREPARING';
      return { seq, shouldPrepareNow: true, disposedImmediate };
    }

    if (this.mounted.index === nextIndex) {
      // Switching back to the currently mounted corruption cancels any exit and re-enters cleanly
      this.state = this.mounted.progress >= 0.999 ? 'IDLE' : 'ENTERING';
      return { seq, shouldPrepareNow: false, disposedImmediate: null };
    }

    // Begin exiting current single mounted slot before preparing/mounting next
    this.state = 'EXITING';
    return { seq, shouldPrepareNow: false, disposedImmediate: null };
  }

  public mountPrepared(
    seq: number,
    slot: ActiveCorruptionSlot,
    immediate: boolean,
  ): ActiveCorruptionSlot | null {
    if (seq !== this.requestSeq) {
      return slot; // Caller disposes stale prepared slot
    }

    const previous = this.mounted;
    this.mounted = {
      ...slot,
      progress: immediate ? 1.0 : 0.0,
    };
    this.state = immediate ? 'IDLE' : 'ENTERING';
    return previous;
  }

  public step(
    dt: number,
    reducedMotion: boolean,
  ): {
    finishedExit: ActiveCorruptionSlot | null;
    triggerPrepareForDesired: { index: number; seq: number } | null;
  } {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    if (this.state === 'EXITING' && this.mounted) {
      if (reducedMotion) {
        this.mounted.progress = 0;
      } else {
        this.mounted.progress = Math.max(0, this.mounted.progress - safeDt * this.exitSpeed);
      }

      if (this.mounted.progress <= 0.001) {
        const finishedExit = this.mounted;
        this.mounted = null;
        this.state = 'PREPARING';
        return {
          finishedExit,
          triggerPrepareForDesired: {
            index: this.desiredIndex,
            seq: this.requestSeq,
          },
        };
      }
      return { finishedExit: null, triggerPrepareForDesired: null };
    }

    if (this.state === 'ENTERING' && this.mounted) {
      if (reducedMotion) {
        this.mounted.progress = 1.0;
        this.state = 'IDLE';
      } else {
        this.mounted.progress = Math.min(
          1.0,
          this.mounted.progress + safeDt * this.enterSpeed,
        );
        if (this.mounted.progress >= 0.999) {
          this.mounted.progress = 1.0;
          this.state = 'IDLE';
        }
      }
    }

    return { finishedExit: null, triggerPrepareForDesired: null };
  }

  public disposeAll(sceneRoot?: {
    remove: (obj: import('three').Object3D) => void;
  }): void {
    this.requestSeq += 1;
    if (this.mounted) {
      sceneRoot?.remove(this.mounted.sculpture.group);
      sceneRoot?.remove(this.mounted.environment.group);
      this.mounted.sculpture.dispose();
      this.mounted.environment.dispose();
      this.mounted = null;
    }
    this.state = 'IDLE';
  }
}
