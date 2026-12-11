import * as THREE from 'three';

const MAX_LABEL_CACHE = 18;

export interface ReactiveTypographyResources {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  setLabel: (label: string, subtitle?: string) => void;
  updateUniforms: (params: {
    elapsedSec: number;
    velocity: number;
    pointerX: number;
    pointerY: number;
    transitionProgress: number;
    accentHex: string;
    opacity: number;
    depthBend: number;
  }) => void;
  dispose: () => void;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uVelocity;
  uniform vec2 uPointer;
  uniform float uDepthBend;
  uniform float uTime;

  varying vec2 vUv;
  varying float vEdge;

  void main() {
    vUv = uv;
    vEdge = abs(uv.x - 0.5) * 2.0;

    vec3 pos = position;
    // Dynamic depth curvature reacting to pointer movement and scroll velocity
    float arcFactor = (uv.x - 0.5) * 2.0;
    pos.z += (arcFactor * arcFactor) * uDepthBend;
    pos.x += (uv.x - 0.5) * clamp(abs(uVelocity) * 0.22, 0.0, 0.72);
    pos.x += (uv.y - 0.5) * clamp(uVelocity * 0.08, -0.35, 0.35);

    // Subtle spatial breathing & pointer parallax tilt
    pos.x -= uPointer.x * 0.22;
    pos.y -= uPointer.y * 0.12 + sin(uTime * 0.65 + arcFactor * 1.4) * 0.025;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTransition;
  uniform float uVelocity;
  uniform vec2 uPointer;
  uniform vec3 uAccentColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec2 vUv;
  varying float vEdge;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    if (uOpacity <= 0.005) discard;

    // Velocity-driven micro horizontal stretch / slice
    vec2 sampleUv = vUv;
    float velStretch = clamp(abs(uVelocity) * 0.012, 0.0, 0.045);
    sampleUv.x = 0.5 + (sampleUv.x - 0.5) * (1.0 - velStretch);

    // Smooth directional editorial wipe during transitions (zero coarse grid holes)
    float revealMask = 1.0;
    if (uTransition < 0.995) {
      float edgeDist = abs(sampleUv.x - 0.5) * 1.45;
      float front = uTransition * 1.65 - 0.15;
      revealMask = smoothstep(edgeDist - 0.22, edgeDist + 0.08, front);
      if (revealMask <= 0.01) discard;
    }

    vec4 tex = texture2D(uMap, sampleUv);
    if (tex.a < 0.04) discard;

    // Directional grazing highlight from pointer & subtle accent edge inflection
    float pointerBeam = exp(-distance(vUv, vec2(0.5 + uPointer.x * 0.28, 0.5 - uPointer.y * 0.22)) * 2.1);
    vec3 baseWhite = mix(vec3(0.86, 0.87, 0.9), vec3(1.0), pointerBeam * 0.65);
    float accentGlow = smoothstep(0.35, 0.95, 1.0 - tex.a) * 0.5 + pointerBeam * 0.2;
    vec3 finalCol = mix(baseWhite, uAccentColor, clamp(accentGlow * 0.35, 0.0, 0.45));

    // Gentle distance attenuation at outer wing curvature
    float wingFade = 1.0 - smoothstep(0.75, 1.0, vEdge) * 0.48;
    float alpha = tex.a * uOpacity * wingFade * revealMask;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

function renderLabelToTexture(
  label: string,
  subtitle?: string,
): THREE.CanvasTexture {
  const width = 2048;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const upper = label.toUpperCase();

    // Condensed display sizing tuned so long weapon names (e.g., "LUMBERJACK AXE", "WITHER SYMBIOTE") fit cleanly
    const fontSize =
      upper.length <= 9
        ? 300
        : upper.length <= 13
          ? 248
          : upper.length <= 17
            ? 205
            : 176;

    ctx.font = `700 ${fontSize}px "Pixelify Sans", "Silkscreen", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';

    const centerY = subtitle ? height * 0.45 : height * 0.52;
    ctx.fillText(upper, width * 0.5, centerY, width * 0.92);

    if (subtitle) {
      ctx.font = '500 34px "IBM Plex Mono", monospace';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fillText(subtitle.toUpperCase(), width * 0.5, height * 0.82, width * 0.84);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an actual 3D curved cylindrical arc surface positioned inside the Three.js scene
 * behind the foreground weapons so foreground 3D geometry genuinely passes in front of and occludes
 * the living background typography.
 */
function buildCurvedCycloramaGeometry(
  arcWidth = 9.2,
  arcHeight = 2.35,
  arcRadius = 7.4,
): THREE.BufferGeometry {
  const segX = 64;
  const segY = 8;
  const geo = new THREE.PlaneGeometry(arcWidth, arcHeight, segX, segY);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const theta = x / arcRadius;
    const curvedX = Math.sin(theta) * arcRadius;
    // Curve gently backward in Z at wings so it mirrors the dark spatial archive curvature behind center weapon
    const curvedZ = -(1.0 - Math.cos(theta)) * arcRadius * 0.85;
    pos.setX(i, curvedX);
    pos.setZ(i, curvedZ);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function createReactiveTypographyEngine(): ReactiveTypographyResources {
  const geometry = buildCurvedCycloramaGeometry();
  const textureCache = new Map<string, { tex: THREE.CanvasTexture; usedAt: number }>();

  const initialTex = renderLabelToTexture('ARSENAL X');
  textureCache.set('ARSENAL X|', { tex: initialTex, usedAt: performance.now() });

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: initialTex },
      uVelocity: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccentColor: { value: new THREE.Color('#E0A45B') },
      uTransition: { value: 1 },
      uOpacity: { value: 0 },
      uDepthBend: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
  });

  let currentKey = 'ARSENAL X|';
  let fontRefreshAttached = false;

  const getOrCreateTex = (label: string, subtitle?: string): THREE.CanvasTexture => {
    const key = `${label}|${subtitle ?? ''}`;
    const found = textureCache.get(key);
    if (found) {
      found.usedAt = performance.now();
      return found.tex;
    }

    if (textureCache.size >= MAX_LABEL_CACHE) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, v] of textureCache.entries()) {
        if (k !== currentKey && v.usedAt < oldestTime) {
          oldestTime = v.usedAt;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        textureCache.get(oldestKey)?.tex.dispose();
        textureCache.delete(oldestKey);
      }
    }

    const tex = renderLabelToTexture(label, subtitle);
    textureCache.set(key, { tex, usedAt: performance.now() });
    return tex;
  };

  if (typeof document !== 'undefined' && document.fonts?.ready && !fontRefreshAttached) {
    fontRefreshAttached = true;
    void document.fonts.ready.then(() => {
      // Clear pre-font fallback renders once Pixelify Sans finishes loading
      const [curLabel, curSub] = currentKey.split('|');
      for (const [k, v] of textureCache.entries()) {
        v.tex.dispose();
        textureCache.delete(k);
      }
      const refreshed = getOrCreateTex(curLabel || 'ARSENAL X', curSub || undefined);
      material.uniforms.uMap.value = refreshed;
    });
  }

  const setLabel = (label: string, subtitle?: string) => {
    const key = `${label}|${subtitle ?? ''}`;
    if (key === currentKey) return;
    currentKey = key;
    material.uniforms.uMap.value = getOrCreateTex(label, subtitle);
  };

  const updateUniforms = (params: {
    elapsedSec: number;
    velocity: number;
    pointerX: number;
    pointerY: number;
    transitionProgress: number;
    accentHex: string;
    opacity: number;
    depthBend: number;
  }) => {
    const u = material.uniforms;
    u.uTime.value = params.elapsedSec;
    u.uVelocity.value = params.velocity;
    (u.uPointer.value as THREE.Vector2).set(params.pointerX, params.pointerY);
    (u.uAccentColor.value as THREE.Color).set(params.accentHex);
    u.uTransition.value = params.transitionProgress;
    u.uOpacity.value = params.opacity;
    u.uDepthBend.value = params.depthBend;
  };

  const dispose = () => {
    geometry.dispose();
    material.dispose();
    for (const v of textureCache.values()) {
      v.tex.dispose();
    }
    textureCache.clear();
  };

  return {
    geometry,
    material,
    setLabel,
    updateUniforms,
    dispose,
  };
}
