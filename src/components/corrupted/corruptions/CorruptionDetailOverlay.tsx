import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ArrowDownRight, X } from 'lucide-react';
import {
  CORRUPTED_COMMANDS,
  VERIFIED_ORIGIN_RULES,
} from '../../../data/corruptionRegistry';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import {
  loadPixelExtrudedGeometry,
  type ExtrudedPixelResult,
} from '../../../engine/minecraft/PixelArtExtruder';
import { StudioEnvironment } from '../../../engine/rendering/StudioEnvironment';
import { attachWebGLContextSafety } from '../../../engine/rendering/webglContextSafety';
import {
  type CorruptionArchiveItem,
  type ScreenBoundingRect,
} from './corruptionArchiveMath';
import { CORRUPTION_MATERIALIZATION_PROFILES } from './corruptionMaterialization';
import {
  CORRUPTION_STAGE_FRAG,
  CORRUPTION_STAGE_VERT,
} from './corruptionShaders';

export type DetailTransitionPhase = 'closed' | 'opening' | 'open' | 'closing';

interface CorruptionDetailOverlayProps {
  corruption: CorruptionArchiveItem | null;
  originRect: ScreenBoundingRect | null;
  phase: DetailTransitionPhase;
  revealActive: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onExploreWattSystem: (corruption: CorruptionArchiveItem) => void;
}

const DETAIL_OPEN_MS = 1050;
const DETAIL_CLOSE_MS = 850;
const DETAIL_EASING = 'cubic-bezier(0.76, 0, 0.18, 1)';

const _detailDummy = new THREE.Object3D();

const DetailSpecimenScene: React.FC<{
  corruption: CorruptionArchiveItem;
  revealActive: boolean;
  closing: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{
    x: number;
    y: number;
    dragYaw: number;
    dragPitch: number;
    dragging: boolean;
  }>;
}> = ({
  corruption,
  revealActive,
  closing,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  pointerRef,
}) => {
  const [extruded, setExtruded] = useState<ExtrudedPixelResult | null>(null);
  const artifactRef = useRef<THREE.Group>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);
  const particlesRef = useRef<THREE.InstancedMesh>(null);
  const revealValRef = useRef(0.18);

  const profile = CORRUPTION_MATERIALIZATION_PROFILES[corruption.id];

  useEffect(() => {
    let alive = true;
    loadPixelExtrudedGeometry(corruption.texturePath, 1.44)
      .then((res) => {
        if (alive) setExtruded(res);
      })
      .catch(() => {
        if (alive) setExtruded(null);
      });
    return () => {
      alive = false;
    };
  }, [corruption.texturePath]);

  const obsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [2, 1],
        roughness: 0.42,
        metalness: 0.58,
      }),
    [],
  );
  const deepslateMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:reinforced_deepslate', {
        repeat: [1, 2],
        roughness: 0.5,
        metalness: 0.44,
      }),
    [],
  );
  const cryingMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:crying_obsidian', {
        repeat: [1, 1],
        roughness: 0.32,
        metalness: 0.62,
        emissiveHex: corruption.accentHex,
        emissiveIntensity: 0.35,
      }),
    [corruption.accentHex],
  );

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color(corruption.accentHex) },
      uSecondary: { value: new THREE.Color(corruption.secondaryHex) },
      uGlow: { value: new THREE.Color(corruption.glowHex) },
      uBurst: { value: 0.35 },
      uDarkenVeil: { value: corruption.id === 'darkness' ? 0.35 : 0 },
      uWarp: { value: 0 },
      uHeartbeat: { value: 0 },
      uModeA: { value: profile.modeIndex },
      uModeB: { value: profile.modeIndex },
      uModeBlend: { value: 0 },
      uReveal: { value: 0.18 },
      uMotion: { value: reducedMotion ? 0 : 1 },
    }),
    [
      corruption.accentHex,
      corruption.secondaryHex,
      corruption.glowHex,
      corruption.id,
      profile.modeIndex,
      reducedMotion,
    ],
  );

  const seeds = useMemo(
    () =>
      Array.from({ length: 24 }).map((_, i) => ({
        angle: (i / 24) * Math.PI * 2,
        radius: 1.35 + (i % 4) * 0.25,
        y: ((i % 7) - 3) * 0.22,
        scale: 0.025 + (i % 3) * 0.009,
        speed: 0.28 + (i % 4) * 0.12,
      })),
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const targetReveal = closing ? 0.15 : revealActive ? 1.0 : 0.22;
    revealValRef.current +=
      (targetReveal - revealValRef.current) * (1 - Math.exp(-5.5 * dt));

    if (shaderMatRef.current) {
      const u = shaderMatRef.current.uniforms;
      u.uTime.value = t;
      u.uMotion.value = reducedMotion ? 0 : 1;
      u.uReveal.value = reducedMotion ? 1 : revealValRef.current;
      u.uBurst.value = Math.max(0, u.uBurst.value - dt * 0.65);
      u.uPointer.value.x = THREE.MathUtils.lerp(
        u.uPointer.value.x,
        pointerRef.current.x,
        dt * 6,
      );
      u.uPointer.value.y = THREE.MathUtils.lerp(
        u.uPointer.value.y,
        pointerRef.current.y,
        dt * 6,
      );
      if (corruption.id === 'health') {
        u.uHeartbeat.value = Math.pow(Math.max(0, Math.sin(t * 2.1)), 6);
      }
    }

    if (artifactRef.current) {
      const p = pointerRef.current;
      if (closing) {
        artifactRef.current.rotation.y = THREE.MathUtils.lerp(
          artifactRef.current.rotation.y,
          0,
          dt * 9,
        );
        artifactRef.current.rotation.x = THREE.MathUtils.lerp(
          artifactRef.current.rotation.x,
          0,
          dt * 9,
        );
        artifactRef.current.position.y = THREE.MathUtils.lerp(
          artifactRef.current.position.y,
          0.08,
          dt * 9,
        );
      } else if (!reducedMotion) {
        const targetYaw =
          p.dragYaw + p.x * 0.28 + Math.sin(t * 0.6) * 0.18;
        const targetPitch = p.dragPitch - p.y * 0.16;
        artifactRef.current.rotation.y = THREE.MathUtils.lerp(
          artifactRef.current.rotation.y,
          targetYaw,
          dt * 6.5,
        );
        artifactRef.current.rotation.x = THREE.MathUtils.lerp(
          artifactRef.current.rotation.x,
          targetPitch,
          dt * 6.5,
        );
        artifactRef.current.position.y =
          0.12 + Math.sin(t * 1.35) * 0.045;
      }
    }

    if (particlesRef.current) {
      const pScale = revealValRef.current;
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const ang = s.angle + (reducedMotion ? 0 : t * s.speed);
        const y =
          corruption.id === 'fire' && !reducedMotion
            ? ((t * 0.45 + i * 0.21) % 2.1) - 1.0
            : s.y + (reducedMotion ? 0 : Math.sin(t * 1.1 + i) * 0.08);
        _detailDummy.position.set(
          Math.cos(ang) * s.radius,
          y,
          -0.25 + Math.sin(ang) * s.radius * 0.55,
        );
        _detailDummy.rotation.set(t * 0.3 + i, ang, t * 0.2);
        _detailDummy.scale.setScalar(s.scale * pScale);
        _detailDummy.updateMatrix();
        particlesRef.current.setMatrixAt(i, _detailDummy.matrix);
      }
      particlesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <fog attach="fog" args={['#050507', 4.5, 13]} />
      <StudioEnvironment />

      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          ref={shaderMatRef}
          vertexShader={CORRUPTION_STAGE_VERT}
          fragmentShader={CORRUPTION_STAGE_FRAG}
          uniforms={uniforms}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      <hemisphereLight args={['#D8CCFF', '#08070C', 0.68]} />
      <directionalLight
        position={[2.4, 3.8, 3.8]}
        intensity={2.2}
        color="#F6F3FC"
        castShadow={!isMobile && !isSoftwareGl}
      />
      <pointLight
        position={[-2.0, 1.2, -1.2]}
        intensity={4.4}
        distance={9}
        color={corruption.accentHex}
      />

      {/* Ambient Corruption motes */}
      <instancedMesh
        ref={particlesRef}
        args={[undefined, undefined, 24]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color={corruption.accentHex}
          emissive={corruption.accentHex}
          emissiveIntensity={0.85}
          roughness={0.3}
          metalness={0.45}
        />
      </instancedMesh>

      {/* Hero Extruded Corruption Specimen */}
      {extruded && (
        <group ref={artifactRef} position={[0, 0.12, 0]}>
          <mesh
            geometry={extruded.geometry}
            castShadow={!isMobile && !isSoftwareGl}
            receiveShadow={!isMobile && !isSoftwareGl}
          >
            <meshStandardMaterial
              map={extruded.texture}
              emissiveMap={extruded.emissiveTexture}
              emissive="#ffffff"
              emissiveIntensity={0.44}
              color="#ffffff"
              vertexColors
              alphaTest={0.5}
              transparent={false}
              roughness={0.3}
              metalness={0.26}
            />
          </mesh>
        </group>
      )}

      {/* Authentic Minecraft Material Plinth (Obsidian, Reinforced Deepslate, Crying Obsidian) */}
      <group position={[0, -0.96, -0.08]}>
        <mesh material={obsidianMat} receiveShadow>
          <cylinderGeometry args={[1.08, 1.22, 0.16, 8]} />
        </mesh>
        <mesh
          material={deepslateMat}
          position={[0, -0.11, 0]}
          receiveShadow
        >
          <cylinderGeometry args={[1.32, 1.4, 0.12, 8]} />
        </mesh>
        <mesh
          material={cryingMat}
          position={[0, 0.085, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.88, 0.94, 8]} />
        </mesh>
      </group>
    </>
  );
};

export const CorruptionDetailOverlay: React.FC<
  CorruptionDetailOverlayProps
> = ({
  corruption,
  originRect,
  phase,
  revealActive,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  onClose,
  onExploreWattSystem,
}) => {
  const [expandedClip, setExpandedClip] = useState(false);
  const pointerRef = useRef({
    x: 0,
    y: 0,
    dragYaw: 0,
    dragPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  // Compute inset clip-path from projected 3D artifact screen rectangle
  const originClip = useMemo(() => {
    if (typeof window === 'undefined' || !originRect) {
      return 'inset(24% 38% 24% 38% round 4px)';
    }
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const top = Math.max(0, Math.round(originRect.top));
    const left = Math.max(0, Math.round(originRect.left));
    const right = Math.max(0, Math.round(vw - (originRect.left + originRect.width)));
    const bottom = Math.max(0, Math.round(vh - (originRect.top + originRect.height)));
    return `inset(${top}px ${right}px ${bottom}px ${left}px round 4px)`;
  }, [originRect]);

  useEffect(() => {
    if (phase === 'closed') {
      setExpandedClip(false);
      return;
    }
    if (phase === 'opening') {
      if (reducedMotion) {
        setExpandedClip(true);
        return;
      }
      setExpandedClip(false);
      const id = requestAnimationFrame(() => {
        requestAnimationFrame(() => setExpandedClip(true));
      });
      return () => cancelAnimationFrame(id);
    }
    if (phase === 'open') {
      setExpandedClip(true);
    }
    if (phase === 'closing') {
      setExpandedClip(false);
    }
  }, [phase, reducedMotion]);

  // Reset pointer inspection when corruption changes
  useEffect(() => {
    pointerRef.current.dragYaw = 0;
    pointerRef.current.dragPitch = 0;
    pointerRef.current.x = 0;
    pointerRef.current.y = 0;
  }, [corruption?.id]);

  // Escape key close handler (§18)
  useEffect(() => {
    if (phase === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, onClose]);

  if (phase === 'closed' || !corruption) return null;

  const profile = CORRUPTION_MATERIALIZATION_PROFILES[corruption.id];
  const filterId = `corruption-turbulence-${corruption.id}`;
  const contentVisible = (phase === 'open' || (phase === 'opening' && revealActive));
  const isClosing = phase === 'closing';
  const durationMs = isClosing ? DETAIL_CLOSE_MS : DETAIL_OPEN_MS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${corruption.name} Corruption Archive Detail`}
      className="fixed inset-0 z-[75] bg-[#050507] text-[#F1EEF5] overflow-hidden"
      style={{
        clipPath: expandedClip
          ? 'inset(0px 0px 0px 0px round 0px)'
          : originClip,
        transition: reducedMotion
          ? 'none'
          : `clip-path ${durationMs}ms ${DETAIL_EASING}`,
        willChange: 'clip-path',
      }}
    >
      {/* Per-Corruption SVG Turbulence & Displacement Materialization Filter (§16) */}
      <svg aria-hidden="true" className="absolute h-0 w-0 pointer-events-none">
        <defs>
          <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency={profile.baseFrequency}
              numOctaves={profile.numOctaves}
              seed={profile.modeIndex + 11}
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale={revealActive && !isClosing ? profile.displacementScale * 0.25 : profile.displacementScale}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Organic multi-origin procedural environment materialization layer (reveals at ~520ms) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          filter: reducedMotion ? 'none' : `url(#${filterId})`,
          clipPath:
            revealActive && !isClosing
              ? profile.clipFinal
              : profile.clipInitial,
          opacity: revealActive && !isClosing ? 1 : 0,
          transition: reducedMotion
            ? 'none'
            : 'clip-path 520ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 420ms ease',
        }}
      >
        <div
          className="absolute inset-0"
          style={{ background: profile.maskGradient }}
        />
        {profile.spreadOrigins.map((origin, idx) => (
          <div
            key={idx}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: origin.x,
              top: origin.y,
              width: '54vmax',
              height: '54vmax',
              background: `radial-gradient(circle, ${corruption.accentHex}1F 0%, ${corruption.secondaryHex}14 45%, transparent 72%)`,
              transform: `translate(-50%, -50%) scale(${
                revealActive && !isClosing ? origin.scale : 0.12
              })`,
              transition: reducedMotion
                ? 'none'
                : `transform 820ms cubic-bezier(0.2, 0.8, 0.2, 1) ${origin.delayMs}ms`,
            }}
          />
        ))}
      </div>

      {/* Subtle architectural grain */}
      <div
        aria-hidden="true"
        className="rivalz-grain pointer-events-none fixed inset-0 z-[1] opacity-40"
      />

      {/* Scrollable interior container (mobile vertically scrollable, desktop crisp two-column) */}
      <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto">
        {/* Top Action Bar */}
        <header
          className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4 md:px-10 shrink-0"
          style={{
            opacity: contentVisible && !isClosing ? 1 : 0,
            transform:
              contentVisible && !isClosing
                ? 'translate3d(0, 0, 0)'
                : 'translate3d(0, -10px, 0)',
            transition: reducedMotion
              ? 'none'
              : 'opacity 320ms ease, transform 360ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          <div className="flex items-center gap-3">
            <img
              src={corruption.texturePath}
              alt=""
              width={24}
              height={24}
              className="pixel-art h-6 w-6 select-none"
            />
            <span className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#8D8996] tabular-nums">
              {String(corruption.index + 1).padStart(2, '0')} / 09 ·{' '}
              <span style={{ color: corruption.accentHex }}>
                {corruption.name}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onExploreWattSystem(corruption)}
              className="inline-flex items-center gap-1.5 border border-white/[0.16] bg-[#0B0910] px-3.5 py-2 font-tight text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F1EEF5] hover:border-white/[0.38] transition-colors whitespace-nowrap shrink-0 rivalz-focus"
            >
              <span>EXPLORE WATT SYSTEM</span>
              <ArrowDownRight size={13} style={{ color: corruption.accentHex }} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 border px-3.5 py-2 font-tight text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F1EEF5] bg-[#0B0910] hover:bg-[#14101D] transition-colors whitespace-nowrap shrink-0 rivalz-focus"
              style={{ borderColor: `${corruption.accentHex}75` }}
            >
              <X size={13} />
              <span>CLOSE ARCHIVE</span>
            </button>
          </div>
        </header>

        {/* Two-Column Composition (§17) */}
        <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 px-5 py-6 md:px-10 md:py-8 items-stretch">
          {/* LEFT COLUMN: Verified Gameplay Data & Commands */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-6 order-2 lg:order-1">
            <div className="space-y-6">
              {/* Stagger 1: Title & Epithet */}
              <div
                className="space-y-2 border-b border-white/[0.08] pb-5"
                style={{
                  opacity: contentVisible && !isClosing ? 1 : 0,
                  transform:
                    contentVisible && !isClosing
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(-18px, 0, 0)',
                  transition: reducedMotion
                    ? 'none'
                    : 'opacity 320ms ease 20ms, transform 380ms cubic-bezier(0.2, 0.8, 0.2, 1) 20ms',
                }}
              >
                <p
                  className="font-tight text-xs font-semibold uppercase tracking-[0.18em]"
                  style={{ color: corruption.accentHex }}
                >
                  {corruption.epithet}
                </p>
                <h2 className="font-tight text-[clamp(2.25rem,4.5vw,3.6rem)] font-bold leading-[0.96] tracking-[-0.03em] text-[#F1EEF5]">
                  {corruption.name}
                </h2>
                <p className="max-w-[60ch] text-sm md:text-base text-[#C4C0CE] leading-relaxed">
                  {corruption.atmosphereSummary}
                </p>
              </div>

              {/* Stagger 2: Active Ability & Verified Metrics */}
              <div
                className="space-y-4 border-b border-white/[0.08] pb-5"
                style={{
                  opacity: contentVisible && !isClosing ? 1 : 0,
                  transform:
                    contentVisible && !isClosing
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(-18px, 0, 0)',
                  transition: reducedMotion
                    ? 'none'
                    : 'opacity 320ms ease 65ms, transform 380ms cubic-bezier(0.2, 0.8, 0.2, 1) 65ms',
                }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-tight text-sm font-semibold uppercase tracking-[0.16em] text-[#F1EEF5]">
                    Active Ability
                  </h3>
                  <span className="font-mono-tech text-xs text-[#8D8996]">
                    Requires +2 Watts or higher
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-1">
                  <div>
                    <p className="font-tight text-[11px] uppercase tracking-[0.14em] text-[#8D8996]">
                      Command
                    </p>
                    <p
                      className="mt-1 font-mono-tech text-lg font-semibold"
                      style={{ color: corruption.accentHex }}
                    >
                      {corruption.verifiedMechanics.activationCommand}
                    </p>
                  </div>

                  <div>
                    <p className="font-tight text-[11px] uppercase tracking-[0.14em] text-[#8D8996]">
                      Cooldown
                    </p>
                    <p className="mt-1 font-mono-tech text-lg font-semibold text-[#F1EEF5] tabular-nums">
                      {corruption.verifiedMechanics.cooldown}
                    </p>
                  </div>

                  {corruption.verifiedMechanics.duration && (
                    <div>
                      <p className="font-tight text-[11px] uppercase tracking-[0.14em] text-[#8D8996]">
                        Duration
                      </p>
                      <p className="mt-1 font-mono-tech text-lg font-semibold text-[#F1EEF5] tabular-nums">
                        {corruption.verifiedMechanics.duration}
                      </p>
                    </div>
                  )}
                </div>

                {corruption.verifiedMechanics.configuredParams.length > 0 && (
                  <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs font-mono-tech text-[#D4D0DE]">
                    {corruption.verifiedMechanics.configuredParams.map(
                      (param) => (
                        <span key={param}>{param}</span>
                      ),
                    )}
                  </div>
                )}
              </div>

              {/* Stagger 3: Passive, Negatives & Watt Requirements */}
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-5 border-b border-white/[0.08] pb-5"
                style={{
                  opacity: contentVisible && !isClosing ? 1 : 0,
                  transform:
                    contentVisible && !isClosing
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(-18px, 0, 0)',
                  transition: reducedMotion
                    ? 'none'
                    : 'opacity 320ms ease 110ms, transform 380ms cubic-bezier(0.2, 0.8, 0.2, 1) 110ms',
                }}
              >
                <div className="space-y-1.5">
                  <h3 className="font-tight text-xs font-semibold uppercase tracking-[0.14em] text-[#F1EEF5]">
                    Passive Ability
                  </h3>
                  <p className="text-xs md:text-sm text-[#B8B4C4] leading-relaxed">
                    {corruption.verifiedMechanics.passiveNote}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-tight text-xs font-semibold uppercase tracking-[0.14em] text-[#F1EEF5]">
                    Negative Effects &amp; Watts
                  </h3>
                  <p className="text-xs md:text-sm text-[#B8B4C4] leading-relaxed">
                    {corruption.verifiedMechanics.negativesNote}
                  </p>
                  <p className="font-mono-tech text-[11px] text-[#8D8996]">
                    Start: {VERIFIED_ORIGIN_RULES.startingWatts} Watt · Range:{' '}
                    {VERIFIED_ORIGIN_RULES.wattRange} · Kill{' '}
                    {VERIFIED_ORIGIN_RULES.wattKillDelta} · Death{' '}
                    {VERIFIED_ORIGIN_RULES.wattDeathDelta}
                  </p>
                </div>
              </div>

              {/* Stagger 4: Verified Commands */}
              <div
                className="space-y-3"
                style={{
                  opacity: contentVisible && !isClosing ? 1 : 0,
                  transform:
                    contentVisible && !isClosing
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(-18px, 0, 0)',
                  transition: reducedMotion
                    ? 'none'
                    : 'opacity 320ms ease 150ms, transform 380ms cubic-bezier(0.2, 0.8, 0.2, 1) 150ms',
                }}
              >
                <h3 className="font-tight text-xs font-semibold uppercase tracking-[0.14em] text-[#F1EEF5]">
                  Verified Commands
                </h3>
                <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                  {CORRUPTED_COMMANDS.map((cmd) => (
                    <div
                      key={cmd.command}
                      className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 py-2.5 text-xs"
                    >
                      <span
                        className="font-mono-tech font-semibold shrink-0"
                        style={{ color: corruption.accentHex }}
                      >
                        {cmd.command}
                      </span>
                      <span className="text-[#C4C0CE] sm:text-right">
                        {cmd.summary}{' '}
                        <span className="text-[#8D8996]">{cmd.usageNote}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <p className="pt-2 text-[11px] text-[#8D8996] leading-relaxed">
              {corruption.verifiedMechanics.configurationDisclaimer}
            </p>
          </div>

          {/* RIGHT COLUMN: Large Interactive 3D Original Artifact + Materialization Stage */}
          <div
            className="lg:col-span-6 flex flex-col gap-3 order-1 lg:order-2"
            style={{
              opacity: isClosing ? 0.85 : 1,
              transition: reducedMotion ? 'none' : 'opacity 320ms ease',
            }}
          >
            <div
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const nx =
                  ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
                const ny =
                  -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
                pointerRef.current.x = nx;
                pointerRef.current.y = ny;
                if (pointerRef.current.dragging) {
                  const dx = e.clientX - pointerRef.current.lastX;
                  const dy = e.clientY - pointerRef.current.lastY;
                  pointerRef.current.dragYaw += dx * 0.011;
                  pointerRef.current.dragPitch = THREE.MathUtils.clamp(
                    pointerRef.current.dragPitch + dy * 0.008,
                    -0.55,
                    0.55,
                  );
                  pointerRef.current.lastX = e.clientX;
                  pointerRef.current.lastY = e.clientY;
                }
              }}
              onPointerDown={(e) => {
                pointerRef.current.dragging = true;
                pointerRef.current.lastX = e.clientX;
                pointerRef.current.lastY = e.clientY;
              }}
              onPointerUp={() => {
                pointerRef.current.dragging = false;
              }}
              onPointerLeave={() => {
                pointerRef.current.dragging = false;
                pointerRef.current.x = 0;
                pointerRef.current.y = 0;
              }}
              className="relative h-[320px] sm:h-[400px] lg:h-full lg:min-h-[480px] w-full border bg-[#050507] overflow-hidden select-none cursor-grab active:cursor-grabbing"
              style={{ borderColor: `${corruption.accentHex}44` }}
            >
              <Canvas
                shadows={!isMobile && !isSoftwareGl}
                dpr={isSoftwareGl ? 1 : isMobile ? [1, 1.35] : [1, 2]}
                camera={{ fov: isMobile ? 42 : 34, near: 0.1, far: 40, position: [0, 0.02, 4.15] }}
                gl={{
                  antialias: !isSoftwareGl,
                  powerPreference: 'high-performance',
                  toneMapping: THREE.ACESFilmicToneMapping,
                  toneMappingExposure: 1.08,
                }}
                onCreated={({ gl }) => {
                  attachWebGLContextSafety(gl.domElement);
                }}
                className="block h-full w-full"
              >
                <DetailSpecimenScene
                  corruption={corruption}
                  revealActive={revealActive}
                  closing={isClosing}
                  isMobile={isMobile}
                  isSoftwareGl={isSoftwareGl}
                  reducedMotion={reducedMotion}
                  pointerRef={pointerRef}
                />
              </Canvas>

              <div className="pointer-events-none absolute top-3.5 left-4 right-4 flex items-center justify-between">
                <span className="font-tight text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8D8996]">
                  {profile.patternLabel}
                </span>
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#8D8996]">
                  Drag to Rotate
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#8D8996] px-0.5">
              <span>Original 24×24 Extruded Silhouette · Obsidian &amp; Reinforced Deepslate</span>
              <span className="font-mono-tech tabular-nums" style={{ color: corruption.accentHex }}>
                {corruption.name}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
