import * as THREE from 'three';
import type { WeaponFractureMotionParams } from '../../data/arsenalProfilesRegistry';
import type { SurfaceFragmentCloud } from './WeaponAssetManager';

export const FRACTURE_POOL_CAPACITY = 3200;

const FRACTURE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aStartPos;
  attribute vec3 aStartNorm;
  attribute vec3 aStartColor;
  attribute vec3 aEndPos;
  attribute vec3 aEndNorm;
  attribute vec3 aEndColor;
  attribute vec4 aSeed;

  uniform float uProgress;
  uniform float uTime;
  uniform float uPatternIndex;
  uniform float uSpreadRadius;
  uniform float uSwirlTurns;
  uniform float uAxialStretch;
  uniform float uVerticalLift;
  uniform float uSnappingSharpness;
  uniform float uTurbulenceFreq;
  uniform float uPixelSize;
  uniform float uIsArrivalMode; // 0 = weapon fracture transition, 1 = arrival reconstruct/shatter
  uniform float uArrivalShatter; // 0 = gather into logo, 1 = shatter outward

  varying vec3 vColor;
  varying float vEmissivePeak;
  varying float vAlpha;

  vec3 rotateY(vec3 v, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
  }

  vec3 rotateZ(vec3 v, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
  }

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);
    // Bell envelope peaking mid-transition while cleanly resting at 0 at endpoints
    float burst = sin(p * 3.14159265);
    float easeInOut = p * p * (3.0 - 2.0 * p);

    // Deterministic voxel jitter / orientation
    vec3 rndSigned = aSeed.xyz * 2.0 - 1.0;
    float phase = aSeed.w * 6.2831853;
    float pIdx = floor(uPatternIndex + 0.5);

    vec3 basePos;
    vec3 baseCol;
    vec3 disp = vec3(0.0);
    vec3 boxScale = vec3(uPixelSize);
    float alpha = 1.0;

    if (uIsArrivalMode > 0.5) {
      if (uArrivalShatter < 0.5) {
        // Phase A: Scattered illuminated pixels reconstruct official Weapons SMP logo
        float stagger = clamp((p - aSeed.w * 0.42) / 0.58, 0.0, 1.0);
        float gather = 1.0 - pow(1.0 - stagger, 3.0);
        vec3 scatterOrigin = vec3(
          rndSigned.x * 4.4,
          rndSigned.y * 3.1,
          -1.8 + aSeed.z * 3.4
        );
        basePos = mix(scatterOrigin, aEndPos, gather);
        baseCol = aEndColor;
        boxScale *= mix(0.65, 1.35, gather);
        alpha = smoothstep(0.0, 0.25, stagger);
      } else {
        // Phase B: Reconstructed logo separates cleanly into controlled depth fragments toward camera
        float stagger = clamp((p - aSeed.x * 0.25) / 0.75, 0.0, 1.0);
        float shatter = stagger * stagger;
        vec3 outVec = normalize(vec3(aEndPos.x * 1.4 + rndSigned.x * 0.55, aEndPos.y + rndSigned.y * 0.45, 1.6 + aSeed.z));
        basePos = aEndPos + outVec * (shatter * 4.8);
        baseCol = aEndColor;
        boxScale *= (1.35 - shatter * 0.95);
        alpha = 1.0 - smoothstep(0.65, 1.0, shatter);
      }
      vEmissivePeak = burst * 0.45;
    } else {
      // Weapon -> Weapon Reality Fracture across 33 distinct pattern algorithms
      float snapExp = mix(0.95, 2.4, clamp(uSnappingSharpness / 3.5, 0.0, 1.0));
      float localDelay = aSeed.w * 0.26;
      float localP = clamp((p - localDelay) / (1.0 - localDelay), 0.0, 1.0);
      float morph = pow(localP, snapExp);
      morph = morph * morph * (3.0 - 2.0 * morph);

      basePos = mix(aStartPos, aEndPos, morph);
      baseCol = mix(aStartColor, aEndColor, morph);

      float env = sin(localP * 3.14159265);
      vec3 normMix = normalize(mix(aStartNorm, aEndNorm, morph) + vec3(0.0001));
      float swirlAng = env * uSwirlTurns * 6.2831853 + phase * 0.35;

      // Pattern families tuned uniquely for each of the 33 weapons
      if (pIdx == 0.0 || pIdx == 16.0) {
        // 01 Weaving / 17 Web Axe: silk filament sine threads
        float strand = sin(aStartPos.y * uTurbulenceFreq + uTime * 4.0 + phase);
        disp = vec3(strand * 0.75, cos(phase + p * 5.0) * 0.28, rndSigned.z * 0.5) * uSpreadRadius * env;
        boxScale.y *= mix(1.0, uAxialStretch, env);
      } else if (pIdx == 1.0 || pIdx == 6.0 || pIdx == 20.0) {
        // 02 Resistance / 07 Haste / 21 Ban Hammer: monolithic orthogonal stepping & slam
        vec3 stepped = floor(rndSigned * 4.0) * 0.25;
        disp = stepped * uSpreadRadius * env + vec3(0.0, uVerticalLift * env, 0.0);
        boxScale *= mix(0.9, 1.5, env);
      } else if (pIdx == 2.0 || pIdx == 8.0) {
        // 03 Speed / 09 Dash: high-speed slipstream streaks
        float lane = (aSeed.y - 0.5) * 2.0;
        disp = vec3((localP - 0.5) * uSpreadRadius * 1.45 * sign(rndSigned.x + 0.01), lane * 0.55, rndSigned.z * 0.45) * env;
        boxScale.x *= mix(1.0, uAxialStretch * 1.4, env);
      } else if (pIdx == 9.0 || pIdx == 17.0) {
        // 10 Voidfang / 18 Gravity Axe: singularity inward pinch then vortex orbital snap
        float pinch = 1.0 - env * 0.85;
        basePos *= mix(1.0, pinch, env);
        disp = rotateY(vec3(rndSigned.x * 0.9, rndSigned.y * 0.2, rndSigned.z * 0.9), swirlAng * 1.6) * uSpreadRadius * 0.55 * env;
      } else if (pIdx == 10.0 || pIdx == 15.0 || pIdx == 19.0) {
        // 11 Stormbreaker / 16 Lightning / 20 Dash Mace: stepped branching electrical arcs
        float stepQuant = floor(localP * 7.0) / 7.0;
        vec3 zig = vec3(sin(stepQuant * 19.0 + phase), cos(stepQuant * 13.0 + phase), sin(stepQuant * 23.0)) * 0.55;
        disp = (normMix * 0.65 + zig) * uSpreadRadius * env;
        boxScale.y *= mix(1.0, uAxialStretch, env);
      } else if (pIdx == 11.0 || pIdx == 25.0 || pIdx == 32.0) {
        // 12 Freeze / 26 Fortune / 33 Omen: crisp crystalline radial facet shatter & geometric snap
        vec3 dir = normalize(vec3(aStartPos.x, aStartPos.y * 0.6, aStartPos.z + rndSigned.z * 0.4) + 0.001);
        disp = dir * uSpreadRadius * (0.45 + 0.65 * aSeed.x) * env;
        disp = rotateZ(disp, floor(env * 4.0) * 0.35);
      } else if (pIdx == 13.0 || pIdx == 21.0 || pIdx == 26.0) {
        // 14 Fire Shield / 22 Smelter / 27 Flame Blade: upward thermal mirage convection
        float rise = env * uVerticalLift + pow(env, 1.5) * aSeed.y * 0.8;
        disp = vec3(sin(phase + localP * 8.0) * 0.55, rise, cos(phase + localP * 8.0) * 0.55) * uSpreadRadius * 0.72;
      } else if (pIdx == 18.0) {
        // 19 Grapple Bow: tensioned ballistic parabolic arc trajectories
        float arcHeight = 4.0 * localP * (1.0 - localP) * uVerticalLift * 2.1;
        disp = vec3(rndSigned.x * 0.45 * env, arcHeight, rndSigned.z * 0.45 * env) * uSpreadRadius * 0.7;
        boxScale.z *= mix(1.0, uAxialStretch, env);
      } else if (pIdx == 27.0 || pIdx == 30.0) {
        // 28 Bloom Blade / 31 Tidebreaker: laminar swirling fluid / petal currents
        vec3 curl = vec3(
          sin(aStartPos.y * uTurbulenceFreq + swirlAng),
          cos(aStartPos.x * uTurbulenceFreq + localP * 4.0) * 0.45,
          cos(aStartPos.y * uTurbulenceFreq + swirlAng)
        );
        disp = curl * uSpreadRadius * 0.68 * env + vec3(0.0, uVerticalLift * env * 0.6, 0.0);
      } else if (pIdx == 28.0 || pIdx == 29.0 || pIdx == 31.0) {
        // 29 Ancient Blade / 30 Dragonrend / 32 Wither Symbiote: sculk creeping / dimensional rift tendrils
        float wave = smoothstep(0.0, 1.0, localP * 1.4 - (aStartPos.y + 0.9) * 0.32);
        vec3 tendril = rotateY(vec3(rndSigned.x * 0.8, (aSeed.y - 0.3) * 0.9, rndSigned.z * 0.8), swirlAng);
        disp = tendril * uSpreadRadius * sin(wave * 3.14159) * 0.85;
        boxScale.y *= mix(1.0, uAxialStretch * 0.9, env);
      } else {
        // Remaining bespoke swirl + vertical/radial profiles (04, 05, 06, 08, 13, 15, 23, 24, 25)
        vec3 radial = rotateY(normMix * 0.7 + rndSigned * 0.55, swirlAng);
        disp = radial * uSpreadRadius * 0.72 * env + vec3(0.0, uVerticalLift * env, 0.0);
        boxScale.y *= mix(1.0, 0.7 + uAxialStretch * 0.5, env);
      }

      basePos += disp;
      boxScale *= (0.32 + env * 0.92);
      vEmissivePeak = env * 0.48;
      // Clean fade in/out right near endpoints so voxel burst seamlessly leaves solid GLB mesh
      alpha = smoothstep(0.0, 0.14, burst) * 0.84;
    }

    vec3 localVertex = position * boxScale;
    vec3 worldPos = basePos + localVertex;

    vColor = baseCol;
    vAlpha = alpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uAccentColor;
  uniform vec3 uGlowColor;

  varying vec3 vColor;
  varying float vEmissivePeak;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec3 col = mix(vColor, mix(uAccentColor, uGlowColor, 0.45), vEmissivePeak * 0.52);
    // Slight contrast lift so dark sculk/obsidian fragments remain crisp against #000000
    col += vEmissivePeak * uGlowColor * 0.25;
    gl_FragColor = vec4(col, vAlpha);
  }
`;

export interface RealityFractureResources {
  mesh: THREE.InstancedMesh;
  configureArrivalLogo: (
    logoCloud: SurfaceFragmentCloud,
    budgetCount: number,
    isShatter: boolean,
  ) => void;
  configureWeaponTransition: (
    fromCloud: SurfaceFragmentCloud | null,
    toCloud: SurfaceFragmentCloud | null,
    budgetCount: number,
  ) => void;
  updateFrame: (params: {
    active: boolean;
    progress: number;
    elapsedSec: number;
    fracture: WeaponFractureMotionParams;
    accentHex: string;
    glowHex: string;
    isArrivalMode: boolean;
    isArrivalShatter: boolean;
  }) => void;
  dispose: () => void;
}

export function createRealityFractureEngine(): RealityFractureResources {
  const unitGeo = new THREE.BoxGeometry(1, 1, 1);

  const aStartPos = new Float32Array(FRACTURE_POOL_CAPACITY * 3);
  const aStartNorm = new Float32Array(FRACTURE_POOL_CAPACITY * 3);
  const aStartColor = new Float32Array(FRACTURE_POOL_CAPACITY * 3);
  const aEndPos = new Float32Array(FRACTURE_POOL_CAPACITY * 3);
  const aEndNorm = new Float32Array(FRACTURE_POOL_CAPACITY * 3);
  const aEndColor = new Float32Array(FRACTURE_POOL_CAPACITY * 3);
  const aSeed = new Float32Array(FRACTURE_POOL_CAPACITY * 4);

  const startPosAttr = new THREE.InstancedBufferAttribute(aStartPos, 3);
  const startNormAttr = new THREE.InstancedBufferAttribute(aStartNorm, 3);
  const startColAttr = new THREE.InstancedBufferAttribute(aStartColor, 3);
  const endPosAttr = new THREE.InstancedBufferAttribute(aEndPos, 3);
  const endNormAttr = new THREE.InstancedBufferAttribute(aEndNorm, 3);
  const endColAttr = new THREE.InstancedBufferAttribute(aEndColor, 3);
  const seedAttr = new THREE.InstancedBufferAttribute(aSeed, 4);

  unitGeo.setAttribute('aStartPos', startPosAttr);
  unitGeo.setAttribute('aStartNorm', startNormAttr);
  unitGeo.setAttribute('aStartColor', startColAttr);
  unitGeo.setAttribute('aEndPos', endPosAttr);
  unitGeo.setAttribute('aEndNorm', endNormAttr);
  unitGeo.setAttribute('aEndColor', endColAttr);
  unitGeo.setAttribute('aSeed', seedAttr);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uPatternIndex: { value: 0 },
      uSpreadRadius: { value: 2.0 },
      uSwirlTurns: { value: 1.2 },
      uAxialStretch: { value: 1.4 },
      uVerticalLift: { value: 0.3 },
      uSnappingSharpness: { value: 2.0 },
      uTurbulenceFreq: { value: 3.0 },
      uPixelSize: { value: 0.024 },
      uAccentColor: { value: new THREE.Color('#E0A45B') },
      uGlowColor: { value: new THREE.Color('#FFE7D9') },
      uIsArrivalMode: { value: 0 },
      uArrivalShatter: { value: 0 },
    },
    vertexShader: FRACTURE_VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.InstancedMesh(unitGeo, material, FRACTURE_POOL_CAPACITY);
  mesh.name = 'reality_fracture_pool';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.count = 0;

  // Initialize identity instance matrices once (positioning is handled strictly in GPU shader)
  const ident = new THREE.Matrix4();
  for (let i = 0; i < FRACTURE_POOL_CAPACITY; i++) {
    mesh.setMatrixAt(i, ident);
  }
  mesh.instanceMatrix.needsUpdate = true;

  const configureArrivalLogo = (
    logoCloud: SurfaceFragmentCloud,
    budgetCount: number,
  ) => {
    const count = Math.min(FRACTURE_POOL_CAPACITY, Math.max(1, budgetCount));
    const srcCount = Math.max(1, logoCloud.count);

    for (let i = 0; i < count; i++) {
      const s = i % srcCount;
      const i3 = i * 3;
      const s3 = s * 3;
      const i4 = i * 4;
      const s4 = s * 4;

      aEndPos[i3] = logoCloud.positions[s3];
      aEndPos[i3 + 1] = logoCloud.positions[s3 + 1];
      aEndPos[i3 + 2] = logoCloud.positions[s3 + 2];

      aEndNorm[i3] = 0;
      aEndNorm[i3 + 1] = 0;
      aEndNorm[i3 + 2] = 1;

      aEndColor[i3] = logoCloud.colors[s3];
      aEndColor[i3 + 1] = logoCloud.colors[s3 + 1];
      aEndColor[i3 + 2] = logoCloud.colors[s3 + 2];

      aSeed[i4] = logoCloud.seeds[s4];
      aSeed[i4 + 1] = logoCloud.seeds[s4 + 1];
      aSeed[i4 + 2] = logoCloud.seeds[s4 + 2];
      aSeed[i4 + 3] = logoCloud.seeds[s4 + 3];
    }

    endPosAttr.needsUpdate = true;
    endNormAttr.needsUpdate = true;
    endColAttr.needsUpdate = true;
    seedAttr.needsUpdate = true;
    mesh.count = count;
  };

  const configureWeaponTransition = (
    fromCloud: SurfaceFragmentCloud | null,
    toCloud: SurfaceFragmentCloud | null,
    budgetCount: number,
  ) => {
    const activeFrom = fromCloud ?? toCloud;
    const activeTo = toCloud ?? fromCloud;
    if (!activeFrom || !activeTo) return;

    const count = Math.min(FRACTURE_POOL_CAPACITY, Math.max(1, budgetCount));
    const nFrom = Math.max(1, activeFrom.count);
    const nTo = Math.max(1, activeTo.count);

    for (let i = 0; i < count; i++) {
      const fIdx = Math.floor((i * nFrom) / count) % nFrom;
      const tIdx = Math.floor((i * nTo) / count) % nTo;

      const i3 = i * 3;
      const f3 = fIdx * 3;
      const t3 = tIdx * 3;
      const i4 = i * 4;
      const f4 = fIdx * 4;

      aStartPos[i3] = activeFrom.positions[f3];
      aStartPos[i3 + 1] = activeFrom.positions[f3 + 1];
      aStartPos[i3 + 2] = activeFrom.positions[f3 + 2];

      aStartNorm[i3] = activeFrom.normals[f3];
      aStartNorm[i3 + 1] = activeFrom.normals[f3 + 1];
      aStartNorm[i3 + 2] = activeFrom.normals[f3 + 2];

      aStartColor[i3] = activeFrom.colors[f3];
      aStartColor[i3 + 1] = activeFrom.colors[f3 + 1];
      aStartColor[i3 + 2] = activeFrom.colors[f3 + 2];

      aEndPos[i3] = activeTo.positions[t3];
      aEndPos[i3 + 1] = activeTo.positions[t3 + 1];
      aEndPos[i3 + 2] = activeTo.positions[t3 + 2];

      aEndNorm[i3] = activeTo.normals[t3];
      aEndNorm[i3 + 1] = activeTo.normals[t3 + 1];
      aEndNorm[i3 + 2] = activeTo.normals[t3 + 2];

      aEndColor[i3] = activeTo.colors[t3];
      aEndColor[i3 + 1] = activeTo.colors[t3 + 1];
      aEndColor[i3 + 2] = activeTo.colors[t3 + 2];

      aSeed[i4] = activeFrom.seeds[f4];
      aSeed[i4 + 1] = activeFrom.seeds[f4 + 1];
      aSeed[i4 + 2] = activeFrom.seeds[f4 + 2];
      aSeed[i4 + 3] = activeFrom.seeds[f4 + 3];
    }

    startPosAttr.needsUpdate = true;
    startNormAttr.needsUpdate = true;
    startColAttr.needsUpdate = true;
    endPosAttr.needsUpdate = true;
    endNormAttr.needsUpdate = true;
    endColAttr.needsUpdate = true;
    seedAttr.needsUpdate = true;
    mesh.count = count;
  };

  const updateFrame = (params: {
    active: boolean;
    progress: number;
    elapsedSec: number;
    fracture: WeaponFractureMotionParams;
    accentHex: string;
    glowHex: string;
    isArrivalMode: boolean;
    isArrivalShatter: boolean;
  }) => {
    if (!params.active || mesh.count === 0) {
      mesh.visible = false;
      return;
    }

    mesh.visible = true;
    const u = material.uniforms;
    u.uProgress.value = params.progress;
    u.uTime.value = params.elapsedSec;
    u.uPatternIndex.value = params.fracture.patternIndex;
    u.uSpreadRadius.value = params.fracture.spreadRadius;
    u.uSwirlTurns.value = params.fracture.swirlTurns;
    u.uAxialStretch.value = params.fracture.axialStretch;
    u.uVerticalLift.value = params.fracture.verticalLift;
    u.uSnappingSharpness.value = params.fracture.snappingSharpness;
    u.uTurbulenceFreq.value = params.fracture.turbulenceFreq;
    u.uPixelSize.value = params.isArrivalMode ? 0.024 : 0.018;
    (u.uAccentColor.value as THREE.Color).set(params.accentHex);
    (u.uGlowColor.value as THREE.Color).set(params.glowHex);
    u.uIsArrivalMode.value = params.isArrivalMode ? 1 : 0;
    u.uArrivalShatter.value = params.isArrivalShatter ? 1 : 0;
  };

  const dispose = () => {
    unitGeo.dispose();
    material.dispose();
  };

  return {
    mesh,
    configureArrivalLogo,
    configureWeaponTransition,
    updateFrame,
    dispose,
  };
}
