import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CORRUPTION_ENTRIES, type WattLevel } from '../../../data/corruptionRegistry';
import type { PowerDemoCategory } from '../../../data/corruptionPowersV7';
import { CorruptionSceneDirector } from '../../../engine/corruptions/CorruptionSceneDirector';
import type { SimulationUiSnapshot } from '../../../engine/corruptions/v7/CorruptionAbilitySimulationEngine';
import type { InteractiveHitRole } from '../../../engine/corruptions/ReactiveEnvironmentController';
import { StudioEnvironment } from '../../../engine/rendering/StudioEnvironment';
import { attachWebGLContextSafety } from '../../../engine/rendering/webglContextSafety';
import { WebGLErrorBoundary } from '../../../engine/rendering/WebGLCanvasHost';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';

export interface DemoCommandSignal {
  seq: number;
  action: 'activate' | 'replay' | 'reset' | 'return';
  category: PowerDemoCategory;
  playAudio: boolean;
}

export interface DemoStatusPayload {
  active: boolean;
  snapshot: SimulationUiSnapshot | null;
}

interface CorruptionV5CanvasProps {
  activeIndex: number;
  wattLevel: WattLevel;
  wattEventSeq: { seq: number; kind: 'kill' | 'death' | 'reset' | 'select' };
  demoCommand?: DemoCommandSignal;
  onDemoStatusChange?: (status: DemoStatusPayload) => void;
  isActive: boolean;
  inspectMode: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
  onClickCorruption?: () => void;
  onClickWattReactor?: () => void;
  onHoverRoleChange?: (role: InteractiveHitRole) => void;
}

const SelectiveBloomPipeline: React.FC<{
  enabled: boolean;
}> = ({ enabled }) => {
  const { gl, scene, camera, size } = useThree();
  const pipelineRef = useRef<{
    composer: EffectComposer;
    renderTarget: THREE.WebGLRenderTarget;
    bloomPass: UnrealBloomPass;
    outputPass: OutputPass;
  } | null>(null);

  useEffect(() => {
    if (!enabled) {
      if (pipelineRef.current) {
        pipelineRef.current.bloomPass.dispose();
        pipelineRef.current.outputPass.dispose();
        pipelineRef.current.composer.dispose();
        pipelineRef.current.renderTarget.dispose();
        pipelineRef.current = null;
      }
      return;
    }

    const dpr = Math.min(2, gl.getPixelRatio() || 1);
    const width = Math.max(1, Math.floor(size.width * dpr));
    const height = Math.max(1, Math.floor(size.height * dpr));

    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      samples: gl.capabilities.isWebGL2 ? 4 : 0,
    });

    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(1);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.22,
      0.36,
      0.88,
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    pipelineRef.current = { composer, renderTarget, bloomPass, outputPass };

    return () => {
      bloomPass.dispose();
      outputPass.dispose();
      composer.dispose();
      renderTarget.dispose();
      pipelineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, enabled, gl, scene]);

  useEffect(() => {
    const p = pipelineRef.current;
    if (!p || !enabled) return;
    const dpr = Math.min(2, gl.getPixelRatio() || 1);
    const width = Math.max(1, Math.floor(size.width * dpr));
    const height = Math.max(1, Math.floor(size.height * dpr));
    p.composer.setSize(width, height);
    p.bloomPass.resolution.set(
      Math.max(1, Math.floor(width / 2)),
      Math.max(1, Math.floor(height / 2)),
    );
  }, [enabled, gl, size.height, size.width]);

  useFrame(() => {
    if (enabled && pipelineRef.current) {
      pipelineRef.current.composer.render();
    }
  }, enabled ? 1 : 0);

  return null;
};

interface DirectorRigProps {
  activeIndex: number;
  wattLevel: WattLevel;
  wattEventSeq: { seq: number; kind: 'kill' | 'death' | 'reset' | 'select' };
  demoCommand?: DemoCommandSignal;
  onDemoStatusChange?: (status: DemoStatusPayload) => void;
  inspectMode: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
  onClickCorruption?: () => void;
  onClickWattReactor?: () => void;
  onHoverRoleChange?: (role: InteractiveHitRole) => void;
}

const CorruptionDirectorRig: React.FC<DirectorRigProps> = ({
  activeIndex,
  wattLevel,
  wattEventSeq,
  demoCommand,
  onDemoStatusChange,
  inspectMode,
  isMobile,
  reducedMotion,
  morphRef,
  onClickCorruption,
  onClickWattReactor,
  onHoverRoleChange,
}) => {
  const { camera, gl, scene } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const accentLightRef = useRef<THREE.PointLight>(null);
  const lastHoverRoleRef = useRef<InteractiveHitRole>(null);
  const lastDemoReportMsRef = useRef(0);
  const lastDemoActiveRef = useRef(false);
  const lastDemoTickRef = useRef(-1);

  const director = useMemo(
    () => new CorruptionSceneDirector(activeIndex, wattLevel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    scene.add(director.root);
    return () => {
      scene.remove(director.root);
      director.dispose();
    };
  }, [director, scene]);

  useEffect(() => {
    director.setCorruption(activeIndex, reducedMotion);
  }, [activeIndex, director, reducedMotion]);

  useEffect(() => {
    director.setWattLevel(wattLevel, wattEventSeq.kind);
  }, [director, wattEventSeq.kind, wattEventSeq.seq, wattLevel]);

  useEffect(() => {
    if (!demoCommand || demoCommand.seq === 0) return;
    if (demoCommand.action === 'activate') {
      director.startDemo(demoCommand.category, demoCommand.playAudio);
    } else if (demoCommand.action === 'replay') {
      director.replayDemo(demoCommand.playAudio);
    } else if (demoCommand.action === 'reset') {
      director.resetDemo();
    } else if (demoCommand.action === 'return') {
      director.returnToSculpture();
    }
    const active = director.isDemoActive();
    lastDemoActiveRef.current = active;
    onDemoStatusChange?.({
      active,
      snapshot: active ? director.getDemoSnapshot() : null,
    });
  }, [demoCommand, director, onDemoStatusChange]);

  useEffect(() => {
    const dom = gl.domElement;
    let downX = 0;
    let downY = 0;

    const handleMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      director.reactive.setPointerFromClient(e.clientX, e.clientY, rect);
    };

    const handleDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handleUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
      const rect = dom.getBoundingClientRect();
      director.reactive.setPointerFromClient(e.clientX, e.clientY, rect);
      director.reactive.pointerNdc.x = director.reactive.targetNdc.x;
      director.reactive.pointerNdc.y = director.reactive.targetNdc.y;
      const role = director.handleSceneClick(camera);
      if (role === 'watt-reactor') {
        onClickWattReactor?.();
      } else if (role === 'corruption-model') {
        onClickCorruption?.();
      }
    };

    const handleLeave = () => {
      director.reactive.clearPointer();
      if (lastHoverRoleRef.current !== null) {
        lastHoverRoleRef.current = null;
        onHoverRoleChange?.(null);
      }
    };

    dom.addEventListener('pointermove', handleMove, { passive: true });
    dom.addEventListener('pointerdown', handleDown, { passive: true });
    dom.addEventListener('pointerup', handleUp, { passive: true });
    dom.addEventListener('pointerleave', handleLeave, { passive: true });

    return () => {
      dom.removeEventListener('pointermove', handleMove);
      dom.removeEventListener('pointerdown', handleDown);
      dom.removeEventListener('pointerup', handleUp);
      dom.removeEventListener('pointerleave', handleLeave);
    };
  }, [
    camera,
    director,
    gl.domElement,
    onClickCorruption,
    onClickWattReactor,
    onHoverRoleChange,
  ]);

  useEffect(() => {
    if (inspectMode && controlsRef.current) {
      controlsRef.current.target.copy(director.inspectTarget);
      controlsRef.current.update();
    }
  }, [director.inspectTarget, inspectMode]);

  const activeEntry = CORRUPTION_ENTRIES[activeIndex] ?? CORRUPTION_ENTRIES[0];

  useFrame((state, delta) => {
    const exit = morphRef?.current.exit ?? 0;

    if (accentLightRef.current) {
      accentLightRef.current.color.set(activeEntry.decorativeVisual.accentHex);
      accentLightRef.current.position.set(
        director.reactive.pointerNdc.x * 1.8,
        0.6 + director.reactive.pointerNdc.y * 1.1,
        2.7,
      );
      accentLightRef.current.intensity =
        (1.5 + director.wattRuntime.normalizedEnergy * 1.1) * (1 - exit);
    }

    director.update({
      elapsed: state.clock.elapsedTime,
      dt: delta,
      camera: camera as THREE.PerspectiveCamera,
      inspectMode,
      isMobile,
      reducedMotion,
      chamberExit: exit,
    });

    const role = director.reactive.hoveredHit.role;
    if (role !== lastHoverRoleRef.current) {
      lastHoverRoleRef.current = role;
      onHoverRoleChange?.(role);
    }

    const active = director.isDemoActive();
    const nowMs = performance.now();
    if (
      active !== lastDemoActiveRef.current ||
      (active && nowMs - lastDemoReportMsRef.current > 120)
    ) {
      const snap = active ? director.getDemoSnapshot() : null;
      const tickNow = snap?.tick ?? -1;
      if (active !== lastDemoActiveRef.current || tickNow !== lastDemoTickRef.current) {
        lastDemoActiveRef.current = active;
        lastDemoTickRef.current = tickNow;
        lastDemoReportMsRef.current = nowMs;
        onDemoStatusChange?.({ active, snapshot: snap });
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#000000']} />
      <StudioEnvironment />
      <ambientLight intensity={0.44} color="#E2E0EC" />
      <directionalLight position={[3.6, 5.2, 5.8]} intensity={1.7} color="#FFFFFF" />
      <directionalLight position={[-4.2, -1.6, 3.2]} intensity={0.62} color="#A5B4FC" />
      <pointLight
        ref={accentLightRef}
        position={[0, 0.5, 2.7]}
        intensity={1.6}
        distance={9}
        decay={1.5}
      />

      {inspectMode && (
        <OrbitControls
          ref={controlsRef}
          makeDefault={false}
          enablePan={false}
          enableZoom
          minDistance={2.9}
          maxDistance={7.6}
          enableDamping
          dampingFactor={0.08}
          target={director.inspectTarget}
        />
      )}
    </>
  );
};

export const CorruptionV5Canvas: React.FC<CorruptionV5CanvasProps> = ({
  activeIndex,
  wattLevel,
  wattEventSeq,
  demoCommand,
  onDemoStatusChange,
  isActive,
  inspectMode,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  morphRef,
  onClickCorruption,
  onClickWattReactor,
  onHoverRoleChange,
}) => {
  const [contextLost, setContextLost] = useState(false);
  const contextCleanupRef = useRef<(() => void) | null>(null);
  const activeEntry = CORRUPTION_ENTRIES[activeIndex] ?? CORRUPTION_ENTRIES[0];

  useEffect(() => {
    return () => {
      contextCleanupRef.current?.();
      contextCleanupRef.current = null;
    };
  }, []);

  const fallback = (
    <div className="absolute inset-0 bg-[#000000] flex items-center justify-center">
      <img
        src={activeEntry.iconPath}
        alt={activeEntry.name}
        width={128}
        height={128}
        className="w-32 h-32 object-contain pixel-art drop-shadow-[0_0_28px_rgba(135,60,255,0.45)]"
      />
    </div>
  );

  if (contextLost) {
    return fallback;
  }

  return (
    <WebGLErrorBoundary fallback={fallback}>
      <Canvas
        frameloop={isActive ? 'always' : 'never'}
        dpr={isSoftwareGl ? 0.75 : isMobile ? [1, 1.5] : [1, 2]}
        camera={{
          position: [isMobile ? 0 : -0.08, isMobile ? 0.16 : 0.24, isMobile ? 6.45 : 5.55],
          fov: 40,
          near: 0.1,
          far: 60,
        }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
        onCreated={({ gl }) => {
          contextCleanupRef.current?.();
          contextCleanupRef.current = attachWebGLContextSafety(
            gl.domElement,
            () => setContextLost(true),
            () => setContextLost(false),
          );
        }}
        className="w-full h-full block select-none"
      >
        <CorruptionDirectorRig
          activeIndex={activeIndex}
          wattLevel={wattLevel}
          wattEventSeq={wattEventSeq}
          demoCommand={demoCommand}
          onDemoStatusChange={onDemoStatusChange}
          inspectMode={inspectMode}
          isMobile={isMobile}
          reducedMotion={reducedMotion}
          morphRef={morphRef}
          onClickCorruption={onClickCorruption}
          onClickWattReactor={onClickWattReactor}
          onHoverRoleChange={onHoverRoleChange}
        />
        <SelectiveBloomPipeline enabled={!isSoftwareGl && !isMobile && !reducedMotion} />
      </Canvas>
    </WebGLErrorBoundary>
  );
};
