import { clamp, criticallyDampedSpring, dampScalar } from '../motion/MotionQualityMath';
import type { PointerTelemetry } from '../motion/GlobalMotionDirector';
import type { PointerVelocitySnapshot } from './InteractionTypes';

/**
 * PointerVelocityTracker — Phase 15 Frame-Rate-Independent Pointer Physics.
 *
 * Bridges directly with GlobalMotionDirector telemetry without registering
 * redundant window listeners or infinite standalone rAF loops.
 * Core coordinates remain instant while follower ring uses critically-damped tracking.
 */
export class PointerVelocityTracker {
  private snap: PointerVelocitySnapshot = {
    clientX: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 0,
    clientY: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 0,
    smoothX: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 0,
    smoothY: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 0,
    ndcX: 0,
    ndcY: 0,
    vxPx: 0,
    vyPx: 0,
    speedPx: 0,
    normalizedSpeed: 0,
    angleRad: 0,
    stretchRatio: 1,
    insideViewport: false,
  };

  private velFollowX = 0;
  private velFollowY = 0;
  private prevRawX = 0;
  private prevRawY = 0;
  private hasRawSample = false;

  public resetPosition(x: number, y: number): void {
    this.snap.clientX = x;
    this.snap.clientY = y;
    this.snap.smoothX = x;
    this.snap.smoothY = y;
    this.velFollowX = 0;
    this.velFollowY = 0;
    this.prevRawX = x;
    this.prevRawY = y;
    this.hasRawSample = true;
  }

  /**
   * Advances follower position and velocity vectors using frame-rate-independent
   * critically damped spring physics.
   */
  public stepFromTelemetry(
    telemetry: Readonly<PointerTelemetry>,
    dt: number,
  ): Readonly<PointerVelocitySnapshot> {
    const safeDt = clamp(dt, 0.001, 0.06);
    const targetX = telemetry.clientX;
    const targetY = telemetry.clientY;

    if (!this.hasRawSample && telemetry.insideViewport) {
      this.resetPosition(targetX, targetY);
    }

    if (telemetry.insideViewport && this.hasRawSample) {
      const dx = targetX - this.prevRawX;
      const dy = targetY - this.prevRawY;
      this.prevRawX = targetX;
      this.prevRawY = targetY;

      const instVx = clamp(dx / safeDt, -4200, 4200);
      const instVy = clamp(dy / safeDt, -4200, 4200);
      this.snap.vxPx = dampScalar(this.snap.vxPx, instVx, 18, safeDt);
      this.snap.vyPx = dampScalar(this.snap.vyPx, instVy, 18, safeDt);
    } else {
      this.snap.vxPx = dampScalar(this.snap.vxPx, 0, 14, safeDt);
      this.snap.vyPx = dampScalar(this.snap.vyPx, 0, 14, safeDt);
    }

    this.snap.clientX = targetX;
    this.snap.clientY = targetY;
    this.snap.ndcX = telemetry.x;
    this.snap.ndcY = telemetry.y;
    this.snap.insideViewport = telemetry.insideViewport;

    // Fast, crisp critically damped outer follower (omega = 34 rad/s -> zero rubbery lag)
    const sx = criticallyDampedSpring(
      this.snap.smoothX,
      this.velFollowX,
      targetX,
      34,
      safeDt,
    );
    const sy = criticallyDampedSpring(
      this.snap.smoothY,
      this.velFollowY,
      targetY,
      34,
      safeDt,
    );
    this.snap.smoothX = sx.value;
    this.velFollowX = sx.velocity;
    this.snap.smoothY = sy.value;
    this.velFollowY = sy.velocity;

    const speedPx = Math.hypot(this.snap.vxPx, this.snap.vyPx);
    this.snap.speedPx = speedPx;
    this.snap.normalizedSpeed = clamp(speedPx / 1800, 0, 1);

    if (speedPx > 28) {
      this.snap.angleRad = Math.atan2(this.snap.vyPx, this.snap.vxPx);
    }

    const targetStretch = 1 + this.snap.normalizedSpeed * 0.28;
    this.snap.stretchRatio = dampScalar(
      this.snap.stretchRatio,
      targetStretch,
      16,
      safeDt,
    );

    return this.snap;
  }

  public getSnapshot(): Readonly<PointerVelocitySnapshot> {
    return this.snap;
  }

  public isSettled(): boolean {
    return (
      Math.abs(this.snap.smoothX - this.snap.clientX) < 0.08 &&
      Math.abs(this.snap.smoothY - this.snap.clientY) < 0.08 &&
      this.snap.speedPx < 6
    );
  }
}
