import * as THREE from 'three';
import type { QualityLevel } from '../../types/brand';

export interface LogoReconstructionUniforms {
  uReveal: { value: number };
  uEdgeEnergy: { value: number };
  uSweep: { value: number };
  uDispAmt: { value: number };
  uTime: { value: number };
}

export interface RivalzLogoMaterialSet {
  rivalzTriplet: [THREE.Material, THREE.Material, THREE.Material];
  smpTriplet: [THREE.Material, THREE.Material, THREE.Material];
  blackOutline: THREE.Material;
  purpleBorder: THREE.Material;
  rivalzFront: THREE.MeshPhysicalMaterial;
  rivalzSide: THREE.MeshStandardMaterial;
  rivalzBevel: THREE.MeshPhysicalMaterial;
  smpFront: THREE.MeshPhysicalMaterial;
  purpleBorderMat: THREE.MeshStandardMaterial;
  reconstructionUniforms: LogoReconstructionUniforms;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Injects deterministic custom GLSL reconstruction & light-sweep behavior
 * into Three.js PBR materials while reducing strictly to identity at uReveal=1, uSweep=0.
 */
function attachReconstructionShader(
  material: THREE.Material,
  sharedUniforms: LogoReconstructionUniforms,
): void {
  material.customProgramCacheKey = () => 'rivalz-logo-recon-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uReveal = sharedUniforms.uReveal;
    shader.uniforms.uEdgeEnergy = sharedUniforms.uEdgeEnergy;
    shader.uniforms.uSweep = sharedUniforms.uSweep;
    shader.uniforms.uDispAmt = sharedUniforms.uDispAmt;
    shader.uniforms.uTime = sharedUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float uReveal;
        uniform float uDispAmt;
        uniform float uTime;
        varying vec3 vReconPos;
        void main() {`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vReconPos = transformed.xyz;
        if (uDispAmt > 0.0005) {
          vec3 blockQuant = floor(transformed.xyz * 10.0) / 10.0;
          float cellSeed = fract(sin(dot(blockQuant.xy, vec2(12.9898, 78.233))) * 43758.5453);
          float phaseWave = sin(uTime * 2.4 + cellSeed * 6.2831);
          transformed.z += (cellSeed - 0.35 + phaseWave * 0.08) * uDispAmt * 0.42;
          transformed.xy += vec2(cellSeed - 0.5, fract(cellSeed * 7.13) - 0.5) * uDispAmt * 0.14;
        }`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform float uReveal;
        uniform float uEdgeEnergy;
        uniform float uSweep;
        uniform float uTime;
        varying vec3 vReconPos;
        void main() {`,
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        #include <dithering_fragment>
        if (uReveal < 0.999 || uSweep > 0.001) {
          float diag = clamp((vReconPos.x * 0.17 + vReconPos.y * 0.36 + 0.52), 0.0, 1.0);
          vec2 pxCell = floor(vReconPos.xy * 16.0);
          float pxNoise = fract(sin(dot(pxCell, vec2(12.9898, 78.233))) * 43758.5453);
          float sweepFront = uReveal * 1.38 - diag * 0.72 - pxNoise * 0.24;
          float matMask = smoothstep(-0.08, 0.18, sweepFront);

          float edgePulse = smoothstep(0.24, 0.0, abs(sweepFront)) * uEdgeEnergy;
          vec3 voidDark = vec3(0.0196, 0.0196, 0.0275);
          vec3 violetEdge = vec3(0.68, 0.26, 1.0);

          float dormantRim = (1.0 - matMask)
            * pow(1.0 - clamp(abs(vReconPos.z) * 1.25, 0.0, 1.0), 1.4)
            * (0.25 + 0.75 * smoothstep(0.3, 0.9, pxNoise))
            * uEdgeEnergy * 0.18;

          gl_FragColor.rgb = mix(voidDark + violetEdge * dormantRim, gl_FragColor.rgb, matMask);
          gl_FragColor.rgb += violetEdge * edgePulse * 0.85;

          if (uSweep > 0.001 && uSweep < 0.999) {
            float diagCoord = vReconPos.x * 0.28 + vReconPos.y * 0.42;
            float beamCenter = mix(-1.25, 1.35, uSweep);
            float beamDist = abs(diagCoord - beamCenter);
            float beamGlow = exp(-beamDist * beamDist * 18.0) * sin(uSweep * 3.14159265);
            gl_FragColor.rgb += vec3(0.86, 0.68, 1.0) * beamGlow * 0.36;
          }
        }`,
      );
  };
}

/**
 * Crisp high-resolution RIVALZ front surface (sRGB).
 * Uses pure GPU-friendly vector gradients & polygon sheen (zero slow nested fillRect loops).
 */
function createRivalzSurfaceTexture(
  width: number,
  height: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#D46EFF');
    grad.addColorStop(0.16, '#AD3BFF');
    grad.addColorStop(0.44, '#8824F0');
    grad.addColorStop(0.72, '#6214C7');
    grad.addColorStop(1.0, '#360978');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const magentaGlow = ctx.createLinearGradient(0, height * 0.45, 0, height * 0.92);
    magentaGlow.addColorStop(0.0, 'rgba(224, 64, 251, 0.0)');
    magentaGlow.addColorStop(0.45, 'rgba(218, 62, 248, 0.28)');
    magentaGlow.addColorStop(1.0, 'rgba(54, 9, 120, 0.0)');
    ctx.fillStyle = magentaGlow;
    ctx.fillRect(0, height * 0.45, width, height * 0.47);

    const drawCrystalBeam = (
      xTop: number,
      wTop: number,
      slant: number,
      alphaPeak: number,
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xTop * width, 0);
      ctx.lineTo((xTop + wTop) * width, 0);
      ctx.lineTo((xTop + wTop + slant) * width, height);
      ctx.lineTo((xTop + slant) * width, height);
      ctx.closePath();

      const sheen = ctx.createLinearGradient(0, 0, 0, height);
      sheen.addColorStop(0.0, `rgba(255, 246, 255, ${alphaPeak})`);
      sheen.addColorStop(0.32, `rgba(242, 202, 255, ${alphaPeak * 0.68})`);
      sheen.addColorStop(0.65, `rgba(214, 130, 255, ${alphaPeak * 0.25})`);
      sheen.addColorStop(1.0, 'rgba(136, 36, 240, 0.0)');
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.restore();
    };

    drawCrystalBeam(0.06, 0.085, 0.14, 0.48);
    drawCrystalBeam(0.28, 0.095, 0.15, 0.44);
    drawCrystalBeam(0.54, 0.11, 0.16, 0.46);
    drawCrystalBeam(0.8, 0.08, 0.13, 0.42);

    const topRim = ctx.createLinearGradient(0, 0, 0, height * 0.14);
    topRim.addColorStop(0.0, 'rgba(255, 250, 255, 0.44)');
    topRim.addColorStop(1.0, 'rgba(255, 250, 255, 0.0)');
    ctx.fillStyle = topRim;
    ctx.fillRect(0, 0, width, height * 0.14);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createSmpSurfaceTexture(
  width: number,
  height: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#FFFFFF');
    grad.addColorStop(0.46, '#F4EEFF');
    grad.addColorStop(0.56, '#CC92FF');
    grad.addColorStop(0.76, '#8623ED');
    grad.addColorStop(1.0, '#410D84');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(width * 0.22, 0);
    ctx.lineTo(width * 0.36, 0);
    ctx.lineTo(width * 0.52, height);
    ctx.lineTo(width * 0.38, height);
    ctx.closePath();
    const sheen = ctx.createLinearGradient(0, 0, 0, height);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
    sheen.addColorStop(1, 'rgba(216, 160, 255, 0.08)');
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createMineralDetailMaps(
  size: number,
  anisotropy: number,
): { roughnessMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const rand = seededRand(51923);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wave =
        Math.sin((x / size) * Math.PI * 18 + (y / size) * Math.PI * 8) * 0.25;
      const micro = (rand() - 0.5) * 0.32;
      const h = 0.5 + wave * 0.35 + micro;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const rVal = Math.max(40, Math.min(180, Math.round(78 + h * 48)));
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;
      const dX = heights[y * size + xp] - heights[y * size + xm];
      const dY = heights[yp * size + x] - heights[ym * size + x];
      let nx = -dX * 1.1;
      let ny = -dY * 1.1;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;

      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.anisotropy = anisotropy;

  return { roughnessMap, normalMap };
}

export function createRivalzLogoMaterials(
  quality: QualityLevel,
  maxAnisotropy = 8,
): RivalzLogoMaterialSet {
  const isUltra = quality === 'ultra';
  const isHigh = quality === 'high';
  const isLightweight = quality === 'low' || quality === 'minimal';

  const aniso = Math.min(maxAnisotropy, isUltra ? 16 : isHigh ? 8 : 4);
  const frontW = isUltra ? 2048 : isHigh ? 1024 : 512;
  const frontH = Math.floor(frontW / 2);
  const smpW = isUltra ? 1024 : 512;
  const smpH = Math.floor(smpW / 2);
  const detailSize = isUltra ? 256 : 128;

  const rivalzTexture = createRivalzSurfaceTexture(frontW, frontH, aniso);
  const smpTexture = createSmpSurfaceTexture(smpW, smpH, aniso);
  const { roughnessMap, normalMap } = createMineralDetailMaps(detailSize, aniso);

  const reconstructionUniforms: LogoReconstructionUniforms = {
    uReveal: { value: 1 },
    uEdgeEnergy: { value: 0 },
    uSweep: { value: 0 },
    uDispAmt: { value: 0 },
    uTime: { value: 0 },
  };

  const rivalzFront = new THREE.MeshPhysicalMaterial({
    map: rivalzTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    normalMap: isLightweight ? null : normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    anisotropy: isLightweight ? 0 : 0.45,
    ior: 1.55,
    emissive: new THREE.Color('#340A6E'),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.05,
  });

  const rivalzSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2B075C'),
    roughnessMap: isLightweight ? null : roughnessMap,
    normalMap: isLightweight ? null : normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.36,
    metalness: 0.36,
    emissive: new THREE.Color('#1B043D'),
    emissiveIntensity: 0.22,
    envMapIntensity: 0.92,
  });

  const rivalzBevel = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#CB7BFF'),
    roughness: 0.16,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    emissive: new THREE.Color('#4B128C'),
    emissiveIntensity: 0.2,
    envMapIntensity: 1.25,
  });

  const smpFront = new THREE.MeshPhysicalMaterial({
    map: smpTexture,
    roughnessMap: isLightweight ? null : roughnessMap,
    normalMap: isLightweight ? null : normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 0.88,
    clearcoatRoughness: 0.09,
    emissive: new THREE.Color('#250B4A'),
    emissiveIntensity: 0.14,
    envMapIntensity: 0.96,
  });

  const smpSide = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#280756'),
    roughnessMap: isLightweight ? null : roughnessMap,
    roughness: 0.38,
    metalness: 0.34,
    emissive: new THREE.Color('#180338'),
    emissiveIntensity: 0.18,
    envMapIntensity: 0.85,
  });

  const smpBevel = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F5EEFF'),
    roughness: 0.18,
    metalness: 0.26,
    clearcoat: 0.85,
    envMapIntensity: 1.15,
  });

  const blackOutline = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#08070B'),
    roughness: 0.78,
    metalness: 0.1,
    envMapIntensity: 0.36,
  });

  const purpleBorderMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7B1CE6'),
    roughness: 0.32,
    metalness: 0.28,
    emissive: new THREE.Color('#42117A'),
    emissiveIntensity: 0.26,
    envMapIntensity: 0.85,
  });

  [
    rivalzFront,
    rivalzSide,
    rivalzBevel,
    smpFront,
    smpSide,
    smpBevel,
    blackOutline,
    purpleBorderMat,
  ].forEach((m) => attachReconstructionShader(m, reconstructionUniforms));

  return {
    rivalzTriplet: [rivalzFront, rivalzSide, rivalzBevel],
    smpTriplet: [smpFront, smpSide, smpBevel],
    blackOutline,
    purpleBorder: purpleBorderMat,
    rivalzFront,
    rivalzSide,
    rivalzBevel,
    smpFront,
    purpleBorderMat,
    reconstructionUniforms,
    dispose: () => {
      rivalzFront.dispose();
      rivalzSide.dispose();
      rivalzBevel.dispose();
      smpFront.dispose();
      smpSide.dispose();
      smpBevel.dispose();
      blackOutline.dispose();
      purpleBorderMat.dispose();
      rivalzTexture.dispose();
      smpTexture.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}
