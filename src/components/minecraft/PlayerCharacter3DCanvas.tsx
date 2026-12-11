import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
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
import type {
  StageCameraPreset,
  StageLightingPreset,
} from '../leaderboards/DominionStage3D';

export interface PlayerCharacter3DHandle {
  captureScreenshot: (filename: string) => boolean;
  resetCamera: () => void;
}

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

function resolveProfileLighting(accentHex: string, preset: StageLightingPreset) {
  if (preset === 'noir') {
    return { key: '#F8FAFC', fill: '#64748B', rim: '#E2E8F0', rimIntensity: 2.2 };
  }
  if (preset === 'monarch') {
    return { key: '#FFFBEB', fill: '#DCE4F0', rim: '#F2BC45', rimIntensity: 2.9 };
  }
  if (preset === 'cryo') {
    return { key: '#F0F9FF', fill: '#93C5FD', rim: '#60A5FA', rimIntensity: 2.8 };
  }
  return { key: '#F8FAFC', fill: '#CBD5E1', rim: accentHex, rimIntensity: 2.5 };
}

interface PlayerCharacterSceneProps {
  skin: PlayerSkinContract;
  pose: CharacterPoseMode;
  accentHex: string;
  interactiveOrbit: boolean;
  enableZoom: boolean;
  outerLayersVisible: boolean;
  cameraPreset: StageCameraPreset;
  lightingPreset: StageLightingPreset;
  zoomFactor: number;
  reducedMotion: boolean;
  resetSignal: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  captureCallbackRef: React.MutableRefObject<((filename: string) => boolean) | null>;
  onMovedChange: (moved: boolean) => void;
}

const PlayerCharacterScene: React.FC<PlayerCharacterSceneProps> = ({
  skin,
  pose,
  accentHex,
  interactiveOrbit,
  enableZoom,
  outerLayersVisible,
  cameraPreset,
  lightingPreset,
  zoomFactor,
  reducedMotion,
  resetSignal,
  pointerRef,
  captureCallbackRef,
  onMovedChange,
}) => {
  const { gl, scene, camera } = useThree();
  const mountRef = useRef<THREE.Group>(null);
  const rigRef = useRef<MinecraftSkinRigHandle | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const movedReportedRef = useRef(false);

  const contactShadowTex = useMemo(() => createProfileContactShadowTexture(), []);
  useEffect(() => () => contactShadowTex.dispose(), [contactShadowTex]);

  useEffect(() => {
    captureCallbackRef.current = (filename: string) => {
      try {
        gl.render(scene, camera);
        const src = gl.domElement;
        const out = document.createElement('canvas');
        out.width = src.width;
        out.height = src.height;
        const ctx = out.getContext('2d');
        if (!ctx) return false;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(src, 0, 0);
        const link = document.createElement('a');
        link.href = out.toDataURL('image/png');
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return true;
      } catch {
        return false;
      }
    };
    return () => {
      captureCallbackRef.current = null;
    };
  }, [gl, scene, camera, captureCallbackRef]);

  useEffect(() => {
    if (resetSignal > 0 && controlsRef.current) {
      controlsRef.current.reset();
      movedReportedRef.current = false;
      onMovedChange(false);
    }
  }, [resetSignal, onMovedChange]);

  // Apply preset camera viewpoints cleanly onto OrbitControls & camera
  useEffect(() => {
    const invZoom = 1 / THREE.MathUtils.clamp(zoomFactor, 0.55, 1.7);
    let pos: [number, number, number] = [0.35, 0.24, 3.35 * invZoom];
    let target: [number, number, number] = [0, 0, 0];

    if (cameraPreset === 'closeup') {
      pos = [0.16, 0.56, 1.85 * invZoom];
      target = [0, 0.48, 0];
    } else if (cameraPreset === 'full') {
      pos = [0.24, 0.14, 3.95 * invZoom];
      target = [0, -0.05, 0];
    } else if (cameraPreset === 'back') {
      pos = [-0.24, 0.26, -3.35 * invZoom];
      target = [0, 0, 0];
    } else if (cameraPreset === 'overview') {
      pos = [1.4, 1.25, 3.65 * invZoom];
      target = [0, 0, 0];
    }

    camera.position.set(pos[0], pos[1], pos[2]);
    if (controlsRef.current) {
      controlsRef.current.target.set(target[0], target[1], target[2]);
      controlsRef.current.update();
    } else {
      camera.lookAt(target[0], target[1], target[2]);
    }
  }, [cameraPreset, zoomFactor, camera]);

  useEffect(() => {
    const rig = createMinecraftSkinRig({
      skin,
      blockUnit: 0.9,
      initialPose: pose,
    });
    rig.setOuterLayersVisible(outerLayersVisible);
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

  useEffect(() => {
    rigRef.current?.setOuterLayersVisible(outerLayersVisible);
  }, [outerLayersVisible]);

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

  const light = useMemo(
    () => resolveProfileLighting(accentHex, lightingPreset),
    [accentHex, lightingPreset],
  );

  return (
    <>
      <StudioEnvironment />
      <hemisphereLight args={['#D8DCE8', '#040407', 0.45]} />
      <directionalLight
        position={[2.2, 3.8, 3.4]}
        intensity={2.05}
        color={light.key}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-2.2, 1.6, 1.8]} intensity={0.5} color={light.fill} />
      <pointLight
        position={[-1.9, 1.8, -1.7]}
        intensity={light.rimIntensity}
        distance={8}
        decay={2}
        color={light.rim}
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
        <meshBasicMaterial color={light.rim} transparent opacity={0.24} />
      </mesh>

      {interactiveOrbit && (
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableZoom={enableZoom}
          minDistance={1.55}
          maxDistance={6.2}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={Math.PI * 0.22}
          maxPolarAngle={Math.PI * 0.65}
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
  enableZoom?: boolean;
  outerLayersVisible?: boolean;
  cameraPreset?: StageCameraPreset;
  lightingPreset?: StageLightingPreset;
  zoomFactor?: number;
  className?: string;
  heightClassName?: string;
}

export const PlayerCharacter3DCanvas = forwardRef<
  PlayerCharacter3DHandle,
  PlayerCharacter3DCanvasProps
>(function PlayerCharacter3DCanvas(
  {
    skin,
    pose = 'standing_idle',
    accentHex = '#8429E8',
    interactiveOrbit = true,
    enableZoom = true,
    outerLayersVisible = true,
    cameraPreset = 'hero',
    lightingPreset = 'category',
    zoomFactor = 1,
    className = '',
    heightClassName = 'h-[340px] sm:h-[380px]',
  },
  ref,
) {
  const { capabilities, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);
  const [moved, setMoved] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const captureCallbackRef = useRef<((filename: string) => boolean) | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      captureScreenshot: (filename: string) =>
        captureCallbackRef.current ? captureCallbackRef.current(filename) : false,
      resetCamera: () => setResetSignal((n) => n + 1),
    }),
    [],
  );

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
      className={`relative w-full overflow-hidden bg-transparent ${heightClassName} ${className}`}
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
            alpha: true,
            antialias: !capabilities.isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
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
            enableZoom={enableZoom}
            outerLayersVisible={outerLayersVisible}
            cameraPreset={cameraPreset}
            lightingPreset={lightingPreset}
            zoomFactor={zoomFactor}
            reducedMotion={capabilities.reducedMotion}
            resetSignal={resetSignal}
            pointerRef={pointerRef}
            captureCallbackRef={captureCallbackRef}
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
});
