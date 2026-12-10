import * as THREE from 'three';
import {
  clamp,
  dampScalar,
  dampVector3,
  slerpQuaternion,
} from './MotionQualityMath';

export interface CameraTargetPose {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  /** Optional subtle camera bank angle in radians derived from motion velocity. */
  bankRadians?: number;
  /** Pointer parallax contribution (already scaled down cleanly). */
  parallaxX?: number;
  parallaxY?: number;
  /** Exponential damping rates (defaults: position 6.0, quaternion orientation 7.2). */
  positionLambda?: number;
  orientationLambda?: number;
  /** Optional target vertical FoV for smooth zoom states. */
  fov?: number;
  fovLambda?: number;
}

export interface CameraStateSnapshot {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

/**
 * CinematicCameraDirector — Quaternion-based Three.js camera choreography rig.
 *
 * Uses smooth exponential vector damping + quaternion slerp with velocity-reactive
 * banking, pointer parallax, and exit navigation impulses without gimbal locks.
 */
export class CinematicCameraDirector {
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly currentLook = new THREE.Vector3();
  private readonly targetMatrix = new THREE.Matrix4();
  private readonly targetQuat = new THREE.Quaternion();
  private readonly bankQuat = new THREE.Quaternion();
  private readonly rollAxis = new THREE.Vector3(0, 0, 1);
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly exitOffset = new THREE.Vector3();
  private readonly exitTarget = new THREE.Vector3();

  private currentBank = 0;
  private initialized = false;

  /**
   * Triggers a subtle directional camera impulse when navigating away from a 3D route.
   */
  public triggerExitImpulse(
    dirX: number,
    dirY: number,
    dirZ: number,
    magnitude = 0.42,
  ): void {
    this.exitTarget.set(
      clamp(dirX, -1, 1) * magnitude,
      clamp(dirY, -1, 1) * magnitude * 0.65,
      clamp(dirZ, -1, 1) * magnitude * 1.1,
    );
  }

  public clearExitImpulse(): void {
    this.exitTarget.set(0, 0, 0);
  }

  /**
   * Steps camera position, quaternion orientation, subtle roll bank, and optional FoV cleanly.
   */
  public stepCameraRig(
    camera: THREE.Camera,
    dt: number,
    pose: CameraTargetPose,
    reducedMotion = false,
  ): void {
    const safeDt = clamp(dt, 0.001, 0.12);
    const posLambda = reducedMotion ? 80 : (pose.positionLambda ?? 6.2);
    const oriLambda = reducedMotion ? 80 : (pose.orientationLambda ?? 7.4);

    // Decay exit navigation impulse smoothly when active
    if (reducedMotion) {
      this.exitOffset.copy(this.exitTarget);
    } else {
      dampVector3(this.exitOffset, this.exitTarget, 8.5, safeDt);
    }

    const px = reducedMotion ? 0 : (pose.parallaxX ?? 0);
    const py = reducedMotion ? 0 : (pose.parallaxY ?? 0);

    this.desiredPos.set(
      pose.position.x + px + this.exitOffset.x,
      pose.position.y + py + this.exitOffset.y,
      pose.position.z + this.exitOffset.z,
    );
    this.desiredLook.copy(pose.lookAt);

    if (!this.initialized) {
      this.initialized = true;
      this.currentLook.copy(this.desiredLook);
      camera.position.copy(this.desiredPos);
    } else {
      dampVector3(camera.position, this.desiredPos, posLambda, safeDt);
      dampVector3(this.currentLook, this.desiredLook, oriLambda, safeDt);
    }

    // Build target rotation quaternion from lookAt matrix (zero gimbal flip)
    this.targetMatrix.lookAt(camera.position, this.currentLook, this.upVec);
    this.targetQuat.setFromRotationMatrix(this.targetMatrix);

    // Restrained velocity-driven bank roll (clamped to +-0.045 rad)
    const desiredBank = reducedMotion
      ? 0
      : clamp(pose.bankRadians ?? 0, -0.045, 0.045);
    this.currentBank = dampScalar(this.currentBank, desiredBank, 7.0, safeDt);

    if (Math.abs(this.currentBank) > 1e-4) {
      this.bankQuat.setFromAxisAngle(this.rollAxis, this.currentBank);
      this.targetQuat.multiply(this.bankQuat);
    }

    if (reducedMotion) {
      camera.quaternion.copy(this.targetQuat);
    } else {
      slerpQuaternion(camera.quaternion, this.targetQuat, oriLambda, safeDt);
    }

    if (
      pose.fov !== undefined &&
      (camera as THREE.PerspectiveCamera).isPerspectiveCamera
    ) {
      const pCam = camera as THREE.PerspectiveCamera;
      const nextFov = dampScalar(
        pCam.fov,
        clamp(pose.fov, 22, 65),
        reducedMotion ? 80 : (pose.fovLambda ?? 6.5),
        safeDt,
      );
      if (Math.abs(nextFov - pCam.fov) > 0.01) {
        pCam.fov = nextFov;
        pCam.updateProjectionMatrix();
      }
    }
  }

  public snapTo(
    camera: THREE.Camera,
    position: THREE.Vector3,
    lookAt: THREE.Vector3,
  ): void {
    this.initialized = true;
    this.exitTarget.set(0, 0, 0);
    this.exitOffset.set(0, 0, 0);
    this.currentBank = 0;
    camera.position.copy(position);
    this.currentLook.copy(lookAt);
    this.targetMatrix.lookAt(position, lookAt, this.upVec);
    camera.quaternion.setFromRotationMatrix(this.targetMatrix);
  }

  public captureSnapshot(camera: THREE.Camera): CameraStateSnapshot {
    const fov = (camera as THREE.PerspectiveCamera).isPerspectiveCamera
      ? (camera as THREE.PerspectiveCamera).fov
      : 35;
    return {
      position: [camera.position.x, camera.position.y, camera.position.z],
      quaternion: [
        camera.quaternion.x,
        camera.quaternion.y,
        camera.quaternion.z,
        camera.quaternion.w,
      ],
      lookAt: [this.currentLook.x, this.currentLook.y, this.currentLook.z],
      fov,
    };
  }

  public restoreSnapshot(
    camera: THREE.Camera,
    snapshot: CameraStateSnapshot,
  ): void {
    this.initialized = true;
    camera.position.set(...snapshot.position);
    camera.quaternion.set(...snapshot.quaternion);
    this.currentLook.set(...snapshot.lookAt);
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const pCam = camera as THREE.PerspectiveCamera;
      pCam.fov = snapshot.fov;
      pCam.updateProjectionMatrix();
    }
  }
}
