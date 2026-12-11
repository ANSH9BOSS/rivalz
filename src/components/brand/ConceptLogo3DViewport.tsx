import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONCEPT_LOGO_ASSETS } from '../../data/corruptionRegistry';
import {
  createConceptLogo3D,
  type ConceptLogo3DHandle,
} from '../../engine/branding/ConceptLogo3DEngine';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import type { ConceptId } from '../../types/brand';
import { ConceptMark } from './ConceptMark';

interface DragOrientation {
  dragging: boolean;
  lastX: number;
  lastY: number;
  targetYaw: number;
  targetPitch: number;
}

const ConceptSculptureMesh: React.FC<{
  conceptId: ConceptId;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  dragRef: React.MutableRefObject<DragOrientation>;
  reducedMotion: boolean;
}> = ({ conceptId, pointerRef, dragRef, reducedMotion }) => {
  const holderRef = useRef<THREE.Group>(null);
  const handleRef = useRef<ConceptLogo3DHandle | null>(null);
  const entranceRef = useRef(reducedMotion ? 1 : 0);

  useEffect(() => {
    let alive = true;
    entranceRef.current = reducedMotion ? 1 : 0;

    void createConceptLogo3D(conceptId, 1.92).then((handle) => {
      if (!alive) {
        handle.dispose();
        return;
      }
      handleRef.current?.dispose();
      handleRef.current = handle;
      if (holderRef.current) {
        holderRef.current.clear();
        holderRef.current.add(handle.group);
      }
    });

    return () => {
      alive = false;
      if (holderRef.current) holderRef.current.clear();
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, [conceptId, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const holder = holderRef.current;
    if (!holder) return;

    if (!reducedMotion) {
      entranceRef.current = THREE.MathUtils.damp(entranceRef.current, 1, 5.2, dt);
    }

    if (!dragRef.current.dragging) {
      dragRef.current.targetYaw = THREE.MathUtils.damp(
        dragRef.current.targetYaw,
        0,
        3.2,
        dt,
      );
      dragRef.current.targetPitch = THREE.MathUtils.damp(
        dragRef.current.targetPitch,
        0,
        3.2,
        dt,
      );
    }

    const idleYaw = reducedMotion ? 0 : Math.sin(clock.elapsedTime * 0.72) * 0.14;
    const goalYaw =
      dragRef.current.targetYaw + pointerRef.current.x * 0.24 + idleYaw;
    const goalPitch =
      dragRef.current.targetPitch - pointerRef.current.y * 0.16;

    holder.rotation.y = THREE.MathUtils.damp(holder.rotation.y, goalYaw, 7.5, dt);
    holder.rotation.x = THREE.MathUtils.damp(holder.rotation.x, goalPitch, 7.5, dt);

    const easeScale = THREE.MathUtils.lerp(0.82, 1, entranceRef.current);
    holder.scale.setScalar(easeScale);
    holder.position.y = reducedMotion
      ? 0
      : Math.sin(clock.elapsedTime * 1.15) * 0.045;
  });

  const accentHex = CONCEPT_LOGO_ASSETS[conceptId].palette.accent;

  return (
    <>
      <color attach="background" args={['#050507']} />
      <StudioEnvironment />
      <ambientLight intensity={0.45} />
      <directionalLight position={[3.2, 4.4, 5.0]} intensity={2.05} color="#F7F8FC" />
      <directionalLight position={[-3.6, 1.8, 3.4]} intensity={0.95} color="#DDE3F0" />
      <spotLight
        position={[0, 2.8, -4.4]}
        intensity={5.4}
        angle={0.78}
        penumbra={0.85}
        color={accentHex}
      />
      <group ref={holderRef} />
    </>
  );
};

export const ConceptLogo3DViewport: React.FC<{
  conceptId: ConceptId;
  className?: string;
}> = ({ conceptId, className = '' }) => {
  const { capabilities, profile, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);
  const [dragging, setDragging] = useState(false);
  const pointerRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef<DragOrientation>({
    dragging: false,
    lastX: 0,
    lastY: 0,
    targetYaw: 0,
    targetPitch: 0,
  });

  const spec = CONCEPT_LOGO_ASSETS[conceptId];

  if (!capabilities.webglSupported || contextLost) {
    return (
      <div
        className={`relative flex items-center justify-center bg-[#050507] border border-white/[0.08] aspect-square ${className}`}
      >
        <ConceptMark id={conceptId} sizeClassName="w-36 h-36" />
      </div>
    );
  }

  return (
    <WebGLErrorBoundary
      fallback={
        <div
          className={`relative flex items-center justify-center bg-[#050507] border border-white/[0.08] aspect-square ${className}`}
        >
          <ConceptMark id={conceptId} sizeClassName="w-36 h-36" />
        </div>
      }
    >
      <div
        className={`relative bg-[#050507] border border-white/[0.08] overflow-hidden select-none touch-pan-y ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        } ${className}`}
        role="region"
        aria-label={`Interactive 3D ${spec.title} logo`}
        onPointerDown={(e) => {
          dragRef.current.dragging = true;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
          setDragging(true);
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pointerRef.current.x = THREE.MathUtils.clamp(
            ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
            -1,
            1,
          );
          pointerRef.current.y = THREE.MathUtils.clamp(
            -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
            -1,
            1,
          );
          if (!dragRef.current.dragging) return;
          const dx = e.clientX - dragRef.current.lastX;
          const dy = e.clientY - dragRef.current.lastY;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
          dragRef.current.targetYaw = THREE.MathUtils.clamp(
            dragRef.current.targetYaw + dx * 0.012,
            -0.95,
            0.95,
          );
          dragRef.current.targetPitch = THREE.MathUtils.clamp(
            dragRef.current.targetPitch + dy * 0.008,
            -0.5,
            0.5,
          );
        }}
        onPointerUp={() => {
          dragRef.current.dragging = false;
          setDragging(false);
        }}
        onPointerLeave={() => {
          dragRef.current.dragging = false;
          pointerRef.current.x = 0;
          pointerRef.current.y = 0;
          setDragging(false);
        }}
        onPointerCancel={() => {
          dragRef.current.dragging = false;
          setDragging(false);
        }}
      >
        <Canvas
          dpr={Math.min(profile.dpr, 2)}
          frameloop={isPageVisible ? 'always' : 'never'}
          camera={{ position: [0, 0, 4.15], fov: 36, near: 0.1, far: 25 }}
          gl={{
            antialias: profile.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.06,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          onCreated={({ gl }) => {
            gl.setClearColor('#050507', 1);
            gl.domElement.addEventListener('webglcontextlost', (ev) => {
              ev.preventDefault();
              setContextLost(true);
            });
            gl.domElement.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <ConceptSculptureMesh
            conceptId={conceptId}
            pointerRef={pointerRef}
            dragRef={dragRef}
            reducedMotion={capabilities.reducedMotion}
          />
        </Canvas>

        <div className="pointer-events-none absolute bottom-3 inset-x-4 flex items-center justify-between text-[10px] font-mono-tech uppercase tracking-[0.16em] text-[#7D7987]">
          <span>Drag to inspect 3D mark</span>
          <span style={{ color: spec.palette.accent }}>{spec.title}</span>
        </div>
      </div>
    </WebGLErrorBoundary>
  );
};
