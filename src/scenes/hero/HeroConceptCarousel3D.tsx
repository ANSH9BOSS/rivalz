import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createConceptLogo3D,
  type ConceptLogo3DHandle,
} from '../../engine/branding/ConceptLogo3DEngine';
import { interactionBus } from '../../engine/interaction/InteractionDirector';
import type { ConceptId } from '../../types/brand';
import type { HeroTimelineState } from './heroTimelineConfig';

export const HERO_CONCEPT_ORDER: ConceptId[] = ['corrupted', 'ranked', 'weapons'];

export const HERO_CONCEPT_LIGHTING: Record<
  ConceptId,
  { accent: string; secondary: string; glow: string; pixelId: string }
> = {
  corrupted: {
    accent: '#9D4EDD',
    secondary: '#32125C',
    glow: '#C77DFF',
    pixelId: 'rivalz:corruption/ender',
  },
  ranked: {
    accent: '#E2E6EF',
    secondary: '#363C4A',
    glow: '#FFFFFF',
    pixelId: 'minecraft:diamond_chestplate',
  },
  weapons: {
    accent: '#E0A45B',
    secondary: '#4A361E',
    glow: '#F2C382',
    pixelId: 'minecraft:mace',
  },
};

function circularDelta3(idx: number, floatPos: number): number {
  let d = (((idx - floatPos) % 3) + 3) % 3;
  if (d > 1.5) d -= 3;
  return d;
}

interface HeroConceptCarousel3DProps {
  timelineStateRef: React.MutableRefObject<HeroTimelineState>;
  activeConceptIndex: number;
  conceptFloatRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  isMobileViewport: boolean;
  reducedMotion: boolean;
  onSelectConcept: (index: number) => void;
  onOpenActiveConcept?: (id: ConceptId) => void;
}

export const HeroConceptCarousel3D: React.FC<HeroConceptCarousel3DProps> = ({
  timelineStateRef,
  activeConceptIndex,
  conceptFloatRef,
  pointerRef,
  isMobileViewport,
  reducedMotion,
  onSelectConcept,
  onOpenActiveConcept,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const slotRefs = useRef<Array<THREE.Group | null>>([]);
  const mountRefs = useRef<Array<THREE.Group | null>>([]);
  const sculptureHandlesRef = useRef<Array<ConceptLogo3DHandle | null>>([
    null,
    null,
    null,
  ]);
  const hoveredIndexRef = useRef<number | null>(null);

  // Build and cache authentic extruded 3D sculptures for all three concepts once
  useEffect(() => {
    let alive = true;
    const builtHandles: ConceptLogo3DHandle[] = [];

    HERO_CONCEPT_ORDER.forEach((id, idx) => {
      void createConceptLogo3D(id, 2.28).then((handle) => {
        if (!alive) {
          handle.dispose();
          return;
        }
        builtHandles.push(handle);
        sculptureHandlesRef.current[idx] = handle;
        const mount = mountRefs.current[idx];
        if (mount) {
          mount.clear();
          mount.add(handle.group);
        }
      });
    });

    return () => {
      alive = false;
      interactionBus.clearTransientIfSource('hero-concept-sculpture');
      mountRefs.current.forEach((m) => m?.clear());
      sculptureHandlesRef.current = [null, null, null];
      builtHandles.forEach((h) => h.dispose());
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const st = timelineStateRef.current;

    const vis = st.conceptsOpacity;
    if (rootRef.current) {
      rootRef.current.visible = vis > 0.01;
      if (!rootRef.current.visible) return;
      // Enter smoothly from back depth and recede smoothly into back depth on scroll
      const zEnter = (1 - st.conceptsEnterProgress) * -4.2;
      const zExit = st.conceptsExitProgress * -5.0;
      rootRef.current.position.z = zEnter + zExit;
    }

    if (reducedMotion) {
      conceptFloatRef.current = activeConceptIndex;
    } else {
      const target = activeConceptIndex;
      const diff = circularDelta3(target, conceptFloatRef.current);
      conceptFloatRef.current += diff * (1 - Math.exp(-7.5 * dt));
    }

    for (let i = 0; i < HERO_CONCEPT_ORDER.length; i++) {
      const grp = slotRefs.current[i];
      const handle = sculptureHandlesRef.current[i];
      if (!grp) continue;

      const d = circularDelta3(i, conceptFloatRef.current);
      const absD = Math.abs(d);
      const isFront = Math.max(0, 1 - absD * 1.15);

      const anchorX = isMobileViewport ? 0 : 1.55;
      const spreadX = isMobileViewport ? 1.85 : 2.55;
      const baseY = isMobileViewport ? 0.62 : 0.06;

      const targetX = anchorX + d * spreadX;
      const targetZ = -absD * (isMobileViewport ? 2.5 : 2.85) + isFront * 0.55;
      const targetY =
        baseY -
        absD * 0.22 +
        (reducedMotion ? 0 : Math.sin(t * 1.15 + i * 1.7) * 0.05 * isFront);

      const hoverBoost = hoveredIndexRef.current === i && isFront > 0.5 ? 1.07 : 1;
      const targetScale =
        (isMobileViewport ? 0.72 : 1.04) *
        (0.52 + 0.5 * isFront) *
        (0.68 + 0.32 * vis) *
        hoverBoost;

      grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, dt * 8);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 8);
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, dt * 8);
      grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, targetScale, dt * 8));

      const hoverTiltY = isFront * pointerRef.current.x * 0.24;
      const hoverTiltX = isFront * -pointerRef.current.y * 0.14;
      const idleSwivel = reducedMotion
        ? 0
        : isFront * Math.sin(t * 0.65 + i) * 0.09;

      grp.rotation.y = THREE.MathUtils.lerp(
        grp.rotation.y,
        -d * 0.48 + hoverTiltY + idleSwivel,
        dt * 7,
      );
      grp.rotation.x = THREE.MathUtils.lerp(grp.rotation.x, hoverTiltX, dt * 7);

      if (handle) {
        const slotOpacity = vis * (0.28 + 0.72 * isFront);
        handle.setOpacity(slotOpacity);
        handle.setHoverIntensity(
          hoveredIndexRef.current === i ? 1 : isFront * 0.35,
        );
      }
    }
  });

  return (
    <group ref={rootRef} name="HeroConceptCarousel3D" visible={false}>
      {HERO_CONCEPT_ORDER.map((id, idx) => {
        const cfg = HERO_CONCEPT_LIGHTING[id];
        return (
          <group
            key={id}
            ref={(el) => {
              slotRefs.current[idx] = el;
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              hoveredIndexRef.current = idx;
              interactionBus.setTransientInteraction({
                mode: 'logo-interaction',
                accentHex: cfg.accent,
                label:
                  idx === activeConceptIndex ? 'Explore' : undefined,
                source: 'hero-concept-sculpture',
              });
            }}
            onPointerOut={() => {
              if (hoveredIndexRef.current === idx) {
                hoveredIndexRef.current = null;
              }
              interactionBus.clearTransientIfSource('hero-concept-sculpture');
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (idx === activeConceptIndex && onOpenActiveConcept) {
                onOpenActiveConcept(id);
              } else {
                onSelectConcept(idx);
              }
            }}
          >
            <group
              ref={(el) => {
                mountRefs.current[idx] = el;
              }}
            />
          </group>
        );
      })}
    </group>
  );
};
