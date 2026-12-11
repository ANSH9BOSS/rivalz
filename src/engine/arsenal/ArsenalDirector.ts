export type ExperienceState =
  | 'ARRIVAL'
  | 'ARCHIVE'
  | 'INSPECTION'
  | 'TRANSFORMATION';

export type DirectorPhase =
  | 'ARRIVAL_RECONSTRUCT'
  | 'ARRIVAL_TYPOGRAPHY'
  | 'ARRIVAL_SHATTER'
  | 'ARCHIVE_IDLE'
  | 'ARCHIVE_DRAGGING'
  | 'WEAPON_TRANSITION'
  | 'INSPECTION_ENTER'
  | 'INSPECTION_IDLE'
  | 'EXPLODED_VIEW'
  | 'INSPECTION_EXIT';

export interface WeaponTransitionState {
  active: boolean;
  fromId: string;
  toId: string;
  progress: number; // 0 -> 1
  durationSec: number;
}

export interface DirectorFrameSnapshot {
  experienceState: ExperienceState;
  phase: DirectorPhase;
  arrivalProgress: number; // 0 -> 1 across full 3.3s arrival choreography
  logoReconstructProgress: number; // 0 -> 1
  typographyRevealProgress: number; // 0 -> 1
  logoShatterProgress: number; // 0 -> 1
  inspectionBlend: number; // 0 (archive) -> 1 (inspection)
  explosionAmount: number; // 0 (assembled) -> 1 (exploded)
  transition: WeaponTransitionState;
}

const ARRIVAL_DURATION_SEC = 1.45;
const WEAPON_TRANSITION_DURATION_SEC = 0.56;

export class ArsenalDirector {
  public experienceState: ExperienceState = 'ARRIVAL';
  public phase: DirectorPhase = 'ARRIVAL_RECONSTRUCT';

  public arrivalElapsed = 0;
  public arrivalTargetMin = 0;
  public arrivalCompleted = false;

  public inspectionTarget = 0; // 0 = archive, 1 = inspection
  public inspectionBlend = 0;

  public explosionTarget = 0; // 0..1
  public explosionAmount = 0;

  public dragging = false;

  public transition: WeaponTransitionState = {
    active: false,
    fromId: '',
    toId: '',
    progress: 1,
    durationSec: WEAPON_TRANSITION_DURATION_SEC,
  };

  public reducedMotion = false;

  public constructor(startImmediateArchive = false, reducedMotion = false) {
    this.reducedMotion = reducedMotion;
    if (startImmediateArchive || reducedMotion) {
      this.skipArrival();
    }
  }

  public skipArrival(): void {
    this.arrivalElapsed = ARRIVAL_DURATION_SEC;
    this.arrivalTargetMin = 1;
    this.arrivalCompleted = true;
    if (this.experienceState === 'ARRIVAL') {
      this.experienceState = 'ARCHIVE';
      this.phase = 'ARCHIVE_IDLE';
    }
  }

  public restartArrival(): void {
    this.arrivalElapsed = 0;
    this.arrivalTargetMin = 0;
    this.arrivalCompleted = false;
    this.inspectionTarget = 0;
    this.inspectionBlend = 0;
    this.explosionTarget = 0;
    this.explosionAmount = 0;
    this.transition.active = false;
    this.experienceState = 'ARRIVAL';
    this.phase = 'ARRIVAL_RECONSTRUCT';
  }

  public advanceArrivalByRatio(deltaRatio: number): void {
    if (this.arrivalCompleted) return;
    this.arrivalElapsed = Math.min(
      ARRIVAL_DURATION_SEC,
      Math.max(0, this.arrivalElapsed + deltaRatio * ARRIVAL_DURATION_SEC),
    );
    if (this.arrivalElapsed >= ARRIVAL_DURATION_SEC * 0.96) {
      this.skipArrival();
    }
  }

  public triggerWeaponTransition(fromId: string, toId: string): void {
    if (!fromId || fromId === toId) return;
    if (this.reducedMotion) {
      this.transition = {
        active: false,
        fromId,
        toId,
        progress: 1,
        durationSec: WEAPON_TRANSITION_DURATION_SEC,
      };
      return;
    }

    // Smooth non-blocking retarget: reset cleanly from start with latest from -> to pair
    this.transition = {
      active: true,
      fromId,
      toId,
      progress: 0,
      durationSec: WEAPON_TRANSITION_DURATION_SEC,
    };
  }

  public enterInspection(): void {
    this.skipArrival();
    this.inspectionTarget = 1;
    this.experienceState = 'INSPECTION';
    this.phase = 'INSPECTION_ENTER';
  }

  public exitInspection(): void {
    this.inspectionTarget = 0;
    this.explosionTarget = 0;
    this.experienceState = 'ARCHIVE';
    this.phase = 'INSPECTION_EXIT';
  }

  public setExplosionTarget(value: number): void {
    this.explosionTarget = Math.min(1, Math.max(0, value));
  }

  public setDragging(dragging: boolean): void {
    this.dragging = dragging;
  }

  public step(deltaSec: number): DirectorFrameSnapshot {
    const dt = Math.min(Math.max(deltaSec, 0), 0.05);

    // 1. Arrival timeline
    if (!this.arrivalCompleted) {
      this.arrivalElapsed = Math.min(
        ARRIVAL_DURATION_SEC,
        this.arrivalElapsed + dt,
      );
      if (this.arrivalElapsed >= ARRIVAL_DURATION_SEC) {
        this.arrivalCompleted = true;
        this.experienceState = 'ARCHIVE';
        this.phase = 'ARCHIVE_IDLE';
      }
    }

    const arrivalProgress = this.arrivalCompleted
      ? 1
      : this.arrivalElapsed / ARRIVAL_DURATION_SEC;

    // 2. Reality Fracture transition timeline
    if (this.transition.active) {
      this.transition.progress = Math.min(
        1,
        this.transition.progress + dt / Math.max(0.25, this.transition.durationSec),
      );
      if (this.transition.progress >= 1) {
        this.transition.active = false;
        this.transition.progress = 1;
      }
    }

    // 3. Inspection camera & stage blend
    if (this.reducedMotion) {
      this.inspectionBlend = this.inspectionTarget;
      this.explosionAmount = this.explosionTarget;
    } else {
      this.inspectionBlend +=
        (this.inspectionTarget - this.inspectionBlend) * (1 - Math.exp(-7.2 * dt));
      if (Math.abs(this.inspectionTarget - this.inspectionBlend) < 0.002) {
        this.inspectionBlend = this.inspectionTarget;
      }

      this.explosionAmount +=
        (this.explosionTarget - this.explosionAmount) * (1 - Math.exp(-9.5 * dt));
      if (Math.abs(this.explosionTarget - this.explosionAmount) < 0.001) {
        this.explosionAmount = this.explosionTarget;
      }
    }

    // 4. Compute authoritative ExperienceState + DirectorPhase
    if (!this.arrivalCompleted) {
      this.experienceState = 'ARRIVAL';
      if (arrivalProgress < 0.36) {
        this.phase = 'ARRIVAL_RECONSTRUCT';
      } else if (arrivalProgress < 0.68) {
        this.phase = 'ARRIVAL_TYPOGRAPHY';
      } else {
        this.phase = 'ARRIVAL_SHATTER';
      }
    } else if (this.inspectionTarget > 0.5 || this.inspectionBlend > 0.06) {
      this.experienceState = this.transition.active
        ? 'TRANSFORMATION'
        : 'INSPECTION';
      if (this.transition.active) {
        this.phase = 'WEAPON_TRANSITION';
      } else if (this.explosionAmount > 0.03 || this.explosionTarget > 0.03) {
        this.phase = 'EXPLODED_VIEW';
      } else if (this.inspectionTarget > 0.5 && this.inspectionBlend < 0.97) {
        this.phase = 'INSPECTION_ENTER';
      } else if (this.inspectionTarget < 0.5 && this.inspectionBlend > 0.03) {
        this.phase = 'INSPECTION_EXIT';
      } else {
        this.phase = 'INSPECTION_IDLE';
      }
    } else if (this.transition.active) {
      this.experienceState = 'TRANSFORMATION';
      this.phase = 'WEAPON_TRANSITION';
    } else {
      this.experienceState = 'ARCHIVE';
      this.phase = this.dragging ? 'ARCHIVE_DRAGGING' : 'ARCHIVE_IDLE';
    }

    // Normalized Arrival sub-phases:
    // 0.00..0.38 -> logo fragments converge into official Weapons SMP emblem
    // 0.32..0.68 -> spotlight sweep & ARSENAL X curved 3D typography reveal
    // 0.66..1.00 -> logo shatters into controlled fragments & camera passes through typography
    const logoReconstructProgress = Math.min(1, Math.max(0, arrivalProgress / 0.38));
    const typographyRevealProgress = Math.min(
      1,
      Math.max(0, (arrivalProgress - 0.28) / 0.34),
    );
    const logoShatterProgress = Math.min(
      1,
      Math.max(0, (arrivalProgress - 0.66) / 0.34),
    );

    return {
      experienceState: this.experienceState,
      phase: this.phase,
      arrivalProgress,
      logoReconstructProgress,
      typographyRevealProgress,
      logoShatterProgress,
      inspectionBlend: this.inspectionBlend,
      explosionAmount: this.explosionAmount,
      transition: { ...this.transition },
    };
  }
}
