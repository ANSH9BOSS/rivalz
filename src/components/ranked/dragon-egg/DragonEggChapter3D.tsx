import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { interactionBus } from '../../../engine/interaction/InteractionDirector';
import { disposeObject3D } from '../../../engine/rendering/StudioEnvironment';
import { smoothRange } from '../../../scenes/hero/heroTimelineConfig';
import { loadDragonEgg3D } from '../RankedAssetModels';
import { createDragonEggTextureSet } from './dragonEggTextures';
import {
  createAuthenticMinecraftPlayerRig,
  createDioramaMaterials,
  type AuthenticMinecraftPlayerRig,
} from './dragonEggMaterials';
import {
  buildDioramaMeshData,
  computeLocatorMarkers,
  DIORAMA_BLOCK_SIZE,
  DRAGON_EGG_PLAYERS,
  getTerrainSurfaceY,
  sampleSimulatedPlayerPose,
  type LocatorMarkerState,
} from './dragonEggWorldData';

export type DragonEggViewMode = 'exhibition' | 'world' | 'player';

export interface DragonEggLiveFrame {
  worldAssemble: number;
  markers: LocatorMarkerState[];
}

interface DragonEggChapter3DProps {
  active: boolean;
  progress: number;
  enterWeight: number;
  viewMode: DragonEggViewMode;
  selectedPlayerIdx: number;
  hidePlayers: boolean;
  resetSignal: number;
  pointerNdcRef: React.MutableRefObject<{ x: number; y: number }>;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  onSelectPlayerFrom3D: (idx: number) => void;
  onLocatorFrame: (frame: DragonEggLiveFrame) => void;
  desiredCamPosOut: THREE.Vector3;
  desiredLookOut: THREE.Vector3;
}

const _dummy = new THREE.Object3D();
const _tint = new THREE.Color();
const _splineStartCam = new THREE.Vector3(0.18, 1.54, 2.38);
const _splineStartLook = new THREE.Vector3(0, 1.48, 0);
const _destCam = new THREE.Vector3();
const _destLook = new THREE.Vector3();
const _midCam = new THREE.Vector3();

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const DragonEggChapter3D: React.FC<DragonEggChapter3DProps> = ({
  active,
  progress,
  enterWeight,
  viewMode,
  selectedPlayerIdx,
  hidePlayers,
  resetSignal,
  pointerNdcRef,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  onSelectPlayerFrom3D,
  onLocatorFrame,
  desiredCamPosOut,
  desiredLookOut,
}) => {
  const { camera } = useThree();
  const rootGroupRef = useRef<THREE.Group>(null);
  const heroEggMountRef = useRef<THREE.Group>(null);
  const contactShadowRef = useRef<THREE.Mesh>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const motesMeshRef = useRef<THREE.InstancedMesh>(null);
  const dioramaGroupRef = useRef<THREE.Group>(null);
  const waterMeshRef = useRef<THREE.InstancedMesh>(null);

  // Terrain InstancedMesh refs
  const grassMeshRef = useRef<THREE.InstancedMesh>(null);
  const dirtMeshRef = useRef<THREE.InstancedMesh>(null);
  const pathMeshRef = useRef<THREE.InstancedMesh>(null);
  const stoneMeshRef = useRef<THREE.InstancedMesh>(null);
  const cobbleMeshRef = useRef<THREE.InstancedMesh>(null);
  const sandMeshRef = useRef<THREE.InstancedMesh>(null);
  const logMeshRef = useRef<THREE.InstancedMesh>(null);
  const leafMeshRef = useRef<THREE.InstancedMesh>(null);

  // Player mounts
  const playerMountRefs = useRef<Array<THREE.Group | null>>([]);
  const simTimeRef = useRef(0);
  const prevViewKeyRef = useRef<string>('');
  const camSplineTRef = useRef(1);

  // Procedural pixel-art textures, PBR materials & terrain data
  const textures = useMemo(() => createDragonEggTextureSet(), []);
  const materials = useMemo(() => createDioramaMaterials(textures), [textures]);
  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const dioramaData = useMemo(() => buildDioramaMeshData(), []);

  // Shared block unit geometries (all disposed on unmount)
  const blockGeos = useMemo(() => {
    const bs = DIORAMA_BLOCK_SIZE;
    const cube = new THREE.BoxGeometry(bs, bs, bs);
    const waterCube = new THREE.BoxGeometry(bs, bs * 0.72, bs);
    const moteBox = new THREE.BoxGeometry(0.028, 0.028, 0.028);
    const shadowPlane = new THREE.PlaneGeometry(1.75, 1.75);
    return {
      cube,
      waterCube,
      moteBox,
      shadowPlane,
      dispose: () => {
        cube.dispose();
        waterCube.dispose();
        moteBox.dispose();
        shadowPlane.dispose();
      },
    };
  }, []);

  // 3 Proportional articulated Minecraft players (genuine 64x64 skin UV mapping)
  const playerRigs = useMemo<AuthenticMinecraftPlayerRig[]>(
    () =>
      textures.playerSkins.map((skin) =>
        createAuthenticMinecraftPlayerRig(skin, DIORAMA_BLOCK_SIZE),
      ),
    [textures],
  );

  // Restrained ambient dust motes (24 gentle particles around the Exhibition Egg)
  const moteSeeds = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        angle: (i / 24) * Math.PI * 2,
        radius: 0.58 + ((i * 37) % 10) * 0.09,
        yOffset: ((i * 53) % 100) / 100 - 0.5,
        speed: 0.25 + ((i * 19) % 7) * 0.05,
        scale: 0.7 + ((i * 13) % 5) * 0.16,
      })),
    [],
  );

  // Populate static terrain InstancedMesh transforms once
  useEffect(() => {
    const populate = (
      mesh: THREE.InstancedMesh | null,
      items: ReadonlyArray<{
        x: number;
        y: number;
        z: number;
        scaleY: number;
        tint: number;
      }>,
    ) => {
      if (!mesh) return;
      items.forEach((b, idx) => {
        _dummy.position.set(b.x, b.y, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, b.scaleY, 1);
        _dummy.updateMatrix();
        mesh.setMatrixAt(idx, _dummy.matrix);
        _tint.setScalar(b.tint);
        mesh.setColorAt(idx, _tint);
      });
      mesh.count = items.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    };

    populate(grassMeshRef.current, dioramaData.grassBlocks);
    populate(dirtMeshRef.current, dioramaData.dirtBlocks);
    populate(pathMeshRef.current, dioramaData.pathBlocks);
    populate(stoneMeshRef.current, dioramaData.stoneBlocks);
    populate(cobbleMeshRef.current, dioramaData.cobbleBlocks);
    populate(sandMeshRef.current, dioramaData.sandBlocks);
    populate(logMeshRef.current, dioramaData.logBlocks);
    populate(leafMeshRef.current, dioramaData.leafBlocks);

    if (waterMeshRef.current) {
      dioramaData.waterCells.forEach((w, idx) => {
        _dummy.position.set(w.x, w.y, w.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        waterMeshRef.current!.setMatrixAt(idx, _dummy.matrix);
      });
      waterMeshRef.current.count = dioramaData.waterCells.length;
      waterMeshRef.current.instanceMatrix.needsUpdate = true;
      waterMeshRef.current.computeBoundingSphere();
    }
  }, [dioramaData]);

  // Mount authentic dragon_egg.glb (hero Exhibition + miniature held Egg on Vex) & player rigs
  useEffect(() => {
    let cancelled = false;
    const loaded: THREE.Group[] = [];

    playerRigs.forEach((rig, i) => {
      playerMountRefs.current[i]?.add(rig.root);
    });

    void loadDragonEgg3D().then(({ group }) => {
      if (cancelled) {
        disposeObject3D(group);
        return;
      }

      // Hero Exhibition Dragon Egg
      const heroEgg = group;
      heroEgg.scale.setScalar(0.95);
      loaded.push(heroEgg);
      heroEggMountRef.current?.add(heroEgg);

      // Miniature carried Dragon Egg mounted cleanly on Egg Holder's right hand
      const heldEgg = group.clone(true);
      heldEgg.scale.setScalar(0.24);
      heldEgg.position.set(0, 0.04, 0.06);
      loaded.push(heldEgg);
      const carrierIdx = DRAGON_EGG_PLAYERS.findIndex((p) => p.isCarrier);
      const carrierRig = playerRigs[carrierIdx >= 0 ? carrierIdx : 0];
      carrierRig?.handMount.add(heldEgg);
    });

    return () => {
      cancelled = true;
      loaded.forEach((g) => disposeObject3D(g));
      playerRigs.forEach((rig) => {
        rig.root.parent?.remove(rig.root);
        rig.dispose();
      });
    };
  }, [playerRigs]);

  // Dispose textures, materials & geometries on unmount
  useEffect(() => {
    return () => {
      interactionBus.clearTransientIfSource('ranked-egg-player');
      blockGeos.dispose();
      materials.dispose();
      textures.dispose();
      contactShadowTex.dispose();
    };
  }, [blockGeos, materials, textures, contactShadowTex]);

  // Reset patrol clock when user triggers Reset
  useEffect(() => {
    if (resetSignal > 0) {
      simTimeRef.current = 0;
      _splineStartCam.copy(camera.position);
      _splineStartLook.copy(desiredLookOut);
      camSplineTRef.current = 0;
    }
  }, [resetSignal, camera, desiredLookOut]);

  // Frame loop: world materialization, Egg elevation, walking players, water shimmer, camera spline, locator sync
  useFrame((state, delta) => {
    if (!rootGroupRef.current) return;
    const isVisible = enterWeight > 0.01 && active;
    rootGroupRef.current.visible = enterWeight > 0.01;
    if (!rootGroupRef.current.visible) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const ptr = pointerNdcRef.current;

    // 2-phase reversible scroll choreography inside Chapter 05 (0.84..1.00):
    // - 0.84..0.88: pure Exhibition Egg floating against near-black background
    // - 0.88..0.965: Egg rises upward cleanly while miniature Minecraft world assembles beneath
    const worldAssemble = smoothRange(progress, 0.875, 0.965);
    const effectiveView: DragonEggViewMode =
      worldAssemble < 0.22 ? 'exhibition' : viewMode;

    // Advance walking simulation clock
    if (!reducedMotion && worldAssemble > 0.05) {
      simTimeRef.current += dt;
    }

    // 1. Update terrain reveal shader uniforms & water shimmer
    materials.uniforms.uReveal.value = worldAssemble;
    materials.uniforms.uTime.value = t;
    textures.water.offset.x = (t * 0.04) % 1;
    textures.water.offset.y = (t * 0.025) % 1;

    if (dioramaGroupRef.current) {
      dioramaGroupRef.current.visible = worldAssemble > 0.02;
    }

    // 2. Hero Dragon Egg position, float, pointer tilt & rim light
    const eggTargetY = 1.48 + worldAssemble * 2.58;
    const floatY = reducedMotion ? 0 : Math.sin(t * 1.45) * 0.055;
    const eggScale = 0.88 + enterWeight * 0.12;

    if (heroEggMountRef.current) {
      heroEggMountRef.current.position.set(0, eggTargetY + floatY, 0);
      heroEggMountRef.current.scale.setScalar(eggScale);
      const targetRotY = (reducedMotion ? 0.3 : t * 0.36) + ptr.x * 0.42;
      const targetRotX = -ptr.y * 0.22;
      heroEggMountRef.current.rotation.y = THREE.MathUtils.damp(
        heroEggMountRef.current.rotation.y,
        targetRotY,
        6,
        dt,
      );
      heroEggMountRef.current.rotation.x = THREE.MathUtils.damp(
        heroEggMountRef.current.rotation.x,
        targetRotX,
        6,
        dt,
      );
    }

    if (rimLightRef.current) {
      rimLightRef.current.position.set(-1.35, eggTargetY + 0.35, -1.45);
      // Restrained purple rim only illuminates the Egg silhouette
      rimLightRef.current.intensity = 1.85 * enterWeight;
    }

    // Subtle ground contact shadow beneath Exhibition Egg (fades out once terrain fills beneath)
    if (contactShadowRef.current) {
      const shadowVis = Math.max(0, 1 - worldAssemble * 2.2) * enterWeight;
      contactShadowRef.current.visible = shadowVis > 0.02;
      const mat = contactShadowRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.58 * shadowVis;
      const pulse = 1.0 - floatY * 1.1;
      contactShadowRef.current.scale.setScalar(pulse);
    }

    // Restrained studio motes floating near the Egg
    if (motesMeshRef.current) {
      const moteAlpha = enterWeight * (effectiveView === 'exhibition' ? 1 : 0.45);
      motesMeshRef.current.count = moteAlpha > 0.05 ? moteSeeds.length : 0;
      for (let i = 0; i < moteSeeds.length; i++) {
        const m = moteSeeds[i];
        const ang = m.angle + (reducedMotion ? 0 : t * m.speed * 0.35);
        const mx = Math.cos(ang) * m.radius;
        const mz = Math.sin(ang) * m.radius;
        const my =
          eggTargetY +
          m.yOffset * 0.9 +
          (reducedMotion ? 0 : Math.sin(t * m.speed + i) * 0.09);
        _dummy.position.set(mx, my, mz);
        _dummy.rotation.set(t * 0.3 + i, t * 0.2, 0);
        _dummy.scale.setScalar(m.scale * moteAlpha);
        _dummy.updateMatrix();
        motesMeshRef.current.setMatrixAt(i, _dummy.matrix);
      }
      motesMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. Articulated Minecraft characters standing & walking naturally on terrain
    const poses = DRAGON_EGG_PLAYERS.map((_, idx) =>
      sampleSimulatedPlayerPose(idx, simTimeRef.current),
    );
    const playerReveal = THREE.MathUtils.smoothstep(worldAssemble, 0.52, 0.92);

    for (let i = 0; i < poses.length; i++) {
      const pose = poses[i];
      const mount = playerMountRefs.current[i];
      const rig = playerRigs[i];
      if (!mount || !rig) continue;

      mount.visible = playerReveal > 0.02;
      if (!mount.visible) continue;

      // Ground smoothly on top of terrain surface and pop in cleanly during terrain reveal
      const groundLift = (1 - playerReveal) * -0.45;
      mount.position.set(pose.x, pose.y + groundLift, pose.z);
      mount.scale.setScalar(THREE.MathUtils.clamp(playerReveal, 0.01, 1));
      mount.rotation.y = pose.yaw;

      // Natural Minecraft walk cycle (subtle body bob + opposite arm/leg swing)
      const stride = reducedMotion ? 0 : Math.sin(pose.walkPhase) * 0.56;
      const bob = reducedMotion ? 0 : Math.abs(Math.cos(pose.walkPhase)) * 0.022;
      rig.bodyGroup.position.y = bob;
      rig.rightLegPivot.rotation.x = stride;
      rig.leftLegPivot.rotation.x = -stride;

      if (pose.isCarrier) {
        // Carrier raises right arm gently to present the carried Dragon Egg
        rig.rightArmPivot.rotation.x = -0.68 + stride * 0.14;
        rig.leftArmPivot.rotation.x = stride * 0.65;
      } else {
        rig.rightArmPivot.rotation.x = -stride * 0.72;
        rig.leftArmPivot.rotation.x = stride * 0.72;
      }

      // Subtle curious head look cadence
      rig.headPivot.rotation.y = reducedMotion
        ? 0
        : Math.sin(t * 0.8 + i * 2.1) * 0.14;
    }

    // 4. Sync Locator Bar markers at 60 FPS relative to selected player's heading
    const markers = computeLocatorMarkers(poses, selectedPlayerIdx, hidePlayers);
    onLocatorFrame({ worldAssemble, markers });

    // 5. Continuous Spline Camera Choreography (zero teleporting, zero terrain clipping)
    if (!isVisible) return;

    const viewKey = `${effectiveView}:${effectiveView === 'player' ? selectedPlayerIdx : 'all'}`;
    if (prevViewKeyRef.current !== viewKey) {
      if (prevViewKeyRef.current !== '') {
        _splineStartCam.copy(camera.position);
        _splineStartLook.copy(desiredLookOut);
        camSplineTRef.current = 0;
      }
      prevViewKeyRef.current = viewKey;
    }

    const distMul = isMobile ? 1.24 : 1.0;

    if (effectiveView === 'exhibition') {
      _destCam.set(
        ptr.x * 0.34,
        eggTargetY + 0.08 - ptr.y * 0.16,
        2.32 * distMul,
      );
      _destLook.set(0, eggTargetY - 0.02, 0);
    } else if (effectiveView === 'world') {
      _destCam.set(
        3.85 * distMul + ptr.x * 0.45,
        4.18 * distMul - ptr.y * 0.22,
        4.75 * distMul,
      );
      _destLook.set(0, 0.92, 0);
    } else {
      const sel = poses[selectedPlayerIdx] ?? poses[0];
      const backX = -Math.sin(sel.yaw);
      const backZ = -Math.cos(sel.yaw);
      const sideX = Math.cos(sel.yaw);
      const sideZ = -Math.sin(sel.yaw);

      const camDist = isMobile ? 2.05 : 1.72;
      const cx = sel.x + backX * camDist + sideX * 0.22;
      const cz = sel.z + backZ * camDist + sideZ * 0.22;
      const terrainFloorY = getTerrainSurfaceY(cx, cz);
      const cy = Math.max(sel.y + 1.18, terrainFloorY + 0.46);

      _destCam.set(cx, cy, cz);
      _destLook.set(
        sel.x + Math.sin(sel.yaw) * 1.45,
        sel.y + 0.64,
        sel.z + Math.cos(sel.yaw) * 1.45,
      );
    }

    if (camSplineTRef.current < 1) {
      camSplineTRef.current = Math.min(1, camSplineTRef.current + dt / 0.85);
      const u = camSplineTRef.current;
      // Smooth quintic ease + gentle elevated arc so camera never cuts straight through mountain/terrain
      const s = u * u * u * (u * (u * 6 - 15) + 10);
      const arcLift = Math.sin(s * Math.PI) * 0.72;
      _midCam.lerpVectors(_splineStartCam, _destCam, s);
      _midCam.y += arcLift;

      // Safety clamp over diorama footprint
      if (Math.abs(_midCam.x) < 2.65 && Math.abs(_midCam.z) < 2.65) {
        const minSafeY = getTerrainSurfaceY(_midCam.x, _midCam.z) + 0.42;
        if (_midCam.y < minSafeY) _midCam.y = minSafeY;
      }

      desiredCamPosOut.copy(_midCam);
      desiredLookOut.lerpVectors(_splineStartLook, _destLook, s);
    } else {
      desiredCamPosOut.copy(_destCam);
      desiredLookOut.copy(_destLook);
    }
  });

  return (
    <group ref={rootGroupRef} visible={false}>
      {/* Chapter 05 Dedicated Studio Lighting (preserves authentic Minecraft block colors + crisp Dragon Egg edges) */}
      <hemisphereLight args={['#E4E9F5', '#23202E', 0.92]} />
      <directionalLight
        position={[4.2, 6.8, 4.6]}
        intensity={2.15}
        color="#FFFDF7"
        castShadow={!isMobile && !isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
        shadow-camera-left={-4.0}
        shadow-camera-right={4.0}
        shadow-camera-top={4.0}
        shadow-camera-bottom={-4.0}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight
        position={[-3.4, 2.9, 4.0]}
        intensity={0.62}
        color="#DDE6FA"
      />
      {/* Controlled Purple Rim behind Dragon Egg only */}
      <pointLight
        ref={rimLightRef}
        position={[-1.35, 1.85, -1.45]}
        intensity={1.85}
        distance={5.2}
        decay={2}
        color="#9D5CFF"
      />

      {/* Hero Exhibition Dragon Egg */}
      <group ref={heroEggMountRef} position={[0, 1.48, 0]} />

      {/* Ground Contact Shadow under Exhibition Egg */}
      <mesh
        ref={contactShadowRef}
        position={[0, 0.56, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={blockGeos.shadowPlane}
      >
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>

      {/* Restrained Ambient Motes */}
      <instancedMesh
        ref={motesMeshRef}
        args={[blockGeos.moteBox, undefined, moteSeeds.length]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#C8A2FF" transparent opacity={0.52} />
      </instancedMesh>

      {/* Coherent 11x11 Miniature Minecraft World Diorama */}
      <group ref={dioramaGroupRef} visible={false}>
        <instancedMesh
          ref={grassMeshRef}
          args={[
            blockGeos.cube,
            materials.grassMaterials,
            Math.max(1, dioramaData.grassBlocks.length),
          ]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={dirtMeshRef}
          args={[
            blockGeos.cube,
            materials.dirt,
            Math.max(1, dioramaData.dirtBlocks.length),
          ]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={pathMeshRef}
          args={[
            blockGeos.cube,
            materials.pathMaterials,
            Math.max(1, dioramaData.pathBlocks.length),
          ]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={stoneMeshRef}
          args={[
            blockGeos.cube,
            materials.stone,
            Math.max(1, dioramaData.stoneBlocks.length),
          ]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={cobbleMeshRef}
          args={[
            blockGeos.cube,
            materials.cobble,
            Math.max(1, dioramaData.cobbleBlocks.length),
          ]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={sandMeshRef}
          args={[
            blockGeos.cube,
            materials.sand,
            Math.max(1, dioramaData.sandBlocks.length),
          ]}
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={logMeshRef}
          args={[
            blockGeos.cube,
            materials.oakLogMaterials,
            Math.max(1, dioramaData.logBlocks.length),
          ]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={leafMeshRef}
          args={[
            blockGeos.cube,
            materials.oakLeaves,
            Math.max(1, dioramaData.leafBlocks.length),
          ]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
        <instancedMesh
          ref={waterMeshRef}
          args={[
            blockGeos.waterCube,
            materials.water,
            Math.max(1, dioramaData.waterCells.length),
          ]}
          receiveShadow
          frustumCulled={false}
        />

        {/* 3 Clickable Articulated Proportional Minecraft Characters */}
        {DRAGON_EGG_PLAYERS.map((player, idx) => (
          <group
            key={player.id}
            ref={(el) => {
              playerMountRefs.current[idx] = el;
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectPlayerFrom3D(idx);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              interactionBus.setTransientInteraction({
                mode: 'button-hover',
                accentHex: player.accentHex,
                label: player.name,
                source: 'ranked-egg-player',
              });
            }}
            onPointerOut={() => {
              interactionBus.clearTransientIfSource('ranked-egg-player');
            }}
          />
        ))}
      </group>
    </group>
  );
};
