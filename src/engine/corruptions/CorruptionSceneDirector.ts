import * as THREE from 'three';
import {
  CORRUPTION_ENTRIES,
  type CorruptionChoreographyKind,
  type CorruptionEntry,
  type WattLevel,
} from '../../data/corruptionRegistry';
import { vanillaTextureManager } from '../recipes/VanillaTextureManager';
import {
  CORRUPTION_PEDESTAL_TOP_Y,
  createCorruptionEnvironment,
} from './CorruptionEnvironmentFactory';
import {
  CorruptionTransitionEngine,
  type ActiveCorruptionSlot,
} from './CorruptionTransitionEngine';
import {
  createCorruptionSculpture,
  updateCorruptionSculptureFrame,
} from './OriginalCorruptionModelRenderer';
import {
  ReactiveEnvironmentController,
  type InteractiveHitRole,
} from './ReactiveEnvironmentController';
import {
  createWattReactor,
  type WattReactorHandle,
} from './WattReactorRenderer';
import {
  computeWattVisualTarget,
  createInitialWattRuntime,
  stepWattRuntime,
  type WattDampedRuntime,
} from './WattTransformationEngine';

export interface CorruptionCameraPreset {
  desktopCamPos: [number, number, number];
  desktopLookAt: [number, number, number];
  mobileCamPos: [number, number, number];
  mobileLookAt: [number, number, number];
  desktopReactorPos: [number, number, number];
  mobileReactorPos: [number, number, number];
}

/**
 * Calibrated per-corruption camera framing presets (§09):
 * Keeps the central 56% pedestal + corruption sculpture unobstructed and vertically balanced
 * between the Left 24% typography column and Right 20% reactor + Watt gauge column.
 */
export const CORRUPTION_CAMERA_PRESETS: Record<
  CorruptionChoreographyKind,
  CorruptionCameraPreset
> = {
  clown: {
    desktopCamPos: [-0.08, 0.24, 5.55],
    desktopLookAt: [-0.06, -0.05, -0.1],
    mobileCamPos: [0.0, 0.16, 6.45],
    mobileLookAt: [0.0, -0.04, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  darkness: {
    desktopCamPos: [-0.06, 0.28, 5.65],
    desktopLookAt: [-0.06, -0.04, -0.15],
    mobileCamPos: [0.0, 0.18, 6.5],
    mobileLookAt: [0.0, -0.04, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  ender: {
    desktopCamPos: [-0.08, 0.22, 5.55],
    desktopLookAt: [-0.06, -0.04, -0.1],
    mobileCamPos: [0.0, 0.15, 6.45],
    mobileLookAt: [0.0, -0.04, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  breeze: {
    desktopCamPos: [-0.06, 0.24, 5.5],
    desktopLookAt: [-0.06, -0.04, -0.1],
    mobileCamPos: [0.0, 0.15, 6.45],
    mobileLookAt: [0.0, -0.04, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  fire: {
    desktopCamPos: [-0.08, 0.26, 5.6],
    desktopLookAt: [-0.06, -0.06, -0.1],
    mobileCamPos: [0.0, 0.18, 6.45],
    mobileLookAt: [0.0, -0.05, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  velocity: {
    desktopCamPos: [-0.08, 0.22, 5.45],
    desktopLookAt: [-0.06, -0.04, -0.1],
    mobileCamPos: [0.0, 0.15, 6.4],
    mobileLookAt: [0.0, -0.04, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  health: {
    desktopCamPos: [-0.08, 0.24, 5.5],
    desktopLookAt: [-0.06, -0.04, -0.1],
    mobileCamPos: [0.0, 0.16, 6.4],
    mobileLookAt: [0.0, -0.04, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  invin: {
    desktopCamPos: [-0.06, 0.26, 5.6],
    desktopLookAt: [-0.06, -0.04, -0.15],
    mobileCamPos: [0.0, 0.16, 6.45],
    mobileLookAt: [0.0, -0.04, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
  ocean: {
    desktopCamPos: [-0.08, 0.26, 5.62],
    desktopLookAt: [-0.06, -0.05, -0.1],
    mobileCamPos: [0.0, 0.16, 6.48],
    mobileLookAt: [0.0, -0.05, 0],
    desktopReactorPos: [1.88, 0.56, 0.12],
    mobileReactorPos: [0.86, 0.92, 0.2],
  },
};

export interface DirectorFrameOptions {
  elapsed: number;
  dt: number;
  camera: THREE.PerspectiveCamera;
  inspectMode: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
  chamberExit: number;
}

export class CorruptionSceneDirector {
  public readonly root = new THREE.Group();
  public readonly transitionEngine = new CorruptionTransitionEngine();
  public readonly reactive = new ReactiveEnvironmentController();
  public readonly wattReactor: WattReactorHandle;
  public readonly wattRuntime: WattDampedRuntime;
  public readonly inspectTarget = new THREE.Vector3(0, 0.12, 0);

  private activeEntry: CorruptionEntry;
  private activeWatt: WattLevel;
  private preparingSeq = -1;
  private disposed = false;

  // Authoritative damped camera state (never fights OrbitControls when inspectMode === true)
  private readonly currentCamPos = new THREE.Vector3(-0.08, 0.24, 5.55);
  private readonly currentLookAt = new THREE.Vector3(-0.06, -0.05, -0.1);
  private readonly desiredCamPos = new THREE.Vector3(-0.08, 0.24, 5.55);
  private readonly desiredLookAt = new THREE.Vector3(-0.06, -0.05, -0.1);
  private readonly activeReactorWorld = new THREE.Vector3(1.92, 0.44, 0.12);
  private camInitialized = false;

  constructor(initialIndex: number, initialWatt: WattLevel) {
    const safeIdx = this.wrapIndex(initialIndex);
    this.activeEntry = CORRUPTION_ENTRIES[safeIdx];
    this.activeWatt = initialWatt;
    this.wattRuntime = createInitialWattRuntime(initialWatt);
    this.wattReactor = createWattReactor(
      this.activeEntry.id,
      initialWatt,
      this.activeEntry.decorativeVisual.accentHex,
      this.activeEntry.decorativeVisual.secondaryHex,
    );
    this.root.add(this.wattReactor.group);
    void this.setCorruption(safeIdx, true);
  }

  private wrapIndex(index: number): number {
    return (
      ((index % CORRUPTION_ENTRIES.length) + CORRUPTION_ENTRIES.length) %
      CORRUPTION_ENTRIES.length
    );
  }

  public setCorruption(index: number, immediate = false): void {
    const wrapped = this.wrapIndex(index);
    const entry = CORRUPTION_ENTRIES[wrapped];
    this.activeEntry = entry;

    const req = this.transitionEngine.requestSwitch(wrapped, immediate);
    if (req.disposedImmediate) {
      this.removeAndDisposeSlot(req.disposedImmediate);
    }

    if (req.shouldPrepareNow) {
      void this.prepareAndMount(wrapped, req.seq, immediate);
    }
  }

  private async prepareAndMount(
    index: number,
    seq: number,
    immediate: boolean,
  ): Promise<void> {
    if (this.disposed || seq !== this.transitionEngine.requestSeq) return;
    if (this.preparingSeq === seq) return;
    this.preparingSeq = seq;

    const entry = CORRUPTION_ENTRIES[this.wrapIndex(index)];

    try {
      const sculpture = await createCorruptionSculpture(entry, 1.88);
      if (this.disposed || seq !== this.transitionEngine.requestSeq) {
        sculpture.dispose();
        return;
      }

      const env = createCorruptionEnvironment(entry.id);
      if (this.disposed || seq !== this.transitionEngine.requestSeq) {
        sculpture.dispose();
        env.dispose();
        return;
      }

      // Ground sculpture cleanly above the pedestal top with safe clearance gap
      const modelCenterY =
        CORRUPTION_PEDESTAL_TOP_Y + sculpture.worldHalfHeight + 0.18;
      sculpture.group.position.set(0, modelCenterY, 0);
      env.group.position.set(0, 0, 0);

      // Update reactor textures & polarity cleanly at the atomic swap moment
      this.wattReactor.setCorruptionKind(
        entry.id,
        entry.decorativeVisual.accentHex,
        entry.decorativeVisual.secondaryHex,
      );

      this.root.add(env.group);
      this.root.add(sculpture.group);

      const slot: ActiveCorruptionSlot = {
        index: this.wrapIndex(index),
        kind: entry.id,
        sculpture,
        environment: env,
        progress: immediate ? 1.0 : 0.0,
      };

      const discarded = this.transitionEngine.mountPrepared(seq, slot, immediate);
      if (discarded) {
        this.removeAndDisposeSlot(discarded);
      }
    } catch {
      // Recover safely to idle state if texture fetch ever cancels mid-switch
      if (seq === this.transitionEngine.requestSeq) {
        this.transitionEngine.state = 'IDLE';
      }
    }
  }

  private removeAndDisposeSlot(slot: ActiveCorruptionSlot): void {
    this.root.remove(slot.sculpture.group);
    this.root.remove(slot.environment.group);
    slot.sculpture.dispose();
    slot.environment.dispose();
  }

  public setWattLevel(
    nextWatt: WattLevel,
    eventKind?: 'kill' | 'death' | 'reset' | 'select',
  ): void {
    const prev = this.activeWatt;
    this.activeWatt = nextWatt;
    this.wattReactor.setWattLevel(nextWatt);

    if (eventKind === 'kill' || nextWatt > prev) {
      this.wattRuntime.killBurst = 1.0;
      if (prev < 2 && nextWatt >= 2) {
        this.wattRuntime.unlockShock = 1.0;
      }
    } else if (eventKind === 'death' || nextWatt < prev) {
      this.wattRuntime.deathDrop = 1.0;
    }
  }

  public handleSceneClick(camera: THREE.Camera): InteractiveHitRole {
    const roots: THREE.Object3D[] = [this.wattReactor.group];
    if (this.transitionEngine.mounted) {
      roots.push(
        this.transitionEngine.mounted.sculpture.group,
        this.transitionEngine.mounted.environment.group,
      );
    }
    const hit = this.reactive.performRaycast(camera, roots, true);
    if (hit.role === 'env-prop' && hit.object && this.transitionEngine.mounted) {
      this.transitionEngine.mounted.environment.triggerPropReaction(hit.object);
    }
    return hit.role;
  }

  public update(opts: DirectorFrameOptions): void {
    const {
      elapsed,
      dt,
      camera,
      inspectMode,
      isMobile,
      reducedMotion,
      chamberExit,
    } = opts;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));

    // Step animated Minecraft 1.21.11 textures (lava, magma, prismarine) at 20 TPS
    vanillaTextureManager.stepAnimations(elapsed);

    // Step pointer damping + smooth Watt energy transformation
    this.reactive.stepPointer(clampedDt);
    const wattTarget = computeWattVisualTarget(
      this.activeWatt,
      this.activeEntry.decorativeVisual.accentHex,
    );
    stepWattRuntime(this.wattRuntime, wattTarget, clampedDt, reducedMotion);

    // Step explicit deterministic transition state machine
    const stepRes = this.transitionEngine.step(clampedDt, reducedMotion);
    if (stepRes.finishedExit) {
      this.removeAndDisposeSlot(stepRes.finishedExit);
    }
    if (stepRes.triggerPrepareForDesired) {
      void this.prepareAndMount(
        stepRes.triggerPrepareForDesired.index,
        stepRes.triggerPrepareForDesired.seq,
        reducedMotion,
      );
    }

    const preset = CORRUPTION_CAMERA_PRESETS[this.activeEntry.id];
    const [rx, ry, rz] = isMobile ? preset.mobileReactorPos : preset.desktopReactorPos;
    this.activeReactorWorld.set(rx, ry, rz);

    // Throttled raycast hover feedback across reactor, corruption model & environment props
    const rayRoots: THREE.Object3D[] = [this.wattReactor.group];
    if (this.transitionEngine.mounted) {
      rayRoots.push(
        this.transitionEngine.mounted.sculpture.group,
        this.transitionEngine.mounted.environment.group,
      );
    }
    const hover = inspectMode
      ? { role: null, object: null }
      : this.reactive.performRaycast(camera, rayRoots, false);

    // Update the strictly SINGLE mounted corruption + environment slot
    const slot = this.transitionEngine.mounted;
    if (slot) {
      const modelCenterY =
        CORRUPTION_PEDESTAL_TOP_Y + slot.sculpture.worldHalfHeight + 0.18;
      slot.sculpture.group.position.set(0, modelCenterY, 0);

      updateCorruptionSculptureFrame(slot.sculpture, {
        elapsed,
        dt: clampedDt,
        pointerNdc: this.reactive.pointerNdc,
        watt: this.wattRuntime,
        inspectMode,
        reducedMotion,
        transitionWeight: slot.progress,
        chamberExit,
      });

      slot.environment.update({
        elapsed,
        dt: clampedDt,
        pointerNdc: this.reactive.pointerNdc,
        pointerVelocity: this.reactive.pointerVelocity,
        watt: this.wattRuntime,
        hoveredObject: hover.object,
        transitionAlpha: slot.progress,
        transitionKind:
          this.transitionEngine.state === 'EXITING'
            ? 'exit'
            : this.transitionEngine.state === 'ENTERING'
              ? 'enter'
              : 'idle',
        chamberExit,
        reducedMotion,
      });
    }

    // Update compact floating 3D Watt reactor in right composition column
    this.wattReactor.update({
      elapsed,
      dt: clampedDt,
      pointerNdc: this.reactive.pointerNdc,
      watt: this.wattRuntime,
      hovered: hover.role === 'watt-reactor',
      reducedMotion,
      chamberExit,
      worldOrigin: this.activeReactorWorld,
    });

    // Single camera owner: director ONLY moves camera when NOT under OrbitControls inspectMode
    if (!inspectMode) {
      const [cx, cy, cz] = isMobile ? preset.mobileCamPos : preset.desktopCamPos;
      const [lx, ly, lz] = isMobile ? preset.mobileLookAt : preset.desktopLookAt;

      const parallaxX = reducedMotion ? 0 : this.reactive.pointerNdc.x * 0.14;
      const parallaxY = reducedMotion ? 0 : this.reactive.pointerNdc.y * 0.09;

      this.desiredCamPos.set(cx + parallaxX, cy + parallaxY, cz + chamberExit * 1.15);
      this.desiredLookAt.set(lx, ly, lz);

      if (!this.camInitialized || reducedMotion) {
        this.currentCamPos.copy(this.desiredCamPos);
        this.currentLookAt.copy(this.desiredLookAt);
        this.camInitialized = true;
      } else {
        const camAlpha = 1 - Math.exp(-clampedDt * 5.0);
        this.currentCamPos.lerp(this.desiredCamPos, camAlpha);
        this.currentLookAt.lerp(this.desiredLookAt, camAlpha);
      }

      camera.position.copy(this.currentCamPos);
      camera.lookAt(this.currentLookAt);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.transitionEngine.disposeAll(this.root);
    this.root.remove(this.wattReactor.group);
    this.wattReactor.dispose();
  }
}
