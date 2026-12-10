import * as THREE from 'three';

export type InteractiveHitRole = 'corruption-model' | 'watt-reactor' | 'env-prop' | null;

export interface RaycastHitSummary {
  role: InteractiveHitRole;
  object: THREE.Object3D | null;
}

export class ReactiveEnvironmentController {
  public readonly pointerNdc = { x: 0, y: 0 };
  public readonly targetNdc = { x: 0, y: 0 };
  public readonly pointerVelocity = { x: 0, y: 0 };
  public hoveredHit: RaycastHitSummary = { role: null, object: null };

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcVec = new THREE.Vector2();
  private lastRaycastMs = 0;

  public setPointerFromClient(
    clientX: number,
    clientY: number,
    rect: DOMRect,
  ): void {
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this.targetNdc.x = Math.max(-1, Math.min(1, nx));
    this.targetNdc.y = Math.max(-1, Math.min(1, ny));
  }

  public clearPointer(): void {
    this.targetNdc.x = 0;
    this.targetNdc.y = 0;
    this.hoveredHit = { role: null, object: null };
  }

  public stepPointer(dt: number): void {
    const prevX = this.pointerNdc.x;
    const prevY = this.pointerNdc.y;
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    const alpha = 1 - Math.exp(-safeDt * 12);
    this.pointerNdc.x = THREE.MathUtils.lerp(this.pointerNdc.x, this.targetNdc.x, alpha);
    this.pointerNdc.y = THREE.MathUtils.lerp(this.pointerNdc.y, this.targetNdc.y, alpha);
    this.pointerVelocity.x = (this.pointerNdc.x - prevX) / safeDt;
    this.pointerVelocity.y = (this.pointerNdc.y - prevY) / safeDt;
  }

  public performRaycast(
    camera: THREE.Camera,
    roots: THREE.Object3D[],
    force = false,
  ): RaycastHitSummary {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - this.lastRaycastMs < 36) {
      return this.hoveredHit;
    }
    this.lastRaycastMs = now;

    this.ndcVec.set(this.pointerNdc.x, this.pointerNdc.y);
    this.raycaster.setFromCamera(this.ndcVec, camera);
    const hits = this.raycaster.intersectObjects(roots, true);

    for (const hit of hits) {
      const role = hit.object.userData?.interactiveRole as InteractiveHitRole | undefined;
      if (role) {
        const owner = (hit.object.userData?.propOwner as THREE.Object3D | undefined) ?? hit.object;
        const summary: RaycastHitSummary = { role, object: owner };
        this.hoveredHit = summary;
        return summary;
      }
    }

    const empty: RaycastHitSummary = { role: null, object: null };
    this.hoveredHit = empty;
    return empty;
  }
}
