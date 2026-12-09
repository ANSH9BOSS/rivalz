import * as THREE from 'three';
import type { DragonEggTextureSet } from './dragonEggTextures';
import { DIORAMA_BLOCK_SIZE } from './dragonEggWorldData';

export interface TerrainRevealUniforms {
  uReveal: { value: number };
  uTime: { value: number };
}

/**
 * Attaches an instanced-aware spatial reveal shader via `onBeforeCompile` to any
 * terrain MeshStandardMaterial so blocks smoothly materialize radially upward from beneath
 * with a restrained studio assembly edge sheen that disappears cleanly once settled.
 */
export function attachTerrainRevealShader(
  material: THREE.MeshStandardMaterial,
  sharedUniforms: TerrainRevealUniforms,
  cacheKey: string,
): THREE.MeshStandardMaterial {
  material.customProgramCacheKey = () => `diorama_reveal_${cacheKey}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uReveal = sharedUniforms.uReveal;
    shader.uniforms.uTime = sharedUniforms.uTime;

    shader.vertexShader =
      `
      uniform float uReveal;
      varying float vRevealLocal;
      varying float vRevealEdge;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 instPos = vec3(0.0);
      #endif
      float radialDist = length(instPos.xz);
      float maxDist = 3.45;
      float startT = clamp((radialDist / maxDist) * 0.52, 0.0, 0.65);
      float localP = clamp((uReveal - startT) / 0.36, 0.0, 1.0);
      float easeP = 1.0 - pow(1.0 - localP, 3.0);
      vRevealLocal = easeP;
      vRevealEdge = sin(localP * 3.14159265) * step(0.01, localP) * step(localP, 0.99);
      transformed *= mix(0.001, 1.0, smoothstep(0.0, 0.28, easeP));
      transformed.y -= (1.0 - easeP) * 0.95;
      `,
    );

    shader.fragmentShader =
      `
      varying float vRevealLocal;
      varying float vRevealEdge;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `
      if (vRevealLocal < 0.015) discard;
      vec3 revealSheen = mix(vec3(0.55, 0.30, 0.92), vec3(0.84, 0.88, 0.94), 0.45);
      gl_FragColor.rgb += revealSheen * vRevealEdge * 0.22;
      #include <tonemapping_fragment>
      `,
    );
  };
  return material;
}

export interface DioramaMaterialSet {
  uniforms: TerrainRevealUniforms;
  grassMaterials: THREE.MeshStandardMaterial[]; // 6 faces for BoxGeometry
  dirt: THREE.MeshStandardMaterial;
  pathMaterials: THREE.MeshStandardMaterial[]; // 6 faces
  stone: THREE.MeshStandardMaterial;
  cobble: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  oakLogMaterials: THREE.MeshStandardMaterial[]; // 6 faces
  oakLeaves: THREE.MeshStandardMaterial;
  water: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

export function createDioramaMaterials(
  textures: DragonEggTextureSet,
): DioramaMaterialSet {
  const uniforms: TerrainRevealUniforms = {
    uReveal: { value: 0 },
    uTime: { value: 0 },
  };

  const makeStd = (
    map: THREE.Texture,
    key: string,
    opts?: {
      roughness?: number;
      metalness?: number;
      transparent?: boolean;
      opacity?: number;
    },
  ) =>
    attachTerrainRevealShader(
      new THREE.MeshStandardMaterial({
        map,
        roughness: opts?.roughness ?? 0.86,
        metalness: opts?.metalness ?? 0.04,
        transparent: opts?.transparent ?? false,
        opacity: opts?.opacity ?? 1,
      }),
      uniforms,
      key,
    );

  const grassTopMat = makeStd(textures.grassTop, 'grass_top', { roughness: 0.88 });
  const grassSideMat = makeStd(textures.grassSide, 'grass_side', { roughness: 0.88 });
  const dirtMat = makeStd(textures.dirt, 'dirt', { roughness: 0.92 });
  const pathTopMat = makeStd(textures.pathTop, 'path_top', { roughness: 0.9 });

  const grassMaterials = [
    grassSideMat, // +X
    grassSideMat, // -X
    grassTopMat,  // +Y
    dirtMat,      // -Y
    grassSideMat, // +Z
    grassSideMat, // -Z
  ];

  const pathMaterials = [
    grassSideMat,
    grassSideMat,
    pathTopMat,
    dirtMat,
    grassSideMat,
    grassSideMat,
  ];

  const stone = makeStd(textures.stone, 'stone', { roughness: 0.82, metalness: 0.08 });
  const cobble = makeStd(textures.cobble, 'cobble', { roughness: 0.86, metalness: 0.06 });
  const sand = makeStd(textures.sand, 'sand', { roughness: 0.92 });

  const logSide = makeStd(textures.oakLogSide, 'log_side', { roughness: 0.88 });
  const logTop = makeStd(textures.oakLogTop, 'log_top', { roughness: 0.85 });
  const oakLogMaterials = [
    logSide,
    logSide,
    logTop,
    logTop,
    logSide,
    logSide,
  ];

  const oakLeaves = makeStd(textures.oakLeaves, 'oak_leaves', { roughness: 0.84 });

  const water = new THREE.MeshPhysicalMaterial({
    map: textures.water,
    color: new THREE.Color('#63B3FF'),
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.8,
  });
  attachTerrainRevealShader(water, uniforms, 'water');

  const uniqueMats = Array.from(
    new Set<THREE.Material>([
      ...grassMaterials,
      ...pathMaterials,
      stone,
      cobble,
      sand,
      ...oakLogMaterials,
      oakLeaves,
      water,
    ]),
  );

  return {
    uniforms,
    grassMaterials,
    dirt: dirtMat,
    pathMaterials,
    stone,
    cobble,
    sand,
    oakLogMaterials,
    oakLeaves,
    water,
    dispose: () => {
      uniqueMats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Sets authentic 64x64 Minecraft skin UV coordinates on a Three.js BoxGeometry.
 * Face order in BoxGeometry: 0:+X(char left), 1:-X(char right), 2:+Y(top), 3:-Y(bottom), 4:+Z(front), 5:-Z(back)
 */
function applyMinecraftBoxUVs(
  geo: THREE.BoxGeometry,
  u: number,
  v: number,
  w: number,
  h: number,
  d: number,
): THREE.BoxGeometry {
  const texW = 64;
  const texH = 64;

  // Helper: map pixel rectangle (px, py, pw, ph) into 4 UV corners of a BoxGeometry quad
  const setFace = (
    faceIdx: number,
    px: number,
    py: number,
    pw: number,
    ph: number,
  ) => {
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
    const u0 = px / texW;
    const u1 = (px + pw) / texW;
    const vTop = 1 - py / texH;
    const vBot = 1 - (py + ph) / texH;
    const base = faceIdx * 4;
    // BoxGeometry standard quad vertices: top-left, top-right, bottom-left, bottom-right
    uvAttr.setXY(base + 0, u0, vTop);
    uvAttr.setXY(base + 1, u1, vTop);
    uvAttr.setXY(base + 2, u0, vBot);
    uvAttr.setXY(base + 3, u1, vBot);
  };

  // Minecraft skin layout convention for a box of size (w, h, d) with atlas origin (u, v):
  // Top:    (u + d,         v,     w, d)
  // Bottom: (u + d + w,     v,     w, d)
  // Right:  (u,             v + d, d, h)  -> -X in +Z-facing rig
  // Front:  (u + d,         v + d, w, h)  -> +Z
  // Left:   (u + d + w,     v + d, d, h)  -> +X in +Z-facing rig
  // Back:   (u + d + w + d, v + d, w, h)  -> -Z
  setFace(0, u + d + w, v + d, d, h); // +X
  setFace(1, u, v + d, d, h);         // -X
  setFace(2, u + d, v, w, d);         // +Y
  setFace(3, u + d + w, v, w, d);     // -Y
  setFace(4, u + d, v + d, w, h);     // +Z (Front)
  setFace(5, u + d + w + d, v + d, w, h); // -Z (Back)

  geo.attributes.uv.needsUpdate = true;
  return geo;
}

export interface AuthenticMinecraftPlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  handMount: THREE.Group;
  dispose: () => void;
}

/**
 * Builds an articulated, proportional Minecraft character (8x8x8 head, 8x12x4 torso, 4x12x4 limbs)
 * mapped cleanly to a 64x64 pixel-art Minecraft skin texture and grounded at y = 0.
 */
export function createAuthenticMinecraftPlayerRig(
  skinTexture: THREE.CanvasTexture,
  blockSize = DIORAMA_BLOCK_SIZE,
): AuthenticMinecraftPlayerRig {
  const px = blockSize / 16; // 1 Minecraft pixel in world units (32px = 2 blocks tall)
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const mat = new THREE.MeshStandardMaterial({
    map: skinTexture,
    roughness: 0.72,
    metalness: 0.04,
  });

  // Legs (4x12x4 px, hip pivot at y = 12*px)
  const rightLegGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
    0,
    16,
    4,
    12,
    4,
  );
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * px, 12 * px, 0);
  const rightLeg = new THREE.Mesh(rightLegGeo, mat);
  rightLeg.position.y = -6 * px;
  rightLeg.castShadow = true;
  rightLeg.receiveShadow = true;
  rightLegPivot.add(rightLeg);
  bodyGroup.add(rightLegPivot);

  const leftLegGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
    16,
    48,
    4,
    12,
    4,
  );
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * px, 12 * px, 0);
  const leftLeg = new THREE.Mesh(leftLegGeo, mat);
  leftLeg.position.y = -6 * px;
  leftLeg.castShadow = true;
  leftLeg.receiveShadow = true;
  leftLegPivot.add(leftLeg);
  bodyGroup.add(leftLegPivot);

  // Torso (8x12x4 px, center y = 18*px)
  const torsoGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(8 * px, 12 * px, 4 * px),
    16,
    16,
    8,
    12,
    4,
  );
  const torso = new THREE.Mesh(torsoGeo, mat);
  torso.position.set(0, 18 * px, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Head (8x8x8 px, neck pivot at y = 24*px)
  const headGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(8 * px, 8 * px, 8 * px),
    0,
    0,
    8,
    8,
    8,
  );
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 24 * px, 0);
  const head = new THREE.Mesh(headGeo, mat);
  head.position.set(0, 4 * px, 0);
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);
  bodyGroup.add(headPivot);

  // Right Arm (4x12x4 px, shoulder pivot at x = -6*px, y = 22*px)
  const rightArmGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
    40,
    16,
    4,
    12,
    4,
  );
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-6 * px, 22 * px, 0);
  const rightArm = new THREE.Mesh(rightArmGeo, mat);
  rightArm.position.y = -4 * px;
  rightArm.castShadow = true;
  rightArm.receiveShadow = true;
  rightArmPivot.add(rightArm);

  const handMount = new THREE.Group();
  handMount.position.set(0, -10 * px, 3 * px);
  rightArmPivot.add(handMount);
  bodyGroup.add(rightArmPivot);

  // Left Arm (4x12x4 px, shoulder pivot at x = +6*px, y = 22*px)
  const leftArmGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
    32,
    48,
    4,
    12,
    4,
  );
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(6 * px, 22 * px, 0);
  const leftArm = new THREE.Mesh(leftArmGeo, mat);
  leftArm.position.y = -4 * px;
  leftArm.castShadow = true;
  leftArm.receiveShadow = true;
  leftArmPivot.add(leftArm);
  bodyGroup.add(leftArmPivot);

  const geos = [rightLegGeo, leftLegGeo, torsoGeo, headGeo, rightArmGeo, leftArmGeo];

  return {
    root,
    bodyGroup,
    headPivot,
    rightArmPivot,
    leftArmPivot,
    rightLegPivot,
    leftLegPivot,
    handMount,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mat.dispose();
    },
  };
}
