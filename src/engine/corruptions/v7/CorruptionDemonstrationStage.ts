import * as THREE from 'three';
import type { CorruptionChoreographyKind } from '../../../data/corruptionRegistry';
import { vanillaTextureManager } from '../../recipes/VanillaTextureManager';
import { CORRUPTION_PEDESTAL_TOP_Y } from '../CorruptionEnvironmentFactory';
import type { CorruptionAbilitySimulationEngine } from './CorruptionAbilitySimulationEngine';

const MAX_PARTICLES = 260;
const MAX_PROJECTILES = 16;

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

export class CorruptionDemonstrationStage {
  public readonly root = new THREE.Group();
  private readonly hazardGroup = new THREE.Group();

  private readonly lavaPitMat: THREE.MeshStandardMaterial;
  private readonly waterWaveMat: THREE.MeshStandardMaterial;
  private readonly enderBorderMat: THREE.MeshBasicMaterial;
  private readonly shadowCageMat: THREE.MeshBasicMaterial;
  private readonly tornadoMat: THREE.MeshBasicMaterial;
  private readonly sunBeamMat: THREE.MeshBasicMaterial;
  private readonly guiFrameMat: THREE.MeshBasicMaterial;

  private readonly lavaPitMesh: THREE.Mesh;
  private readonly waterWaveMesh: THREE.Mesh;
  private readonly waterPoolMesh: THREE.Mesh;
  private readonly enderBorderMesh: THREE.Mesh;
  private readonly shadowCageMesh: THREE.Mesh;
  private readonly tornadoGroup = new THREE.Group();
  private readonly sunBeamMesh: THREE.Mesh;
  private readonly trapMesh: THREE.Mesh;
  private readonly guiFrameMesh: THREE.Mesh;

  private readonly particleMesh: THREE.InstancedMesh;
  private readonly projectileMesh: THREE.InstancedMesh;

  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private texRequestSeq = 0;
  private disposed = false;

  // Base pedestal top Y aligned seamlessly with CorruptionEnvironmentFactory pedestals
  private readonly floorTopY = CORRUPTION_PEDESTAL_TOP_Y + 0.03;

  constructor(_initialKind: CorruptionChoreographyKind, _initialAccentHex: string) {
    this.root.name = 'corruption-demo-vfx';
    this.root.visible = false;
    this.root.add(this.hazardGroup);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.ownedGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.ownedMats.push(m);
      return m;
    };

    // Lava Pit disc radiating around pedestal base
    this.lavaPitMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FF6B1A',
        emissive: new THREE.Color('#FF5A1F'),
        emissiveIntensity: 1.15,
        roughness: 0.35,
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.lavaPitMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 0.04, 24)),
      this.lavaPitMat,
    );
    this.lavaPitMesh.position.set(0, this.floorTopY + 0.02, 0);
    this.lavaPitMesh.visible = false;
    this.hazardGroup.add(this.lavaPitMesh);

    // Ocean Tidal Wave & Water Trap pool
    this.waterWaveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: new THREE.Color('#0284C7'),
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.68,
        roughness: 0.2,
      }),
    );
    this.waterWaveMesh = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.45, 1.08, 28)),
      this.waterWaveMat,
    );
    this.waterWaveMesh.rotation.x = -Math.PI / 2;
    this.waterWaveMesh.position.set(0, this.floorTopY + 0.035, 0);
    this.waterWaveMesh.visible = false;
    this.hazardGroup.add(this.waterWaveMesh);

    this.waterPoolMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.25, 0.05, 1.25)),
      this.waterWaveMat,
    );
    this.waterPoolMesh.position.set(0, this.floorTopY + 0.025, 0);
    this.waterPoolMesh.visible = false;
    this.hazardGroup.add(this.waterPoolMesh);

    // Ender 20-block spatial border cage around the centered Corruption sculpture
    this.enderBorderMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#A855F7',
        wireframe: true,
        transparent: true,
        opacity: 0.72,
      }),
    );
    this.enderBorderMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.25, 2.35, 2.3)),
      this.enderBorderMat,
    );
    this.enderBorderMesh.position.set(0, 0.14, 0);
    this.enderBorderMesh.visible = false;
    this.hazardGroup.add(this.enderBorderMesh);

    // Darkness 10x10 sphere cage around the centered Darkness sculpture
    this.shadowCageMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#8E8899',
        wireframe: true,
        transparent: true,
        opacity: 0.62,
      }),
    );
    this.shadowCageMesh = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(1.88, 2)),
      this.shadowCageMat,
    );
    this.shadowCageMesh.position.set(0, 0.14, 0);
    this.shadowCageMesh.visible = false;
    this.hazardGroup.add(this.shadowCageMesh);

    // Wind Tornado conical funnel rings
    this.tornadoMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#5EEAD4',
        wireframe: true,
        transparent: true,
        opacity: 0.75,
      }),
    );
    for (let i = 0; i < 4; i++) {
      const r = 0.24 + i * 0.15;
      const ring = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(r * 1.15, r * 0.85, 0.36, 12, 1, true)),
        this.tornadoMat,
      );
      ring.position.y = 0.22 + i * 0.38;
      this.tornadoGroup.add(ring);
    }
    this.tornadoGroup.position.set(0, this.floorTopY + 0.06, 0.2);
    this.tornadoGroup.visible = false;
    this.hazardGroup.add(this.tornadoGroup);

    // Darkness sunlight beam (Neg 2)
    this.sunBeamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FDE047',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    this.sunBeamMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.5, 0.72, 3.2, 16)),
      this.sunBeamMat,
    );
    this.sunBeamMesh.position.set(0, 0.55, 0);
    this.sunBeamMesh.visible = false;
    this.hazardGroup.add(this.sunBeamMesh);

    // Clown sneak-drop trap cube
    const trapMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#C718FF',
        emissive: new THREE.Color('#FF3647'),
        emissiveIntensity: 0.9,
      }),
    );
    this.trapMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.2, 0.2)), trapMat);
    this.trapMesh.position.set(0, this.floorTopY + 0.14, 0.65);
    this.trapMesh.visible = false;
    this.hazardGroup.add(this.trapMesh);

    // Clown's Bracelet forced GUI frame projection
    this.guiFrameMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FF3647',
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.guiFrameMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.05, 0.78, 4, 3)),
      this.guiFrameMat,
    );
    this.guiFrameMesh.position.set(0, 0.18, 0.96);
    this.guiFrameMesh.visible = false;
    this.hazardGroup.add(this.guiFrameMesh);

    // Particle pool
    const pGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.068, 0.068));
    const pMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.hazardGroup.add(this.particleMesh);

    // Projectile pool
    const projGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.14));
    const projMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    this.projectileMesh = new THREE.InstancedMesh(projGeo, projMat, MAX_PROJECTILES);
    this.projectileMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.projectileMesh.frustumCulled = false;
    this.projectileMesh.count = 0;
    this.hazardGroup.add(this.projectileMesh);

    this.setCorruptionTheme(_initialKind, _initialAccentHex);
  }

  public setCorruptionTheme(_kind: CorruptionChoreographyKind, _accentHex: string): void {
    const req = ++this.texRequestSeq;

    void Promise.all([
      vanillaTextureManager.loadTexture(
        '/assets/minecraft/textures/block/lava_still.png',
        '/assets/minecraft/textures/block/lava_still.png.mcmeta',
      ),
      vanillaTextureManager.loadTexture(
        '/assets/minecraft/textures/block/water_still.png',
        '/assets/minecraft/textures/block/water_still.png.mcmeta',
      ),
    ])
      .then(([lava, water]) => {
        if (this.disposed || req !== this.texRequestSeq) return;
        this.lavaPitMat.map = lava.texture;
        this.lavaPitMat.needsUpdate = true;

        this.waterWaveMat.map = water.texture;
        this.waterWaveMat.needsUpdate = true;
      })
      .catch(() => {});
  }

  public syncFrame(
    sim: CorruptionAbilitySimulationEngine,
    interpAlpha: number,
    demoBlend: number,
    elapsedSec: number,
  ): void {
    if (demoBlend <= 0.01) {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    this.root.scale.setScalar(0.85 + demoBlend * 0.15);
    this.root.position.y = 0;

    // Hazards sync around centered corruption sculpture
    const h = sim.hazards;
    this.enderBorderMesh.visible = h.enderBorderScale > 0.01;
    if (this.enderBorderMesh.visible) {
      this.enderBorderMesh.scale.setScalar(h.enderBorderScale * demoBlend);
    }

    this.shadowCageMesh.visible = h.shadowCageScale > 0.01;
    if (this.shadowCageMesh.visible) {
      this.shadowCageMesh.scale.setScalar(h.shadowCageScale * demoBlend);
      this.shadowCageMesh.rotation.y = elapsedSec * 0.42;
    }

    this.lavaPitMesh.visible = h.lavaRadius > 0.05;
    if (this.lavaPitMesh.visible) {
      const r = h.lavaRadius * demoBlend;
      this.lavaPitMesh.scale.set(r, 1, r);
      this.lavaPitMat.color.set(h.lavaBluePhase ? '#38BDF8' : '#FF6B1A');
      this.lavaPitMat.emissive.set(h.lavaBluePhase ? '#0EA5E9' : '#FF5A1F');
    }

    this.waterWaveMesh.visible = h.oceanWaveRadius > 0.05;
    if (this.waterWaveMesh.visible) {
      this.waterWaveMesh.scale.setScalar(h.oceanWaveRadius * demoBlend);
    }
    this.waterPoolMesh.visible = h.waterPoolActive;

    this.tornadoGroup.visible = h.tornadoStrength > 0.02;
    if (this.tornadoGroup.visible) {
      this.tornadoGroup.position.x = Math.sin(elapsedSec * 2.2) * 0.88;
      this.tornadoGroup.scale.setScalar(h.tornadoStrength * demoBlend);
      this.tornadoGroup.rotation.y = elapsedSec * 5.2;
    }

    this.sunBeamMesh.visible = h.sunBeamActive;
    this.trapMesh.visible = h.trapItemActive;
    if (this.trapMesh.visible) {
      this.trapMesh.position.set(0, this.floorTopY + 0.14 + Math.sin(elapsedSec * 4) * 0.05, 0.68);
      this.trapMesh.rotation.y = elapsedSec * 2.8;
    }

    this.guiFrameMesh.visible = h.clownGuiProjection > 0.02;
    if (this.guiFrameMesh.visible) {
      this.guiFrameMesh.scale.setScalar(0.78 + h.clownGuiProjection * 0.35);
      this.guiFrameMat.opacity = h.clownGuiProjection * 0.9 * demoBlend;
    }

    // Instanced projectiles (orbiting / launching in center space)
    const projCount = Math.min(MAX_PROJECTILES, sim.projectiles.length);
    for (let i = 0; i < projCount; i++) {
      const pr = sim.projectiles[i];
      const px = pr.prevX + (pr.x - pr.prevX) * interpAlpha;
      const py = pr.prevY + (pr.y - pr.prevY) * interpAlpha;
      const pz = pr.prevZ + (pr.z - pr.prevZ) * interpAlpha;
      _dummy.position.set(px, this.floorTopY + py + 0.25, pz + 0.2);
      _dummy.rotation.set(elapsedSec * 4 + i, elapsedSec * 3, 0);
      _dummy.scale.setScalar((pr.kind === 'wind_charge' ? 1.5 : 1.0) * demoBlend);
      _dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(i, _dummy.matrix);
      _col.set(
        pr.kind === 'wind_charge'
          ? '#99F6E4'
          : pr.kind === 'shulker_bullet'
            ? '#C084FC'
            : pr.kind === 'egg'
              ? '#FDE68A'
              : '#E2E8F0',
      );
      this.projectileMesh.setColorAt(i, _col);
    }
    this.projectileMesh.count = projCount;
    this.projectileMesh.instanceMatrix.needsUpdate = true;
    if (this.projectileMesh.instanceColor) this.projectileMesh.instanceColor.needsUpdate = true;

    // Instanced simulation particles around sculpture
    const ptCount = Math.min(MAX_PARTICLES, sim.particles.length);
    for (let i = 0; i < ptCount; i++) {
      const pt = sim.particles[i];
      const px = pt.prevX + (pt.x - pt.prevX) * interpAlpha;
      const py = pt.prevY + (pt.y - pt.prevY) * interpAlpha;
      const pz = pt.prevZ + (pt.z - pt.prevZ) * interpAlpha;
      const life = 1 - pt.ageTicks / Math.max(1, pt.maxAgeTicks);
      _dummy.position.set(px * 0.72, this.floorTopY + py + 0.28, pz + 0.18);
      _dummy.rotation.set(elapsedSec + i, elapsedSec * 0.7, 0);
      _dummy.scale.setScalar(pt.size * Math.max(0.05, life) * demoBlend);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      _col.setRGB(pt.r, pt.g, pt.b);
      this.particleMesh.setColorAt(i, _col);
    }
    this.particleMesh.count = ptCount;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    this.disposed = true;
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedMats.forEach((m) => m.dispose());
  }
}
