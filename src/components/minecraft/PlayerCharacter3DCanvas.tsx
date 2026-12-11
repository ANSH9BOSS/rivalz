import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PlayerSkinContract } from '../../types/rivalzCore';
import {
  createMinecraftSkinRig,
  type CharacterPoseMode,
  type MinecraftSkinRigHandle,
} from '../../engine/minecraft/MinecraftSkinEngine';
import { MinecraftHeadAvatar } from './MinecraftHeadAvatar';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { attachWebGLContextSafety } from '../../engine/rendering/webglContextSafety';
import { usePerformance } from '../../engine/performance/PerformanceContext';

function createProfileContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface PlayerCharacterSceneProps {
  skin: PlayerSkinContract;
  pose: CharacterPoseMode;
  accentHex: string;
  interactiveOrbit: boolean;
  reducedMotion: boolean;
  resetSignal: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  onMovedChange: (moved: boolean) => void;
}

const PlayerCharacterScene: React.FC<PlayerCharacterSceneProps> = ({
  skin,
  pose,
  accentHex,
  interactiveOrbit,
  reducedMotion,
  resetSignal,
  pointerRef,
  onMovedChange,
}) => {
  const mountRef = useRef<THREE.Group>(null);
  const rigRef = useRef<MinecraftSkinRigHandle | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const movedReportedRef = useRef(false);

  const contactShadowTex = useMemo(() => createProfileContactShadowTexture(), []);
  useEffect(() => () => contactShadowTex.dispose(), [contactShadowTex]);

  useEffect(() => {
    if (resetSignal > 0 && controlsRef.current) {
      controlsRef.current.reset();
      movedReportedRef.current = false;
      onMovedChange(false);
    }
  }, [resetSignal, onMovedChange]);

  useEffect(() => {
    const rig = createMinecraftSkinRig({
      skin,
      blockUnit: 0.9,
      initialPose: pose,
    });
    rigRef.current = rig;
    const mount = mountRef.current;
    mount?.add(rig.root);

    return () => {
      mount?.remove(rig.root);
      rig.dispose();
      rigRef.current = null;
    };
    // Recreate cleanly when model variant changes; texture swaps via setSkin below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skin.model]);

  useEffect(() => {
    rigRef.current?.setSkin(skin);
  }, [skin]);

  useFrame((state, delta) => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.updateAnimation({
      elapsedSec: reducedMotion ? 0 : state.clock.elapsedTime,
      dt: delta,
      pose,
      pointerX: reducedMotion ? 0 : pointerRef.current.x,
      pointerY: reducedMotion ? 0 : pointerRef.current.y,
    });
  });

  return (
    <>
      <color attach="background" args={['#000000']} />
      <StudioEnvironment />
      <hemisphereLight args={['#D8DCE8', '#040407', 0.45]} />
      <directionalLight
        position={[2.2, 3.8, 3.4]}
        intensity={2.0}
        color="#F8FAFC"
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-2.2, 1.6, 1.8]} intensity={0.48} color="#CBD5E1" />
      <pointLight
        position={[-1.9, 1.8, -1.7]}
        intensity={2.4}
        distance={8}
        decay={2}
        color={accentHex}
      />

      {/* Character soles sit flush on plinth top at y = -0.92 */}
      <group ref={mountRef} position={[0, -0.92, 0]} rotation={[0, 0.14, 0]} />

      {/* Grounded radial contact shadow */}
      <mesh position={[0, -0.918, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.28, 1.28]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} />
      </mesh>

      {/* Matte minimal dark octagonal plinth (top at y = -0.92) */}
      <mesh position={[0, -0.96, 0]} receiveShadow>
        <cylinderGeometry args={[0.82, 0.92, 0.08, 8]} />
        <meshStandardMaterial
          color="#0B0A0F"
          roughness={0.78}
          metalness={0.22}
          envMapIntensity={0.45}
        />
      </mesh>
      <mesh position={[0, -0.919, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.79, 0.815, 8]} />
        <meshBasicMaterial color={accentHex} transparent opacity={0.24} />
      </mesh>

      {interactiveOrbit && (
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableZoom={false}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={Math.PI * 0.28}
          maxPolarAngle={Math.PI * 0.62}
          onChange={() => {
            if (!movedReportedRef.current) {
              movedReportedRef.current = true;
              onMovedChange(true);
            }
          }}
        />
      )}
    </>
  );
};

interface PlayerCharacter3DCanvasProps {
  skin: PlayerSkinContract;
  pose?: CharacterPoseMode;
  accentHex?: string;
  interactiveOrbit?: boolean;
  className?: string;
  heightClassName?: string;
}

export const PlayerCharacter3DCanvas: React.FC<PlayerCharacter3DCanvasProps> = ({
  skin,
  pose = 'standing_idle',
  accentHex = '#8429E8',
  interactiveOrbit = true,
  className = '',
  heightClassName = 'h-[340px] sm:h-[380px]',
}) => {
  const { capabilities, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);
  const [moved, setMoved] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const pointerRef = useRef({ x: 0, y: 0 });

  const fallbackBadge = useMemo(
    () => (
      <div
        className={`flex w-full flex-col items-center justify-center bg-[#000000] ${heightClassName}`}
      >
        <MinecraftHeadAvatar skin={skin} size={72} />
        <span className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-[#8E8B98]">
          {skin.username}
        </span>
      </div>
    ),
    [heightClassName, skin],
  );

  if (!capabilities.webglSupported || contextLost) {
    return <div className={className}>{fallbackBadge}</div>;
  }

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#000000] ${heightClassName} ${className}`}
      onDoubleClick={() => setResetSignal((n) => n + 1)}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        }
      }}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
    >
      <WebGLErrorBoundary fallback={fallbackBadge}>
        <Canvas
          shadows
          dpr={
            capabilities.isSoftwareGl
              ? 1
              : capabilities.isMobileViewport
                ? [1, 1.35]
                : [1, 1.75]
          }
          frameloop={isPageVisible ? 'always' : 'never'}
          camera={{ fov: 34, near: 0.1, far: 30, position: [0.35, 0.24, 3.35] }}
          gl={{
            alpha: false,
            antialias: !capabilities.isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onCreated={({ gl }) => {
            attachWebGLContextSafety(
              gl.domElement,
              () => setContextLost(true),
              () => setContextLost(false),
            );
          }}
        >
          <PlayerCharacterScene
            skin={skin}
            pose={pose}
            accentHex={accentHex}
            interactiveOrbit={interactiveOrbit}
            reducedMotion={capabilities.reducedMotion}
            resetSignal={resetSignal}
            pointerRef={pointerRef}
            onMovedChange={setMoved}
          />
        </Canvas>
      </WebGLErrorBoundary>

      {!skin.hasSyncedSkin && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 bg-[#000000]/80 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#8E8B98]">
          Default {skin.model === 'alex' ? 'Slim' : 'Classic'} rig · Skin not yet synced
        </div>
      )}

      {interactiveOrbit && moved && (
        <button
          type="button"
          onClick={() => setResetSignal((n) => n + 1)}
          className="absolute right-3 bottom-3 z-10 inline-flex items-center gap-1.5 bg-[#000000]/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] transition-colors hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      )}
    </div>
  );
};
