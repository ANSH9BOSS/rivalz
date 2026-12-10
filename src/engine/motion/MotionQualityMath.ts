import * as THREE from 'three';

export interface SpringStepResult {
  value: number;
  velocity: number;
}

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * Quintic smootherstep (Ken Perlin): C2-continuous acceleration & deceleration (zero jerk at endpoints).
 */
export function quinticSmootherstep(
  edge0: number,
  edge1: number,
  x: number,
): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / span);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Standard cubic Hermite smoothstep.
 */
export function cubicSmoothstep(
  edge0: number,
  edge1: number,
  x: number,
): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / span);
  return t * t * (3 - 2 * t);
}

/**
 * Frame-rate independent exponential scalar damping.
 */
export function dampScalar(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  const safeDt = clamp(dt, 0, 0.2);
  if (lambda <= 0 || safeDt <= 0) return current;
  const alpha = 1 - Math.exp(-lambda * safeDt);
  const next = current + (target - current) * alpha;
  return Math.abs(target - next) < 1e-5 ? target : next;
}

/**
 * Frame-rate independent Vector3 damping in place.
 */
export function dampVector3(
  current: THREE.Vector3,
  target: THREE.Vector3,
  lambda: number,
  dt: number,
): THREE.Vector3 {
  const safeDt = clamp(dt, 0, 0.2);
  if (lambda <= 0 || safeDt <= 0) return current;
  const alpha = 1 - Math.exp(-lambda * safeDt);
  return current.lerp(target, alpha);
}

/**
 * Frame-rate independent Quaternion spherical linear interpolation.
 */
export function slerpQuaternion(
  current: THREE.Quaternion,
  target: THREE.Quaternion,
  lambda: number,
  dt: number,
): THREE.Quaternion {
  const safeDt = clamp(dt, 0, 0.2);
  if (lambda <= 0 || safeDt <= 0) return current;
  const alpha = 1 - Math.exp(-lambda * safeDt);
  return current.slerp(target, alpha);
}

/**
 * Exact analytical critically damped harmonic spring (zeta = 1.0).
 * Guarantees zero overshoot on target jumps and continuous velocity during mid-flight interruption.
 */
export function criticallyDampedSpring(
  current: number,
  velocity: number,
  target: number,
  omega: number,
  dt: number,
): SpringStepResult {
  const safeDt = clamp(dt, 0, 0.1);
  if (safeDt <= 0) return { value: current, velocity };
  const safeOmega = Math.max(0.5, omega);
  const delta = current - target;
  const exp = Math.exp(-safeOmega * safeDt);
  const temp = velocity + safeOmega * delta;
  const nextValue = target + (delta + temp * safeDt) * exp;
  const nextVelocity = (velocity - temp * safeOmega * safeDt) * exp;

  if (
    Math.abs(nextValue - target) < 1e-4 &&
    Math.abs(nextVelocity) < 1e-3
  ) {
    return { value: target, velocity: 0 };
  }
  return { value: nextValue, velocity: nextVelocity };
}

/**
 * Stateful critically damped 1D spring for pointer tilt, magnetic controls, and velocity-preserving transitions.
 */
export class MotionSpring1D {
  public value: number;
  public velocity = 0;
  public target: number;
  public omega: number;

  constructor(initial = 0, omega = 14) {
    this.value = initial;
    this.target = initial;
    this.omega = omega;
  }

  public setTarget(nextTarget: number): void {
    this.target = nextTarget;
  }

  public snap(nextValue: number): void {
    this.value = nextValue;
    this.target = nextValue;
    this.velocity = 0;
  }

  public step(dt: number): number {
    const res = criticallyDampedSpring(
      this.value,
      this.velocity,
      this.target,
      this.omega,
      dt,
    );
    this.value = res.value;
    this.velocity = res.velocity;
    return this.value;
  }

  public isSettled(): boolean {
    return (
      Math.abs(this.value - this.target) < 1e-4 &&
      Math.abs(this.velocity) < 1e-3
    );
  }
}

/**
 * Shared Motion Director preset curves for consistent architectural timing.
 */
export const MOTION_DIRECTOR_CURVES = {
  editorialEase: [0.16, 1, 0.3, 1] as const,
  precisionEase: [0.22, 1, 0.36, 1] as const,
  shutterEase: 'power3.inOut',
  cameraLambda: 6.2,
  lookLambda: 7.4,
  pointerOmega: 15.0,
} as const;
