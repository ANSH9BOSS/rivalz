import React, { useEffect, useRef } from 'react';
import {
  lerpHexColor,
  hexWithAlpha,
} from '../../engine/interaction/CursorStateMachine';
import { hapticFeedbackController } from '../../engine/interaction/HapticFeedbackController';
import { interactionAccessibilityManager } from '../../engine/interaction/InteractionAccessibilityManager';
import { interactionBus } from '../../engine/interaction/InteractionDirector';
import {
  CONCEPT_CURSOR_PROFILES,
  type ClickPulseEvent,
  type ConceptCursorIdentity,
  type ContextualCursorMode,
  type ResolvedCursorState,
} from '../../engine/interaction/InteractionTypes';
import { clamp, dampScalar } from '../../engine/motion/MotionQualityMath';
import { usePerformance } from '../../engine/performance/PerformanceContext';

interface ActivePulse {
  kind: ClickPulseEvent['kind'];
  x: number;
  y: number;
  accentHex: string;
  age: number;
  duration: number;
  dirX: number;
  dirY: number;
}

interface TrailSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number;
  maxAge: number;
  color: string;
}

const MAX_TRAIL_POOL = 14;
const MAX_PULSE_POOL = 8;

function resolveGeometrySpecs(
  mode: ContextualCursorMode,
  identity: ConceptCursorIdentity,
  speedNorm: number,
  stretchRatio: number,
  transitionAngle: number,
): {
  spread: number;
  scaleX: number;
  scaleY: number;
  rotDeg: number;
  coreScale: number;
  cornerSkewDeg: number;
  innerRingOpacity: number;
  glyphMode:
    | 'none'
    | 'arrow-ne'
    | 'drag'
    | 'rotate'
    | 'zoom'
    | 'explode'
    | 'copy'
    | 'disabled'
    | 'orbit';
} {
  let spread = identity === 'rules' ? 5 : 8.5;
  let scaleX = 1;
  let scaleY = 1;
  let rotDeg = identity === 'corrupted' ? 45 : 0;
  let coreScale = 1;
  let cornerSkewDeg = identity === 'weapons' ? -10 : 0;
  let innerRingOpacity = 0;
  let glyphMode:
    | 'none'
    | 'arrow-ne'
    | 'drag'
    | 'rotate'
    | 'zoom'
    | 'explode'
    | 'copy'
    | 'disabled'
    | 'orbit' = 'none';

  switch (mode) {
    case 'idle':
      spread = identity === 'rules' ? 4.5 : 8.5 + speedNorm * 2.2;
      if (identity === 'home') {
        scaleX = 1 + (stretchRatio - 1) * 0.25;
        scaleY = 1 / Math.max(0.88, scaleX);
      }
      break;
    case 'link-hover':
      spread = 13.5;
      coreScale = 0.7;
      glyphMode = 'arrow-ne';
      break;
    case 'button-hover':
      spread = 14;
      coreScale = 0.8;
      innerRingOpacity = 0.24;
      break;
    case 'logo-interaction':
      spread = 17;
      rotDeg = 45;
      coreScale = 1.25;
      innerRingOpacity = 0.35;
      glyphMode = 'orbit';
      break;
    case 'weapon-selection':
      spread = 16.5;
      rotDeg = 0;
      cornerSkewDeg = -14;
      coreScale = 1.15;
      innerRingOpacity = 0.42;
      break;
    case 'corruption-selection':
      spread = 16;
      rotDeg = 45;
      coreScale = 1.2;
      innerRingOpacity = 0.45;
      break;
    case 'horizontal-dragging':
      spread = 15.5;
      scaleX = 1.38;
      scaleY = 0.74;
      rotDeg = 0;
      coreScale = 0.85;
      glyphMode = 'drag';
      break;
    case 'model-rotation':
      spread = 17;
      rotDeg = 0;
      coreScale = 0.9;
      innerRingOpacity = 0.48;
      glyphMode = 'orbit';
      break;
    case 'zoom':
      spread = 15;
      rotDeg = 0;
      coreScale = 1.1;
      innerRingOpacity = 0.4;
      glyphMode = 'zoom';
      break;
    case 'exploded-inspection':
      spread = 20.5;
      rotDeg = 45;
      coreScale = 1.35;
      innerRingOpacity = 0.55;
      glyphMode = 'explode';
      break;
    case 'copy-ip':
      spread = 14.5;
      rotDeg = 0;
      coreScale = 0.75;
      innerRingOpacity = 0.35;
      glyphMode = 'copy';
      break;
    case 'disabled':
      spread = 11;
      coreScale = 0.5;
      glyphMode = 'disabled';
      break;
    case 'page-transition':
    case 'loading':
      spread = 13;
      rotDeg = (transitionAngle * 180) / Math.PI;
      coreScale = 0.9;
      innerRingOpacity = 0.5;
      glyphMode = 'orbit';
      break;
    case 'text-selection':
      spread = 4;
      coreScale = 0;
      break;
  }

  return {
    spread,
    scaleX,
    scaleY,
    rotDeg,
    coreScale,
    cornerSkewDeg,
    innerRingOpacity,
    glyphMode,
  };
}

/**
 * ContextualCursorRenderer — Phase 15 SVG + Pooled Canvas Cursor Engine.
 *
 * Updates transforms, stroke geometry, hex colors, short-lived velocity trails,
 * and click feedback pulses purely inside shared animation ticks — ZERO React re-renders.
 */
export const ContextualCursorRenderer: React.FC = () => {
  const { capabilities, qualityLevel } = usePerformance();
  const rootRef = useRef<HTMLDivElement>(null);
  const reticleWrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const coreRef = useRef<HTMLDivElement>(null);
  const innerRingRef = useRef<SVGCircleElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const labelTextRef = useRef<HTMLSpanElement>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  const toastTextRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const cornerRefs = useRef<Array<SVGPathElement | null>>([]);
  const glyphArrowRef = useRef<SVGPathElement>(null);
  const glyphDragRef = useRef<SVGPathElement>(null);
  const glyphZoomRef = useRef<SVGGElement>(null);
  const glyphExplodeRef = useRef<SVGGElement>(null);
  const glyphCopyRef = useRef<SVGGElement>(null);
  const glyphDisabledRef = useRef<SVGLineElement>(null);
  const glyphOrbitRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    try {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d') ?? null;

      // Pooled trail & click-pulse buffers (zero per-frame allocations)
      const trailPool: TrailSegment[] = [];
      const pulsePool: ActivePulse[] = [];

      let curAccent = '#F4F2F7';
      let targetAccent = '#F4F2F7';
      let colorBlend = 1;
      let curSpread = 8.5;
      let curRotDeg = 0;
      let curScaleX = 1;
      let curScaleY = 1;
      let curCoreScale = 1;
      let transitionAngle = 0;
      let lastTrailX = -999;
      let lastTrailY = -999;
      let toastTimer = 0;
      let currentVisibility = 0;

      const resizeCanvas = () => {
        if (!canvas || typeof window === 'undefined') return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
          if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      };
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas, { passive: true });

      const unsubPulses = hapticFeedbackController.subscribeClickPulses((ev) => {
        if (capabilities.reducedMotion) return;
        const duration =
          ev.kind === 'copy-success'
            ? 0.55
            : ev.kind === 'weapon-select' || ev.kind === 'corruption-select'
              ? 0.44
              : 0.34;

        if (pulsePool.length >= MAX_PULSE_POOL) {
          pulsePool.shift();
        }
        pulsePool.push({
          kind: ev.kind,
          x: ev.x,
          y: ev.y,
          accentHex: ev.accentHex,
          age: 0,
          duration,
          dirX: ev.directionX ?? 1,
          dirY: ev.directionY ?? 0,
        });

        if (ev.kind === 'copy-success' && toastRef.current && toastTextRef.current) {
          toastTextRef.current.textContent = ev.label || 'IP COPIED';
          toastRef.current.style.borderColor = ev.accentHex;
          toastRef.current.style.transform = `translate3d(${(ev.x + 16).toFixed(1)}px, ${(ev.y - 24).toFixed(1)}px, 0)`;
          toastRef.current.style.opacity = '1';
          toastTimer = 1.2;
        }
      });

      const unsubFrame = interactionBus.subscribeFrame(
        (dt, vel, resolved: Readonly<ResolvedCursorState>) => {
          const allowCustom = !capabilities.isTouchDevice && !capabilities.reducedMotion;
          const profile = CONCEPT_CURSOR_PROFILES[resolved.identity];

          if (resolved.accentHex !== targetAccent) {
            targetAccent = resolved.accentHex;
            colorBlend = 0;
          }
          colorBlend = clamp(colorBlend + dt * 9.5, 0, 1);
          const strokeColor =
            colorBlend >= 0.99
              ? targetAccent
              : lerpHexColor(curAccent, targetAccent, colorBlend);
          if (colorBlend >= 0.99) curAccent = targetAccent;

          // Manage copy confirmation toast fade
          if (toastTimer > 0 && toastRef.current) {
            toastTimer -= dt;
            if (toastTimer <= 0) {
              toastRef.current.style.opacity = '0';
            }
          }

          // Smooth overall visibility fade (0 when touch/text-selection/outside viewport)
          const desiredVis = allowCustom && resolved.visible ? 1 : 0;
          currentVisibility = dampScalar(currentVisibility, desiredVis, 20, dt);

          if (rootRef.current) {
            rootRef.current.style.opacity =
              currentVisibility < 0.01 ? '0' : currentVisibility.toFixed(3);
          }

          // Update SVG Reticle + Core Dot without React re-renders
          if (allowCustom && currentVisibility > 0.01) {
            if (resolved.mode === 'page-transition' || resolved.mode === 'loading') {
              transitionAngle += dt * 4.2;
            } else {
              transitionAngle = 0;
            }

            const geom = resolveGeometrySpecs(
              resolved.mode,
              resolved.identity,
              vel.normalizedSpeed,
              vel.stretchRatio,
              transitionAngle,
            );

            curSpread = dampScalar(curSpread, geom.spread, 18, dt);
            curScaleX = dampScalar(curScaleX, geom.scaleX, 18, dt);
            curScaleY = dampScalar(curScaleY, geom.scaleY, 18, dt);
            curCoreScale = dampScalar(curCoreScale, geom.coreScale, 20, dt);

            // Dynamic subtle velocity tilt or concept rotation
            let targetRot = geom.rotDeg;
            if (resolved.mode === 'idle' && resolved.identity === 'weapons' && vel.speedPx > 140) {
              targetRot = clamp(vel.vxPx * 0.012, -14, 14);
            }
            curRotDeg = dampScalar(curRotDeg, targetRot, 16, dt);

            // Subtle dimensional jitter for Corrupted SMP ONLY during rapid movement/selection
            let glitchX = 0;
            let glitchY = 0;
            if (
              resolved.identity === 'corrupted' &&
              (resolved.mode === 'corruption-selection' || vel.normalizedSpeed > 0.35)
            ) {
              const amp = resolved.mode === 'corruption-selection' ? 1.15 : 0.7;
              glitchX = Math.sin(performance.now() * 0.045) * amp;
              glitchY = Math.cos(performance.now() * 0.052) * amp * 0.6;
            }

            if (coreRef.current) {
              const coreDiamond =
                resolved.identity === 'weapons' || resolved.identity === 'corrupted'
                  ? 'rotate(45deg)'
                  : '';
              coreRef.current.style.transform = `translate3d(${(vel.clientX + glitchX).toFixed(1)}px, ${(vel.clientY + glitchY).toFixed(1)}px, 0) scale(${curCoreScale.toFixed(2)}) ${coreDiamond}`;
              coreRef.current.style.backgroundColor =
                resolved.identity === 'rules' ? '#E4E0EC' : strokeColor;
            }

            if (reticleWrapRef.current) {
              reticleWrapRef.current.style.transform = `translate3d(${vel.smoothX.toFixed(1)}px, ${vel.smoothY.toFixed(1)}px, 0) rotate(${curRotDeg.toFixed(1)}deg) scale(${curScaleX.toFixed(3)}, ${curScaleY.toFixed(3)})`;
            }

            // Update 4 SVG corner brackets smoothly around center (32, 32)
            const s = curSpread;
            const arm =
              resolved.identity === 'rules'
                ? 3.2
                : resolved.identity === 'ranked'
                  ? 5.8
                  : 5.2;
            const c = 32;
            const dPaths = [
              `M ${c - s} ${c - s + arm} L ${c - s} ${c - s} L ${c - s + arm} ${c - s}`,
              `M ${c + s - arm} ${c - s} L ${c + s} ${c - s} L ${c + s} ${c - s + arm}`,
              `M ${c + s} ${c + s - arm} L ${c + s} ${c + s} L ${c + s - arm} ${c + s}`,
              `M ${c - s + arm} ${c + s} L ${c - s} ${c + s} L ${c - s} ${c + s - arm}`,
            ];

            for (let i = 0; i < 4; i++) {
              const p = cornerRefs.current[i];
              if (!p) continue;
              p.setAttribute('d', dPaths[i]);
              p.setAttribute('stroke', strokeColor);
              p.setAttribute(
                'stroke-width',
                String(
                  resolved.mode === 'disabled'
                    ? 1
                    : profile.strokeWidth,
                ),
              );
              p.setAttribute(
                'stroke-opacity',
                resolved.identity === 'rules' && resolved.mode === 'idle'
                  ? '0.45'
                  : resolved.mode === 'disabled'
                    ? '0.45'
                    : '0.92',
              );
            }

            if (innerRingRef.current) {
              innerRingRef.current.setAttribute('stroke', strokeColor);
              innerRingRef.current.setAttribute(
                'stroke-opacity',
                geom.innerRingOpacity.toFixed(2),
              );
              innerRingRef.current.setAttribute(
                'r',
                (Math.max(4, curSpread * 0.62)).toFixed(1),
              );
            }

            // Toggle interior glyph elements cleanly
            if (glyphArrowRef.current) {
              glyphArrowRef.current.style.opacity =
                geom.glyphMode === 'arrow-ne' ? '1' : '0';
              glyphArrowRef.current.setAttribute('stroke', strokeColor);
            }
            if (glyphDragRef.current) {
              glyphDragRef.current.style.opacity =
                geom.glyphMode === 'drag' ? '1' : '0';
              glyphDragRef.current.setAttribute('stroke', strokeColor);
            }
            if (glyphZoomRef.current) {
              glyphZoomRef.current.style.opacity =
                geom.glyphMode === 'zoom' ? '1' : '0';
              glyphZoomRef.current.setAttribute('stroke', strokeColor);
            }
            if (glyphExplodeRef.current) {
              glyphExplodeRef.current.style.opacity =
                geom.glyphMode === 'explode' ? '1' : '0';
              glyphExplodeRef.current.setAttribute('stroke', strokeColor);
            }
            if (glyphCopyRef.current) {
              glyphCopyRef.current.style.opacity =
                geom.glyphMode === 'copy' ? '1' : '0';
              glyphCopyRef.current.setAttribute('stroke', strokeColor);
            }
            if (glyphDisabledRef.current) {
              glyphDisabledRef.current.style.opacity =
                geom.glyphMode === 'disabled' ? '0.8' : '0';
            }
            if (glyphOrbitRef.current) {
              glyphOrbitRef.current.style.opacity =
                geom.glyphMode === 'orbit' ? '0.9' : '0';
              glyphOrbitRef.current.setAttribute('stroke', strokeColor);
            }

            // Compact contextual label only when explicit label is active
            if (labelRef.current && labelTextRef.current) {
              const showLabel = Boolean(resolved.label);
              if (showLabel && resolved.label) {
                labelTextRef.current.textContent = resolved.label;
                labelRef.current.style.borderColor = hexWithAlpha(strokeColor, 0.35);
                labelRef.current.style.transform = `translate3d(${(vel.smoothX + 20).toFixed(1)}px, ${(vel.smoothY + 14).toFixed(1)}px, 0)`;
                labelRef.current.style.opacity = '1';
              } else {
                labelRef.current.style.opacity = '0';
              }
            }
          }

          // Pooled Canvas Layer: Velocity Trails + Click Feedback Pulses
          if (ctx && canvas) {
            const w = canvas.width / Math.min(window.devicePixelRatio || 1, 2);
            const h = canvas.height / Math.min(window.devicePixelRatio || 1, 2);
            ctx.clearRect(0, 0, w, h);

            // Spawn sparse hairline motion trail ONLY during rapid interaction (non-rules, non-touch, high velocity)
            if (
              allowCustom &&
              resolved.visible &&
              profile.maxTrailSegments > 0 &&
              vel.speedPx > 520 &&
              qualityLevel !== 'low'
            ) {
              if (lastTrailX > -500) {
                const segDist = Math.hypot(
                  vel.clientX - lastTrailX,
                  vel.clientY - lastTrailY,
                );
                if (segDist >= 8 && segDist < 220) {
                  if (trailPool.length >= MAX_TRAIL_POOL) {
                    trailPool.shift();
                  }
                  trailPool.push({
                    x0: lastTrailX,
                    y0: lastTrailY,
                    x1: vel.clientX,
                    y1: vel.clientY,
                    age: 0,
                    maxAge: 0.16,
                    color: strokeColor,
                  });
                }
              }
              lastTrailX = vel.clientX;
              lastTrailY = vel.clientY;
            } else {
              lastTrailX = vel.insideViewport ? vel.clientX : -999;
              lastTrailY = vel.insideViewport ? vel.clientY : -999;
            }

            for (let i = trailPool.length - 1; i >= 0; i--) {
              const seg = trailPool[i];
              seg.age += dt;
              if (seg.age >= seg.maxAge) {
                trailPool.splice(i, 1);
                continue;
              }
              const life = 1 - seg.age / seg.maxAge;
              ctx.beginPath();
              ctx.moveTo(seg.x0, seg.y0);
              ctx.lineTo(seg.x1, seg.y1);
              ctx.strokeStyle = hexWithAlpha(
                seg.color,
                life * profile.trailMaxAlpha,
              );
              ctx.lineWidth = 1.25;
              ctx.stroke();
            }

            // Render Click Pulses cleanly
            for (let i = pulsePool.length - 1; i >= 0; i--) {
              const p = pulsePool[i];
              p.age += dt;
              if (p.age >= p.duration) {
                pulsePool.splice(i, 1);
                continue;
              }
              const t = p.age / p.duration;
              const easeOut = 1 - Math.pow(1 - t, 3);
              const alpha = (1 - t) * 0.88;

              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.strokeStyle = hexWithAlpha(p.accentHex, alpha);
              ctx.fillStyle = hexWithAlpha(p.accentHex, alpha);

              if (p.kind === 'weapon-select') {
                // Reality Fracture crisp pixel fragments radiating sharply
                const count = 6;
                for (let k = 0; k < count; k++) {
                  const ang = (k / count) * Math.PI * 2 + 0.3;
                  const dist = 6 + easeOut * 22;
                  const px = Math.cos(ang) * dist;
                  const py = Math.sin(ang) * dist;
                  const sz = (1 - t) * 3.2;
                  ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
                }
                ctx.lineWidth = 1.2;
                const r = 6 + easeOut * 18;
                ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
              } else if (p.kind === 'corruption-select') {
                // Dimensional split diamonds
                const r = 7 + easeOut * 20;
                ctx.lineWidth = 1.3;
                ctx.rotate(Math.PI / 4);
                ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
                ctx.strokeStyle = hexWithAlpha('#F4F2F7', alpha * 0.5);
                const r2 = 4 + easeOut * 12;
                ctx.strokeRect(-r2 * 0.7, -r2 * 0.7, r2 * 1.4, r2 * 1.4);
              } else if (p.kind === 'rank-select') {
                // Metallic golden sweep arcs
                const r = 8 + easeOut * 20;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(0, 0, r, -0.7, 0.7);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(0, 0, r, Math.PI - 0.7, Math.PI + 0.7);
                ctx.stroke();
              } else if (p.kind === 'copy-success') {
                // Confirmation pulse frame + crisp check tick
                const r = 9 + easeOut * 17;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.stroke();
              } else {
                // Clean directional / tap pulse
                const r = 5 + easeOut * 16;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.stroke();
              }

              ctx.restore();
            }
          }
        },
      );

      interactionAccessibilityManager.setRendererHealthy(true);

      return () => {
        unsubPulses();
        unsubFrame();
        window.removeEventListener('resize', resizeCanvas);
      };
    } catch {
      interactionAccessibilityManager.setRendererHealthy(false);
    }
  }, [capabilities.isTouchDevice, capabilities.reducedMotion, qualityLevel]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[106]"
      aria-hidden="true"
    >
      {/* Pooled Canvas for Brief Click Pulses & High-Velocity Micro Trails */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0"
      />

      {/* Precision SVG Geometric Reticle + Center Core */}
      <div
        ref={rootRef}
        className="pointer-events-none fixed inset-0 opacity-0"
      >
        <div
          ref={reticleWrapRef}
          className="fixed top-0 left-0 -ml-[32px] -mt-[32px] h-[64px] w-[64px] will-change-transform"
        >
          <svg
            ref={svgRef}
            width="64"
            height="64"
            viewBox="0 0 64 64"
            fill="none"
          >
            {/* 4 Corner Morphing Brackets */}
            {[0, 1, 2, 3].map((idx) => (
              <path
                key={idx}
                ref={(el) => {
                  cornerRefs.current[idx] = el;
                }}
                d=""
                stroke="#F4F2F7"
                strokeWidth="1.25"
                strokeLinecap="square"
              />
            ))}

            {/* Subtle Inner Caliper Ring */}
            <circle
              ref={innerRingRef}
              cx="32"
              cy="32"
              r="7"
              stroke="#F4F2F7"
              strokeWidth="0.9"
              strokeOpacity="0"
            />

            {/* Orbit Dash Ring (Logo / Model Rotation / Transitions) */}
            <circle
              ref={glyphOrbitRef}
              cx="32"
              cy="32"
              r="11.5"
              stroke="#F4F2F7"
              strokeWidth="1"
              strokeDasharray="3.5 3.5"
              style={{ opacity: 0 }}
            />

            {/* Link Hover NE Directional Vector */}
            <path
              ref={glyphArrowRef}
              d="M28.5 35.5L35.5 28.5M35.5 28.5H30.5M35.5 28.5V33.5"
              stroke="#F4F2F7"
              strokeWidth="1.25"
              strokeLinecap="square"
              style={{ opacity: 0 }}
            />

            {/* Horizontal Drag Caliper Chevrons */}
            <path
              ref={glyphDragRef}
              d="M24 29L20.5 32L24 35M40 29L43.5 32L40 35"
              stroke="#F4F2F7"
              strokeWidth="1.25"
              strokeLinecap="square"
              style={{ opacity: 0 }}
            />

            {/* Zoom In/Out Precision Brackets */}
            <g ref={glyphZoomRef} style={{ opacity: 0 }}>
              <path d="M29 32H35M32 29V35" strokeWidth="1.2" />
            </g>

            {/* Exploded Inspection Outward Axes */}
            <g ref={glyphExplodeRef} style={{ opacity: 0 }}>
              <path
                d="M25 25L28 28M39 25L36 28M39 39L36 36M25 39L28 36"
                strokeWidth="1.2"
              />
            </g>

            {/* Copy IP Dual Frame */}
            <g ref={glyphCopyRef} style={{ opacity: 0 }}>
              <rect x="29.5" y="29.5" width="5.5" height="5.5" strokeWidth="1.15" />
              <path d="M33.5 27.5H27.5V33.5" strokeWidth="1.15" />
            </g>

            {/* Disabled Subtle Strike */}
            <line
              ref={glyphDisabledRef}
              x1="26"
              y1="38"
              x2="38"
              y2="26"
              stroke="#7A7682"
              strokeWidth="1.2"
              style={{ opacity: 0 }}
            />
          </svg>
        </div>

        {/* Instantaneous Core Anchor */}
        <div
          ref={coreRef}
          className="fixed top-0 left-0 -ml-[2px] -mt-[2px] h-[4px] w-[4px] bg-[#F4F2F7] will-change-transform"
        />

        {/* Compact Label Tag (shown only for explicit contextual targets) */}
        <div
          ref={labelRef}
          className="fixed top-0 left-0 opacity-0 border border-white/20 bg-[#08070B]/92 px-2 py-0.5 transition-opacity duration-150 will-change-transform"
        >
          <span
            ref={labelTextRef}
            className="font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[#F4F2F7] whitespace-nowrap"
          />
        </div>
      </div>

      {/* Transient Post-Clipboard Success Tag */}
      <div
        ref={toastRef}
        className="fixed top-0 left-0 opacity-0 border bg-[#08070B]/95 px-2 py-0.5 transition-opacity duration-200 will-change-transform"
      >
        <span
          ref={toastTextRef}
          className="font-mono-tech text-[9px] uppercase tracking-[0.16em] text-[#F4F2F7] whitespace-nowrap"
        />
      </div>
    </div>
  );
};
