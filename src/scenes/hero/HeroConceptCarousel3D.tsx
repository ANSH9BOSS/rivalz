import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONCEPT_LOGO_ASSETS } from '../../data/corruptionRegistry';
import { CONCEPT_LIST } from '../../design-system/themes/concepts';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';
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
    secondary: '#523012',
    glow: '#F7C988',
    pixelId: 'minecraft:mace',
  },
};

function circularDelta3(idx: number, floatPos: number): number {
  let d = (((idx - floatPos) % 3) + 3) % 3;
  if (d > 1.5) d -= 3;
  return d;
}

/**
 * Renders high-resolution crisp CanvasTexture emblems for the three official Rivalz concepts
 * (Corrupted SMP, Ranked SMP, Weapons SMP) onto 3D extruded obsidian monoliths.
 */
function buildConceptEmblemTexture(
  id: ConceptId,
  accent: string,
  pixelImg: HTMLImageElement | null,
  officialLogoImg: HTMLImageElement | null,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = () => {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle internal atmospheric backdrop
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 24, w * 0.5, h * 0.44, w * 0.62);
    grad.addColorStop(0, `${accent}36`);
    grad.addColorStop(0.58, 'rgba(12, 10, 18, 0.94)');
    grad.addColorStop(1, '#060509');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Architectural corner hairlines
    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Official Concept Insignia: use uploaded brand logo when available, otherwise bespoke vector mark
    if (officialLogoImg && officialLogoImg.complete && officialLogoImg.naturalWidth > 0) {
      const logoBox = 390;
      const cx = w * 0.5;
      const cy = h * 0.41;

      const aura = ctx.createRadialGradient(cx, cy, 20, cx, cy, logoBox * 0.58);
      aura.addColorStop(0, `${accent}3D`);
      aura.addColorStop(0.55, `${accent}14`);
      aura.addColorStop(1, 'rgba(5, 5, 7, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, logoBox * 0.58, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const aspect = officialLogoImg.naturalWidth / Math.max(1, officialLogoImg.naturalHeight);
      const drawW = aspect >= 1 ? logoBox : logoBox * aspect;
      const drawH = aspect >= 1 ? logoBox / aspect : logoBox;
      ctx.drawImage(officialLogoImg, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.4);
      ctx.scale(2.85, 2.85);

      if (id === 'corrupted') {
        ctx.beginPath();
        ctx.moveTo(0, -52);
        ctx.lineTo(36, -16);
        ctx.lineTo(22, 50);
        ctx.lineTo(0, 36);
        ctx.lineTo(-22, 50);
        ctx.lineTo(-36, -16);
        ctx.closePath();
        ctx.fillStyle = '#0F0D16';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = accent;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -40);
        ctx.lineTo(22, -14);
        ctx.lineTo(11, 34);
        ctx.lineTo(0, 24);
        ctx.lineTo(-11, 34);
        ctx.lineTo(-22, -14);
        ctx.closePath();
        ctx.fillStyle = `${accent}3A`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 242, 248, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(11, -3);
        ctx.lineTo(0, 13);
        ctx.lineTo(-11, -3);
        ctx.closePath();
        ctx.fillStyle = accent;
        ctx.fill();
      } else if (id === 'ranked') {
        ctx.beginPath();
        ctx.moveTo(-36, -40);
        ctx.lineTo(36, -40);
        ctx.lineTo(32, 12);
        ctx.lineTo(0, 48);
        ctx.lineTo(-32, 12);
        ctx.closePath();
        ctx.fillStyle = '#12161E';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = accent;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-24, -30);
        ctx.lineTo(24, -30);
        ctx.lineTo(21, 6);
        ctx.lineTo(0, 32);
        ctx.lineTo(-21, 6);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fill();
        ctx.strokeStyle = '#9CA3B2';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-18, -10);
        ctx.lineTo(-9, -22);
        ctx.lineTo(0, -12);
        ctx.lineTo(9, -22);
        ctx.lineTo(18, -10);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -50);
        ctx.lineTo(12, -34);
        ctx.lineTo(8, 24);
        ctx.lineTo(0, 34);
        ctx.lineTo(-8, 24);
        ctx.lineTo(-12, -34);
        ctx.closePath();
        ctx.fillStyle = '#161210';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#8F8478';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -44);
        ctx.lineTo(5, -30);
        ctx.lineTo(3, 18);
        ctx.lineTo(0, 26);
        ctx.closePath();
        ctx.fillStyle = accent;
        ctx.fill();

        ctx.fillStyle = '#241D17';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.8;
        ctx.fillRect(-28, 18, 56, 7);
        ctx.strokeRect(-28, 18, 56, 7);
        ctx.fillRect(-5, 25, 10, 22);
        ctx.strokeRect(-5, 25, 10, 22);
      }
      ctx.restore();

      // Crisp authentic Minecraft pixel badge inside bottom corner of card plate
      if (pixelImg && pixelImg.complete && pixelImg.naturalWidth > 0) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(pixelImg, w * 0.5 - 32, h * 0.67, 64, 64);
        ctx.restore();
      }
    }

    // Concept Title
    const title = CONCEPT_LOGO_ASSETS[id].title.toUpperCase();
    ctx.fillStyle = '#F5F2F8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 54px "Inter Tight", "Manrope", sans-serif';
    ctx.fillText(title, w * 0.5, h * 0.82);

    ctx.fillStyle = accent;
    ctx.font = '600 22px "JetBrains Mono", monospace';
    const code = CONCEPT_LIST.find((c) => c.id === id)?.code ?? '01';
    ctx.fillText(`REALM ${code}`, w * 0.5, h * 0.885);

    tex.needsUpdate = true;
  };

  draw();
  if (pixelImg && !pixelImg.complete) {
    pixelImg.addEventListener('load', draw, { once: true });
  }
  if (officialLogoImg && !officialLogoImg.complete) {
    officialLogoImg.addEventListener('load', draw, { once: true });
  }
  if (document.fonts?.ready) {
    void document.fonts.ready.then(draw);
  }

  return tex;
}

interface HeroConceptCarousel3DProps {
  timelineStateRef: React.MutableRefObject<HeroTimelineState>;
  activeConceptIndex: number;
  conceptFloatRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  isMobileViewport: boolean;
  reducedMotion: boolean;
  onSelectConcept: (index: number) => void;
}

export const HeroConceptCarousel3D: React.FC<HeroConceptCarousel3DProps> = ({
  timelineStateRef,
  activeConceptIndex,
  conceptFloatRef,
  pointerRef,
  isMobileViewport,
  reducedMotion,
  onSelectConcept,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const slotRefs = useRef<Array<THREE.Group | null>>([]);
  const frameMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

  const obsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [2, 2],
        roughness: 0.45,
        metalness: 0.55,
      }),
    [],
  );

  const emblemTextures = useMemo(() => {
    return HERO_CONCEPT_ORDER.map((id) => {
      const cfg = HERO_CONCEPT_LIGHTING[id];
      const logoSpec = CONCEPT_LOGO_ASSETS[id];
      const spriteUrl = minecraftAssetEngine.getSpriteUrl(cfg.pixelId);
      let img: HTMLImageElement | null = null;
      let officialLogoImg: HTMLImageElement | null = null;
      if (typeof Image !== 'undefined') {
        if (spriteUrl) {
          img = new Image();
          img.src = spriteUrl;
        }
        if (logoSpec.uploaded && logoSpec.logoPath) {
          officialLogoImg = new Image();
          officialLogoImg.src = logoSpec.logoPath;
        }
      }
      return buildConceptEmblemTexture(id, cfg.accent, img, officialLogoImg);
    });
  }, []);

  useEffect(() => {
    return () => {
      emblemTextures.forEach((tex) => tex?.dispose());
    };
  }, [emblemTextures]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const st = timelineStateRef.current;

    const vis = st.conceptsOpacity;
    if (rootRef.current) {
      rootRef.current.visible = vis > 0.01;
      if (!rootRef.current.visible) return;
      // Enter smoothly from back depth (0.48) and recede into back depth (0.80)
      const zEnter = (1 - st.conceptsEnterProgress) * -4.5;
      const zExit = st.conceptsExitProgress * -5.2;
      rootRef.current.position.z = zEnter + zExit;
    }

    // Damp carousel float cleanly toward activeConceptIndex
    if (reducedMotion) {
      conceptFloatRef.current = activeConceptIndex;
    } else {
      const target = activeConceptIndex;
      const diff = circularDelta3(target, conceptFloatRef.current);
      conceptFloatRef.current += diff * (1 - Math.exp(-7.5 * dt));
    }

    for (let i = 0; i < HERO_CONCEPT_ORDER.length; i++) {
      const grp = slotRefs.current[i];
      if (!grp) continue;

      const d = circularDelta3(i, conceptFloatRef.current);
      const absD = Math.abs(d);
      const isFront = Math.max(0, 1 - absD * 1.15);

      // On desktop, center-right offset leaves left corridor clear for masked concept typography
      const anchorX = isMobileViewport ? 0 : 1.55;
      const spreadX = isMobileViewport ? 1.85 : 2.55;
      const baseY = isMobileViewport ? 0.58 : 0.05;

      const targetX = anchorX + d * spreadX;
      const targetZ = -absD * (isMobileViewport ? 2.4 : 2.75) + isFront * 0.45;
      const targetY =
        baseY -
        absD * 0.24 +
        (reducedMotion ? 0 : Math.sin(t * 1.15 + i * 1.7) * 0.045 * isFront);

      const targetScale =
        (isMobileViewport ? 0.68 : 0.98) * (0.58 + 0.46 * isFront) * (0.65 + 0.35 * vis);

      grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, dt * 8);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 8);
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, dt * 8);
      grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, targetScale, dt * 8));

      const hoverTiltY = isFront * pointerRef.current.x * 0.14;
      const hoverTiltX = isFront * -pointerRef.current.y * 0.08;
      grp.rotation.y = THREE.MathUtils.lerp(
        grp.rotation.y,
        -d * 0.42 + hoverTiltY,
        dt * 7,
      );
      grp.rotation.x = THREE.MathUtils.lerp(grp.rotation.x, hoverTiltX, dt * 7);

      const mat = frameMatRefs.current[i];
      if (mat) {
        mat.emissiveIntensity = (0.18 + 0.68 * isFront) * vis;
      }
    }
  });

  return (
    <group ref={rootRef} name="HeroConceptCarousel3D" visible={false}>
      {HERO_CONCEPT_ORDER.map((id, idx) => {
        const cfg = HERO_CONCEPT_LIGHTING[id];
        const tex = emblemTextures[idx];

        return (
          <group
            key={id}
            ref={(el) => {
              slotRefs.current[idx] = el;
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectConcept(idx);
            }}
          >
            {/* Sculpted Obsidian Backing Monolith */}
            <mesh material={obsidianMat} position={[0, 0, -0.09]} castShadow receiveShadow>
              <boxGeometry args={[2.16, 2.7, 0.14]} />
            </mesh>

            {/* Emissive Concept Perimeter Trim */}
            <mesh position={[0, 0, -0.02]}>
              <boxGeometry args={[2.22, 2.76, 0.04]} />
              <meshStandardMaterial
                ref={(el) => {
                  frameMatRefs.current[idx] = el;
                }}
                color="#12101A"
                emissive={cfg.accent}
                emissiveIntensity={0.45}
                roughness={0.28}
                metalness={0.82}
              />
            </mesh>

            {/* Front Official Concept Emblem Plate */}
            {tex && (
              <mesh position={[0, 0, 0.012]}>
                <planeGeometry args={[2.06, 2.58]} />
                <meshBasicMaterial map={tex} transparent={false} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
};
