import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  getSlotStackCount,
  ITEMS_BY_ID,
  RECIPE_ANIMATION_PROFILES,
  type RecipeDefinition,
  type VanillaItemId,
} from '../../data/recipes.data';
import { minecraftAbilitySoundSynth } from '../../engine/abilities/MinecraftSoundSynth';
import {
  CraftingParticleCloud,
  type RecipeDirector,
  type RecipeExperiencePhase,
} from '../../engine/recipes/CraftingAnimationEngine';
import {
  buildCraftingTableMesh,
  buildVanillaItemModel,
  type BuiltItemModel,
} from '../../engine/recipes/MinecraftModelFactory';
import {
  computeRecipeSlotDiff,
  getSlotLocalCoords,
  type ActiveSlotTransitionItem,
} from '../../engine/recipes/RecipeTransitionEngine';
import { vanillaTextureManager } from '../../engine/recipes/VanillaTextureManager';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { ThreeRealmsPostProcessing } from '../../engine/rendering/ThreeRealmsPostProcessing';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';

export interface HoveredSlotInfo {
  slotIndex: number;
  itemId: VanillaItemId;
  countInRecipe: number;
  screenX: number;
  screenY: number;
}

export interface RecipesStage3DProps {
  recipe: RecipeDefinition;
  prevRecipe: RecipeDefinition | null;
  director: RecipeDirector;
  pointerNdc: { x: number; y: number };
  inspectResetNonce: number;
  inspectZoomDelta: number;
  onPhaseSync: (phase: RecipeExperiencePhase) => void;
  onHoverSlot: (info: HoveredSlotInfo | null) => void;
  onSelectSlot: (slotIndex: number | null) => void;
  selectedSlot: number | null;
  onWebGLFallback: () => void;
}

const SCRATCH_CAM = new THREE.Vector3();
const SCRATCH_LOOK = new THREE.Vector3();
const SCRATCH_V0 = new THREE.Vector3();
const SCRATCH_V1 = new THREE.Vector3();

/** Single spatial ingredient floating smoothly above its 3x3 crafting cell */
const ReactiveSlotItem: React.FC<{
  item: ActiveSlotTransitionItem;
  recipe: RecipeDefinition;
  director: RecipeDirector;
  selected: boolean;
  onHoverSlot: (info: HoveredSlotInfo | null) => void;
  onSelectSlot: (slotIndex: number | null) => void;
  samplesOutRef: React.MutableRefObject<
    Array<{
      worldX: number;
      worldY: number;
      worldZ: number;
      samples: ReturnType<typeof vanillaTextureManager.loadTexture> extends Promise<infer T>
        ? T extends { samples: infer S }
          ? S
          : never
        : never;
    }>
  >;
}> = ({
  item,
  recipe,
  director,
  selected,
  onHoverSlot,
  onSelectSlot,
  samplesOutRef,
}) => {
  const slotGroupRef = useRef<THREE.Group>(null);
  const spinGroupRef = useRef<THREE.Group>(null);
  const modelHolderRef = useRef<THREE.Group>(null);
  const builtRefs = useRef<BuiltItemModel[]>([]);
  const hoverAmtRef = useRef(0);

  const countInRecipe = useMemo(
    () =>
      recipe.slots.reduce(
        (sum, s, idx) =>
          s === item.itemId ? sum + getSlotStackCount(recipe, idx) : sum,
        0,
      ),
    [recipe, item.itemId],
  );

  const spec = ITEMS_BY_ID[item.itemId];
  const isBlock3D = spec.modelKind !== 'extruded-item';

  useEffect(() => {
    let alive = true;
    const copies = Math.max(1, item.stackCount);

    void Promise.all(
      Array.from({ length: copies }, () => buildVanillaItemModel(item.itemId, 0.24)),
    ).then((models) => {
      if (!alive) {
        models.forEach((m) => m.dispose());
        return;
      }
      builtRefs.current.forEach((m) => m.dispose());
      builtRefs.current = models;
      if (modelHolderRef.current) {
        modelHolderRef.current.clear();
        models.forEach((built, idx) => {
          if (copies > 1) {
            const center = (copies - 1) * 0.5;
            const offset = idx - center;
            if (isBlock3D) {
              // Stack miniature blocks clearly one atop another in the center slot
              built.group.position.set(0, offset * 0.235 + 0.08, 0);
              built.group.rotation.y = idx * 0.22;
              built.group.scale.setScalar(0.92);
            } else {
              // Layer flat extruded sprites cleanly as a stacked 2-item center pair
              built.group.position.set(offset * 0.048, offset * 0.095 + 0.03, offset * 0.068);
              built.group.rotation.y = offset * 0.14;
              built.group.scale.setScalar(idx === copies - 1 ? 0.96 : 0.9);
            }
          }
          modelHolderRef.current!.add(built.group);
        });
      }

      const targetCoord = getSlotLocalCoords(item.slotIndex);
      samplesOutRef.current.push({
        worldX: targetCoord.x * 1.12,
        worldY: 0.72,
        worldZ: targetCoord.z * 1.12,
        samples: models[0].samples,
      });
    });

    return () => {
      alive = false;
      if (modelHolderRef.current) modelHolderRef.current.clear();
      builtRefs.current.forEach((m) => m.dispose());
      builtRefs.current = [];
    };
  }, [isBlock3D, item.itemId, item.slotIndex, item.stackCount, samplesOutRef]);

  useFrame(({ clock }, delta) => {
    const g = slotGroupRef.current;
    const spinG = spinGroupRef.current;
    if (!g || !spinG) return;

    const dt = Math.min(0.06, Math.max(0.001, delta));
    const elapsed = clock.elapsedTime;
    const arrivalP = director.getArrivalProgress();
    const switchP = director.getSwitchProgress();
    const profile = RECIPE_ANIMATION_PROFILES[recipe.animationProfileId];

    // Table matrix arrival fade-in (slot staggered 0.42 -> 0.94)
    const slotArrive = THREE.MathUtils.smoothstep(
      arrivalP,
      0.38 + item.slotIndex * 0.04,
      0.72 + item.slotIndex * 0.03,
    );

    const isHovered = director.hoveredSlot === item.slotIndex;
    const targetHover = isHovered || selected ? 1 : 0;
    hoverAmtRef.current += (targetHover - hoverAmtRef.current) * (1 - Math.exp(-12 * dt));
    const h = hoverAmtRef.current;

    const targetCoord = getSlotLocalCoords(item.slotIndex);
    const fromCoord = getSlotLocalCoords(item.fromSlotIndex);

    // Base matrix coordinates in crafting table local space
    let lx = targetCoord.x * 1.12;
    let lz = targetCoord.z * 1.12;
    let ly = 0.72;
    let scale = 1;

    // Shared-element migration / entry curve when switching recipes
    if (director.isSwitching) {
      const ease = 1 - Math.pow(1 - switchP, 3);
      if (item.kind === 'migrated') {
        lx = THREE.MathUtils.lerp(fromCoord.x * 1.12, lx, ease);
        lz = THREE.MathUtils.lerp(fromCoord.z * 1.12, lz, ease);
        ly += Math.sin(ease * Math.PI) * 0.24;
      } else if (item.kind === 'entering') {
        scale *= Math.max(0.001, ease);
        ly += (1 - ease) * 0.28;
      }
    }

    // Craft sequence choreography: simultaneous lift -> converge into center apex -> dissolve
    const phase = director.phase;
    if (phase === 'CRAFTING_LIFT') {
      const p = THREE.MathUtils.clamp(director.craftProgress / 0.28, 0, 1);
      const liftEase = 1 - Math.pow(1 - p, 2);
      ly += liftEase * 0.26;
      scale *= 1 + liftEase * 0.08;
    } else if (phase === 'CRAFTING_CONVERGE') {
      const p = THREE.MathUtils.clamp((director.craftProgress - 0.28) / 0.42, 0, 1);
      const convEase = p * p * (3 - 2 * p);
      lx = THREE.MathUtils.lerp(lx, 0, convEase);
      lz = THREE.MathUtils.lerp(lz, 0, convEase);
      ly = THREE.MathUtils.lerp(ly + 0.26, 0.94, convEase);
      scale *= Math.max(0.001, 1 - THREE.MathUtils.smoothstep(p, 0.52, 0.96));
    } else if (phase === 'CRAFTING_MATERIALIZE' || phase === 'CRAFTED') {
      // Crafted preview leaves grid cleanly empty/ghosted gently until Reset or new selection
      scale *= phase === 'CRAFTING_MATERIALIZE' ? 0.001 : 0.36;
      ly -= phase === 'CRAFTED' ? 0.04 : 0;
    }

    const inspectHide = 1 - THREE.MathUtils.smoothstep(director.inspectBlend, 0.05, 0.55);
    const bob = Math.sin(elapsed * 2.1 + item.slotIndex * 0.85) * 0.022;
    const finalScale = Math.max(0.001, scale * slotArrive * inspectHide * (1 + h * 0.16));

    g.visible = finalScale > 0.015;
    g.position.set(lx, ly + bob + h * 0.09, lz);
    g.scale.setScalar(finalScale);

    // Individual gentle spin + hover turn toward viewer + lid breath for chests
    const craftSpin =
      phase === 'CRAFTING_LIFT' || phase === 'CRAFTING_CONVERGE'
        ? profile.rotationalSpinSpeed * elapsed
        : 0;
    spinG.rotation.y =
      Math.sin(elapsed * 0.9 + item.slotIndex) * 0.22 + craftSpin + h * 0.32;
    spinG.rotation.x = 0.24 - h * 0.14;

    builtRefs.current.forEach((built) => {
      if (built.lidPivot) {
        built.lidPivot.rotation.x = -h * 0.42;
      }
      built.materials.forEach((m) => {
        if (m.emissiveIntensity < 0.5) {
          m.emissiveIntensity = 0.05 + h * 0.28;
        }
      });
    });
  });

  return (
    <group
      ref={slotGroupRef}
      onPointerOver={(e) => {
        if (director.isInspecting || director.phase === 'ARRIVAL') return;
        e.stopPropagation();
        director.hoveredSlot = item.slotIndex;
        onHoverSlot({
          slotIndex: item.slotIndex,
          itemId: item.itemId,
          countInRecipe,
          screenX: e.clientX,
          screenY: e.clientY,
        });
      }}
      onPointerMove={(e) => {
        if (director.hoveredSlot === item.slotIndex) {
          onHoverSlot({
            slotIndex: item.slotIndex,
            itemId: item.itemId,
            countInRecipe,
            screenX: e.clientX,
            screenY: e.clientY,
          });
        }
      }}
      onPointerOut={() => {
        if (director.hoveredSlot === item.slotIndex) {
          director.hoveredSlot = null;
          onHoverSlot(null);
        }
      }}
      onClick={(e) => {
        if (director.isInspecting || director.phase === 'ARRIVAL') return;
        e.stopPropagation();
        const nextSel = selected ? null : item.slotIndex;
        director.selectedSlot = nextSel;
        onSelectSlot(nextSel);
      }}
    >
      {/* Subtle hit target sphere without visible geometry for forgiving cursor picking */}
      <mesh visible={false}>
        <sphereGeometry args={[0.16, 8, 8]} />
        <meshBasicMaterial />
      </mesh>
      <group ref={spinGroupRef} scale={isBlock3D ? 0.88 : 1.05}>
        <group ref={modelHolderRef} />
      </group>
    </group>
  );
};

/** Complete Crafting Table + Floating Grid + Reactive Output Showcase Scene */
const RecipesSceneContent: React.FC<RecipesStage3DProps> = ({
  recipe,
  prevRecipe,
  director,
  pointerNdc,
  inspectResetNonce,
  inspectZoomDelta,
  onPhaseSync,
  onHoverSlot,
  onSelectSlot,
  selectedSlot,
}) => {
  const { camera, scene, size } = useThree();
  const isMobile = size.width < 768;

  const tableRigRef = useRef<THREE.Group>(null);
  const tableHolderRef = useRef<THREE.Group>(null);
  const tableModelRef = useRef<BuiltItemModel | null>(null);

  const outputRigRef = useRef<THREE.Group>(null);
  const outputHolderRef = useRef<THREE.Group>(null);
  const outputModelsRef = useRef<BuiltItemModel[]>([]);

  const orbitRef = useRef<OrbitControlsImpl | null>(null);
  const particleCloud = useMemo(() => new CraftingParticleCloud(520), []);
  const forgeCenterRef = useRef(new THREE.Vector3());
  const outputWorldRef = useRef(new THREE.Vector3());
  const particleStageRef = useRef<THREE.Group>(null);

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const accentLightRef = useRef<THREE.PointLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);

  const slotSamplesRef = useRef<
    Array<{
      worldX: number;
      worldY: number;
      worldZ: number;
      samples: NonNullable<BuiltItemModel['samples']>;
    }>
  >([]);
  const lastPhaseRef = useRef<RecipeExperiencePhase>(director.phase);

  // Build Crafting Table block mesh once
  useEffect(() => {
    let alive = true;
    void buildCraftingTableMesh().then((built) => {
      if (!alive) {
        built.dispose();
        return;
      }
      tableModelRef.current?.dispose();
      tableModelRef.current = built;
      if (tableHolderRef.current) {
        tableHolderRef.current.clear();
        tableHolderRef.current.add(built.group);
      }
    });
    return () => {
      alive = false;
      tableModelRef.current?.dispose();
      tableModelRef.current = null;
    };
  }, []);

  // Add GPU particle cloud once
  useEffect(() => {
    const stage = particleStageRef.current;
    if (stage) stage.add(particleCloud.mesh);
    return () => {
      if (stage) stage.remove(particleCloud.mesh);
      particleCloud.dispose();
    };
  }, [particleCloud]);

  // Rebuild Crafted Output 3D model(s) cleanly when recipe changes
  useEffect(() => {
    let alive = true;
    const dupCount =
      recipe.outputCount === 1
        ? 1
        : recipe.outputCount <= 5
          ? recipe.outputCount
          : 3; // x64 displayed crisply as a 3-piece staggered bundle + prominent ×64 HUD readout

    void Promise.all(
      Array.from({ length: dupCount }, () =>
        buildVanillaItemModel(recipe.outputId, 0.72),
      ),
    ).then((models) => {
      if (!alive) {
        models.forEach((m) => m.dispose());
        return;
      }
      outputModelsRef.current.forEach((m) => m.dispose());
      outputModelsRef.current = models;

      if (outputHolderRef.current) {
        outputHolderRef.current.clear();
        models.forEach((m, idx) => {
          if (dupCount > 1) {
            const center = (dupCount - 1) * 0.5;
            const off = idx - center;
            m.group.position.set(off * 0.14, Math.abs(off) * -0.03, -Math.abs(off) * 0.13);
            m.group.rotation.y = off * 0.12;
            m.group.scale.setScalar(idx === Math.floor(center) ? 0.94 : 0.8);
          }
          outputHolderRef.current!.add(m.group);
        });
      }
    });

    return () => {
      alive = false;
    };
  }, [recipe.id, recipe.outputId, recipe.outputCount]);

  // Seed particle cloud when switching or triggering craft preview
  useEffect(() => {
    slotSamplesRef.current = [];
  }, [recipe.id]);

  // Compute shared-element diff for the 3x3 matrix
  const slotDiff = useMemo(
    () => computeRecipeSlotDiff(prevRecipe?.slots ?? null, recipe),
    [prevRecipe, recipe],
  );

  // Reset inspection orbit view cleanly on Inspect toggle or Reset button
  useEffect(() => {
    if (director.isInspecting) {
      camera.position.set(0.16, 0.24, isMobile ? 2.65 : 2.15);
      if (orbitRef.current) {
        orbitRef.current.target.set(0, 0.08, 0);
        orbitRef.current.update();
      }
    }
  }, [inspectResetNonce, director.isInspecting, isMobile, camera]);

  // Incremental zoom buttons in Inspect mode
  useEffect(() => {
    if (inspectZoomDelta === 0 || !director.isInspecting) return;
    const dist = camera.position.length();
    const factor = inspectZoomDelta > 0 ? 0.84 : 1.18;
    const nextDist = THREE.MathUtils.clamp(dist * factor, 1.15, 4.4);
    camera.position.normalize().multiplyScalar(nextDist);
    orbitRef.current?.update();
  }, [inspectZoomDelta, director.isInspecting, camera]);

  useFrame(({ clock }, delta) => {
    const elapsed = clock.elapsedTime;
    const profile = RECIPE_ANIMATION_PROFILES[recipe.animationProfileId];

    // Step animated Minecraft .mcmeta textures (magma cracks etc.) at 20 TPS
    vanillaTextureManager.stepAnimations(elapsed);

    // Step crafting/arrival/inspection director
    director.step(
      delta,
      profile,
      (nextPhase) => {
        onPhaseSync(nextPhase);
        if (nextPhase === 'CRAFTING_CONVERGE' && slotSamplesRef.current.length > 0) {
          particleCloud.seedFromSlotSamples(slotSamplesRef.current, 380);
        }
      },
      () => {
        minecraftAbilitySoundSynth.playCue({
          tick: 0,
          sound: profile.soundCue,
          volume: 0.55,
          pitch: 1.0,
        });
      },
    );

    if (lastPhaseRef.current !== director.phase) {
      lastPhaseRef.current = director.phase;
      onPhaseSync(director.phase);
    }

    const arrivalP = director.getArrivalProgress();
    const tableAppear = THREE.MathUtils.smoothstep(arrivalP, 0.0, 0.58);
    const gridPop = THREE.MathUtils.smoothstep(arrivalP, 0.35, 0.88);
    const outAppear = THREE.MathUtils.smoothstep(arrivalP, 0.65, 1.0);

    // Responsive desktop vs mobile portrait layout anchors
    const tableBaseX = isMobile ? 0 : -0.58;
    const tableBaseY = isMobile ? -0.34 : -0.22;
    const outBaseX = isMobile ? 0 : 1.18;
    const outBaseY = isMobile ? 0.72 : 0.16;

    // Crafting Table Rig Transform + Gentle Pointer Response
    const tableRig = tableRigRef.current;
    if (tableRig) {
      const inspectDrop = director.inspectBlend;
      const scaleTable =
        Math.max(0.001, (isMobile ? 0.86 : 1.08) * tableAppear * (1 - inspectDrop * 0.92));
      tableRig.visible = scaleTable > 0.02;
      tableRig.position.set(
        tableBaseX,
        tableBaseY - (1 - tableAppear) * 0.45 - inspectDrop * 0.9,
        -inspectDrop * 2.2,
      );
      tableRig.scale.setScalar(scaleTable);

      const arriveSpin = (1 - tableAppear) * 0.55;
      const tiltX = 0.42 + pointerNdc.y * 0.06;
      const tiltY = -0.34 + arriveSpin + pointerNdc.x * 0.12;
      tableRig.rotation.set(tiltX, tiltY, 0);

      tableRig.getWorldPosition(SCRATCH_V0);
      forgeCenterRef.current.set(SCRATCH_V0.x, SCRATCH_V0.y + 0.88, SCRATCH_V0.z);
    }

    // Crafted Output Rig Transform (glides smoothly to center during Inspect or Materialize pulse)
    const outRig = outputRigRef.current;
    if (outRig) {
      const isCraftConverging =
        director.phase === 'CRAFTING_LIFT' || director.phase === 'CRAFTING_CONVERGE';
      const matPulse =
        director.phase === 'CRAFTING_MATERIALIZE'
          ? THREE.MathUtils.clamp((director.craftProgress - 0.7) / 0.3, 0, 1)
          : 1;
      const craftVisibility = isCraftConverging ? 0.12 : matPulse;

      const x = THREE.MathUtils.lerp(outBaseX, 0, director.inspectBlend);
      const y =
        THREE.MathUtils.lerp(outBaseY, 0.08, director.inspectBlend) +
        Math.sin(elapsed * 1.6) * 0.04;
      const z = THREE.MathUtils.lerp(0.15, 0, director.inspectBlend);

      const inspectScaleBoost = THREE.MathUtils.lerp(
        isMobile ? 0.84 : 1.06,
        isMobile ? 1.48 : 1.72,
        director.inspectBlend,
      );
      const elasticPop =
        director.phase === 'CRAFTING_MATERIALIZE'
          ? 0.5 + Math.sin(matPulse * Math.PI * 0.65) * 0.65
          : 1;

      outRig.position.set(x, y, z);
      outRig.scale.setScalar(
        Math.max(0.001, inspectScaleBoost * outAppear * craftVisibility * elasticPop),
      );

      if (!director.isInspecting) {
        outRig.rotation.set(
          0.16 + pointerNdc.y * 0.1,
          elapsed * 0.45 + pointerNdc.x * 0.25,
          0,
        );
      } else {
        outRig.rotation.set(0.08 + pointerNdc.y * 0.08, pointerNdc.x * 0.18, 0);
      }

      // Gently open Ender Chest / Chest output lid & animate Yellow Shulker Box lid
      outputModelsRef.current.forEach((m) => {
        if (m.lidPivot) {
          const openAmt =
            director.phase === 'CRAFTED' || director.isInspecting ? 0.32 : 0.08;
          m.lidPivot.rotation.x = -openAmt - Math.sin(elapsed * 1.4) * 0.05;
        }
        if (m.shulkerLidPivot) {
          if (director.phase === 'CRAFTING_MATERIALIZE') {
            // Shulker Box assembly animation: upper shell descends and twists smoothly into lower teeth
            const p = THREE.MathUtils.clamp((director.craftProgress - 0.7) / 0.3, 0, 1);
            const settle = 1 - Math.pow(1 - p, 3);
            m.shulkerLidPivot.position.y = (1 - settle) * 0.38;
            m.shulkerLidPivot.rotation.y = (1 - settle) * 1.65;
          } else if (director.isInspecting || director.inspectBlend > 0.05) {
            // Reactive shulker opening & closing cycle during 360° item inspection
            const pointerDist = Math.min(1, Math.hypot(pointerNdc.x, pointerNdc.y));
            const pointerOpenBoost = (1 - pointerDist) * 0.25;
            const cycle = 0.5 - 0.5 * Math.cos(elapsed * 1.55);
            const openAmt = Math.min(
              1,
              (cycle * 0.85 + pointerOpenBoost) * director.inspectBlend,
            );
            m.shulkerLidPivot.position.y = openAmt * 0.23;
            m.shulkerLidPivot.rotation.y = openAmt * 1.42;
          } else if (director.phase === 'CRAFTED') {
            // Subtle post-craft breather showing authentic shulker lid articulation
            const breath = Math.max(0, Math.sin(elapsed * 1.35)) * 0.16;
            m.shulkerLidPivot.position.y = breath * 0.22;
            m.shulkerLidPivot.rotation.y = breath * 1.15;
          } else {
            m.shulkerLidPivot.position.y = THREE.MathUtils.lerp(
              m.shulkerLidPivot.position.y,
              0,
              0.12,
            );
            m.shulkerLidPivot.rotation.y = THREE.MathUtils.lerp(
              m.shulkerLidPivot.rotation.y,
              0,
              0.12,
            );
          }
        }
      });

      outputWorldRef.current.set(x, y, z);
    }

    // Seed particles lazily on switch-burst if needed & animate GPU pixel fragments
    if (director.phase === 'CRAFTING_CONVERGE') {
      const p = (director.craftProgress - 0.28) / 0.42;
      particleCloud.update(
        'converge',
        p,
        elapsed,
        profile,
        forgeCenterRef.current,
        outputWorldRef.current,
      );
    } else if (director.phase === 'CRAFTING_MATERIALIZE') {
      const p = (director.craftProgress - 0.7) / 0.3;
      particleCloud.update(
        'materialize',
        p,
        elapsed,
        profile,
        forgeCenterRef.current,
        outputWorldRef.current,
      );
    } else {
      particleCloud.update(
        'hidden',
        0,
        elapsed,
        profile,
        forgeCenterRef.current,
        outputWorldRef.current,
      );
    }

    // Accent Light follows pointer & intensifies over hovered slots / active forge
    if (accentLightRef.current) {
      accentLightRef.current.color.lerp(new THREE.Color(profile.primaryHex), 0.08);
      accentLightRef.current.position.lerp(
        SCRATCH_V1.set(
          pointerNdc.x * 1.6,
          1.35 + pointerNdc.y * 0.75,
          2.2,
        ),
        0.1,
      );
      const isForging =
        director.phase === 'CRAFTING_CONVERGE' ||
        director.phase === 'CRAFTING_MATERIALIZE';
      accentLightRef.current.intensity = THREE.MathUtils.lerp(
        accentLightRef.current.intensity,
        isForging ? 2.6 : director.hoveredSlot !== null ? 1.9 : 1.15,
        0.1,
      );
    }

    // Restrained purple rim accent + directional camera framing when NOT inspecting
    if (!director.isInspecting) {
      const targetCamX = pointerNdc.x * 0.22;
      const baseCamZ = isMobile ? 4.45 : 3.72;
      const craftZoom =
        director.phase === 'CRAFTING_LIFT' ||
        director.phase === 'CRAFTING_CONVERGE' ||
        director.phase === 'CRAFTING_MATERIALIZE'
          ? -0.34
          : 0;
      const arriveCamZ = THREE.MathUtils.lerp(5.1, baseCamZ, gridPop);

      SCRATCH_CAM.set(
        targetCamX,
        (isMobile ? 0.58 : 0.66) + pointerNdc.y * 0.14,
        arriveCamZ + craftZoom,
      );
      SCRATCH_LOOK.set(isMobile ? 0 : 0.16, isMobile ? 0.14 : 0.12, 0);

      if (director.reducedMotion) {
        camera.position.copy(SCRATCH_CAM);
      } else {
        camera.position.lerp(SCRATCH_CAM, 1 - Math.exp(-5.5 * delta));
      }
      camera.lookAt(SCRATCH_LOOK);
    }
  });

  return (
    <>
      <color attach="background" args={['#000000']} />

      <StudioEnvironment />

      <ambientLight intensity={0.44} color="#E4E2F0" />
      <directionalLight
        ref={keyLightRef}
        position={[3.6, 5.2, 4.4]}
        intensity={1.95}
        color="#FFF9EE"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
      />
      <directionalLight
        position={[-4.2, 2.2, 2.4]}
        intensity={0.75}
        color="#C4D4F8"
      />
      <directionalLight
        ref={rimLightRef}
        position={[0.4, 2.8, -4.5]}
        intensity={1.35}
        color="#8429E8"
      />
      <pointLight
        ref={accentLightRef}
        position={[0, 1.35, 2.2]}
        intensity={1.15}
        distance={8}
        decay={1.8}
        color={recipe.accentHex}
      />

      {/* Interactive Crafting Table & Floating 3x3 Spatial Ingredient Matrix */}
      <group
        ref={tableRigRef}
        onClick={(e) => {
          e.stopPropagation();
          director.selectedSlot = null;
          onSelectSlot(null);
        }}
      >
        <group ref={tableHolderRef} />

        {/* Subtle spatial grid anchors over the 3x3 table face */}
        {slotDiff.activeItems.map((slotItem) => (
          <ReactiveSlotItem
            key={`${slotItem.slotIndex}:${slotItem.itemId}`}
            item={slotItem}
            recipe={recipe}
            director={director}
            selected={selectedSlot === slotItem.slotIndex}
            onHoverSlot={onHoverSlot}
            onSelectSlot={onSelectSlot}
            samplesOutRef={slotSamplesRef}
          />
        ))}
      </group>

      {/* Dedicated Crafted 3D Output Display + Inspection Centerpiece */}
      <group ref={outputRigRef}>
        <group ref={outputHolderRef} />
      </group>

      {/* Texture-Sampled GPU Pixel Fragment Cloud */}
      <group ref={particleStageRef} />

      <ContactShadows
        position={[0, -0.92, 0]}
        opacity={0.42}
        scale={7.5}
        blur={2.4}
        far={2.2}
        color="#12091E"
      />

      <OrbitControls
        ref={orbitRef}
        enabled={director.isInspecting}
        enablePan={false}
        enableDamping
        dampingFactor={0.07}
        minDistance={1.15}
        maxDistance={4.4}
      />
    </>
  );
};

export const RecipesStage3D: React.FC<RecipesStage3DProps> = (props) => {
  const { capabilities, profile } = usePerformance();
  const [contextLost, setContextLost] = useState(false);

  const dpr = useMemo(() => {
    if (capabilities.isSoftwareGl) return 1;
    return Math.min(2, profile.dpr);
  }, [capabilities.isSoftwareGl, profile.dpr]);

  if (contextLost) {
    return null;
  }

  return (
    <WebGLErrorBoundary fallback={null}>
      <Canvas
        shadows={!capabilities.isSoftwareGl && profile.shadows}
        dpr={dpr}
        camera={{ fov: 38, near: 0.1, far: 40, position: [0, 0.7, 3.8] }}
        gl={{
          antialias: !capabilities.isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: profile.toneMappingExposure,
        }}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          dom.addEventListener(
            'webglcontextlost',
            (e) => {
              e.preventDefault();
              setContextLost(true);
              props.onWebGLFallback();
            },
            false,
          );
        }}
        onPointerMissed={() => {
          props.director.selectedSlot = null;
          props.onSelectSlot(null);
        }}
        style={{ background: '#000000' }}
      >
        <RecipesSceneContent {...props} />
        <ThreeRealmsPostProcessing
          profile={profile}
          isSoftwareGl={capabilities.isSoftwareGl}
        />
      </Canvas>
    </WebGLErrorBoundary>
  );
};
