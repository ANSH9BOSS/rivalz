import * as THREE from 'three';

export type PlayerRigVariant = 'classic' | 'slim';

export interface MinecraftSkinOptions {
  variant?: PlayerRigVariant;
  primaryColor?: string;
  trimColor?: string;
  skinTone?: string;
  eyeColor?: string;
}

export interface ArticulatedMinecraftRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightHandMount: THREE.Group;
  leftHandMount: THREE.Group;
  headMount: THREE.Group;
  skinMaterial: THREE.MeshStandardMaterial;
  setSkinVariant: (variant: PlayerRigVariant) => void;
  setPoseState: (params: {
    elapsedSec: number;
    moveSpeedNorm: number;
    airborne: boolean;
    swingRatio: number; // 0..1 (1 = start of swing -> 0)
    heavySwing?: boolean;
    blocking?: boolean;
    bowDrawRatio?: number; // 0..1
    tridentRaise?: boolean;
    hurtFlash: boolean;
    invisible: boolean;
    auraHex?: string | null;
    pitchRad?: number;
  }) => void;
  dispose: () => void;
}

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
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  const setFace = (
    faceIdx: number,
    px: number,
    py: number,
    pw: number,
    ph: number,
  ) => {
    const u0 = px / texW;
    const u1 = (px + pw) / texW;
    const vTop = 1 - py / texH;
    const vBot = 1 - (py + ph) / texH;
    const base = faceIdx * 4;
    uvAttr.setXY(base + 0, u0, vTop);
    uvAttr.setXY(base + 1, u1, vTop);
    uvAttr.setXY(base + 2, u0, vBot);
    uvAttr.setXY(base + 3, u1, vBot);
  };

  setFace(0, u + d + w, v + d, d, h); // +X
  setFace(1, u, v + d, d, h); // -X
  setFace(2, u + d, v, w, d); // +Y
  setFace(3, u + d + w, v, w, d); // -Y
  setFace(4, u + d, v + d, w, h); // +Z Front
  setFace(5, u + d + w + d, v + d, w, h); // -Z Back
  uvAttr.needsUpdate = true;
  return geo;
}

function createProceduralCombatantSkin(opts: MinecraftSkinOptions): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const armor = opts.primaryColor ?? '#1B1D24';
  const armorDark = '#111218';
  const trim = opts.trimColor ?? '#D69E4E';
  const skin = opts.skinTone ?? '#C89B7B';
  const skinShadow = '#B28466';
  const eyes = opts.eyeColor ?? '#F6E3B4';

  ctx.clearRect(0, 0, 64, 64);

  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Head 8x8x8 at (0,0)
  fill(0, 0, 32, 16, skin);
  fill(8, 0, 8, 8, '#17151C'); // hair top
  fill(16, 8, 8, 8, '#17151C'); // back hair
  fill(0, 8, 8, 5, '#1D1B24'); // right temple
  fill(16, 8, 8, 5, '#1D1B24'); // left temple
  // Face front (8,8 -> 16,16)
  fill(8, 8, 8, 2, '#17151C'); // bangs
  fill(8, 12, 8, 4, skinShadow);
  fill(9, 11, 2, 1, '#FFFFFF');
  fill(10, 11, 1, 1, eyes);
  fill(13, 11, 2, 1, '#FFFFFF');
  fill(13, 11, 1, 1, eyes);
  fill(11, 13, 2, 1, '#8C624A');

  // Torso (16,16) 8x12x4
  fill(16, 16, 24, 16, armor);
  fill(20, 20, 8, 12, armorDark);
  // Chestplate trim
  fill(20, 21, 8, 1, trim);
  fill(23, 22, 2, 6, trim);
  fill(20, 29, 8, 2, '#2B241B');

  // Right Arm (40,16) & Left Arm (32,48)
  fill(40, 16, 16, 16, armor);
  fill(40, 26, 16, 6, skin);
  fill(40, 25, 16, 1, trim);
  fill(32, 48, 16, 16, armor);
  fill(32, 58, 16, 6, skin);
  fill(32, 57, 16, 1, trim);

  // Right Leg (0,16) & Left Leg (16,48)
  fill(0, 16, 16, 16, armorDark);
  fill(0, 28, 16, 4, '#24222B');
  fill(0, 27, 16, 1, trim);
  fill(16, 48, 16, 16, armorDark);
  fill(16, 60, 16, 4, '#24222B');
  fill(16, 59, 16, 1, trim);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

const SCRATCH_EMISSIVE = new THREE.Color();
const SCRATCH_COLOR = new THREE.Color();

export function createArticulatedMinecraftRig(
  opts: MinecraftSkinOptions = {},
  blockSize = 1.0,
): ArticulatedMinecraftRig {
  const px = blockSize / 16; // 32 px = 2 blocks tall
  let currentVariant: PlayerRigVariant = opts.variant ?? 'classic';

  const skinTexture = createProceduralCombatantSkin(opts);
  const skinMaterial = new THREE.MeshStandardMaterial({
    map: skinTexture,
    roughness: 0.72,
    metalness: 0.08,
    transparent: false,
    opacity: 1,
  });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposableGeos: THREE.BufferGeometry[] = [];

  // Legs
  const rightLegGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
    0,
    16,
    4,
    12,
    4,
  );
  disposableGeos.push(rightLegGeo);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * px, 12 * px, 0);
  const rightLeg = new THREE.Mesh(rightLegGeo, skinMaterial);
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
  disposableGeos.push(leftLegGeo);
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * px, 12 * px, 0);
  const leftLeg = new THREE.Mesh(leftLegGeo, skinMaterial);
  leftLeg.position.y = -6 * px;
  leftLeg.castShadow = true;
  leftLeg.receiveShadow = true;
  leftLegPivot.add(leftLeg);
  bodyGroup.add(leftLegPivot);

  // Torso
  const torsoGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(8 * px, 12 * px, 4 * px),
    16,
    16,
    8,
    12,
    4,
  );
  disposableGeos.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, skinMaterial);
  torso.position.set(0, 18 * px, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Head & headMount (for Monarch Crown!)
  const headGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(8 * px, 8 * px, 8 * px),
    0,
    0,
    8,
    8,
    8,
  );
  disposableGeos.push(headGeo);
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 24 * px, 0);
  const head = new THREE.Mesh(headGeo, skinMaterial);
  head.position.set(0, 4 * px, 0);
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);

  const headMount = new THREE.Group();
  headMount.position.set(0, 8.2 * px, 0);
  headPivot.add(headMount);
  bodyGroup.add(headPivot);

  // Arms (classic 4px vs slim 3px swap)
  const rightArmClassicGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
    40,
    16,
    4,
    12,
    4,
  );
  const rightArmSlimGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(3 * px, 12 * px, 4 * px),
    40,
    16,
    3,
    12,
    4,
  );
  const leftArmClassicGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(4 * px, 12 * px, 4 * px),
    32,
    48,
    4,
    12,
    4,
  );
  const leftArmSlimGeo = applyMinecraftBoxUVs(
    new THREE.BoxGeometry(3 * px, 12 * px, 4 * px),
    32,
    48,
    3,
    12,
    4,
  );
  disposableGeos.push(
    rightArmClassicGeo,
    rightArmSlimGeo,
    leftArmClassicGeo,
    leftArmSlimGeo,
  );

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-6 * px, 22 * px, 0);
  const rightArmMesh = new THREE.Mesh(
    currentVariant === 'slim' ? rightArmSlimGeo : rightArmClassicGeo,
    skinMaterial,
  );
  rightArmMesh.position.y = -4 * px;
  rightArmMesh.castShadow = true;
  rightArmMesh.receiveShadow = true;
  rightArmPivot.add(rightArmMesh);

  const rightHandMount = new THREE.Group();
  rightHandMount.position.set(0, -10 * px, 2.5 * px);
  rightArmPivot.add(rightHandMount);
  bodyGroup.add(rightArmPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(6 * px, 22 * px, 0);
  const leftArmMesh = new THREE.Mesh(
    currentVariant === 'slim' ? leftArmSlimGeo : leftArmClassicGeo,
    skinMaterial,
  );
  leftArmMesh.position.y = -4 * px;
  leftArmMesh.castShadow = true;
  leftArmMesh.receiveShadow = true;
  leftArmPivot.add(leftArmMesh);

  const leftHandMount = new THREE.Group();
  leftHandMount.position.set(0, -10 * px, 2.5 * px);
  leftArmPivot.add(leftHandMount);
  bodyGroup.add(leftArmPivot);

  const setSkinVariant = (variant: PlayerRigVariant) => {
    if (variant === currentVariant) return;
    currentVariant = variant;
    if (variant === 'slim') {
      rightArmMesh.geometry = rightArmSlimGeo;
      leftArmMesh.geometry = leftArmSlimGeo;
      rightArmPivot.position.x = -5.5 * px;
      leftArmPivot.position.x = 5.5 * px;
    } else {
      rightArmMesh.geometry = rightArmClassicGeo;
      leftArmMesh.geometry = leftArmClassicGeo;
      rightArmPivot.position.x = -6 * px;
      leftArmPivot.position.x = 6 * px;
    }
  };

  setSkinVariant(currentVariant);

  const setPoseState: ArticulatedMinecraftRig['setPoseState'] = ({
    elapsedSec,
    moveSpeedNorm,
    airborne,
    swingRatio,
    heavySwing = false,
    blocking = false,
    bowDrawRatio = 0,
    tridentRaise = false,
    hurtFlash,
    invisible,
    auraHex,
    pitchRad = 0,
  }) => {
    const strideFreq = 8.5;
    const strideAmp = THREE.MathUtils.clamp(moveSpeedNorm, 0, 1) * 0.65;
    const walkSin = Math.sin(elapsedSec * strideFreq);
    const idleBreath = Math.sin(elapsedSec * 2.1) * 0.035;

    if (airborne) {
      rightLegPivot.rotation.x = 0.25;
      leftLegPivot.rotation.x = -0.22;
    } else {
      rightLegPivot.rotation.x = walkSin * strideAmp;
      leftLegPivot.rotation.x = -walkSin * strideAmp;
    }

    headPivot.rotation.x = THREE.MathUtils.clamp(pitchRad * 0.65, -0.75, 0.75);
    headPivot.rotation.y = Math.sin(elapsedSec * 0.9) * 0.04;

    // Default arm swings
    let rArmX = -walkSin * strideAmp * 0.75 - 0.1 + idleBreath;
    let rArmY = 0;
    let rArmZ = 0.06;
    let lArmX = walkSin * strideAmp * 0.75 + 0.08 - idleBreath;
    let lArmY = 0;
    let lArmZ = -0.06;

    if (blocking) {
      lArmX = -0.78;
      lArmY = 0.42;
      lArmZ = 0.22;
    }

    if (bowDrawRatio > 0.01) {
      rArmX = -Math.PI * 0.48 + pitchRad * 0.5;
      rArmY = -0.18;
      lArmX = -Math.PI * 0.44 + pitchRad * 0.5;
      lArmY = 0.46;
    } else if (tridentRaise) {
      rArmX = -Math.PI * 0.85;
      rArmZ = 0.14;
    }

    if (swingRatio > 0.001) {
      const p = 1 - swingRatio;
      const swingArc = Math.sin(p * Math.PI);
      if (heavySwing) {
        rArmX = THREE.MathUtils.lerp(-2.15, 0.65, p);
        rArmZ = swingArc * 0.18;
        bodyGroup.rotation.x = swingArc * 0.16;
      } else {
        rArmX = -0.35 - swingArc * 1.45;
        rArmY = Math.sin(p * Math.PI * 2) * 0.25;
        bodyGroup.rotation.x = swingArc * 0.08;
      }
    } else {
      bodyGroup.rotation.x = 0;
    }

    rightArmPivot.rotation.set(rArmX, rArmY, rArmZ);
    leftArmPivot.rotation.set(lArmX, lArmY, lArmZ);

    //Hurt flash & Invisibility & Aura
    if (invisible) {
      skinMaterial.transparent = true;
      skinMaterial.opacity = 0.22;
    } else {
      skinMaterial.transparent = false;
      skinMaterial.opacity = 1;
    }

    if (hurtFlash) {
      SCRATCH_COLOR.set('#FF5E5E');
      skinMaterial.color.copy(SCRATCH_COLOR);
      SCRATCH_EMISSIVE.set('#D92828');
      skinMaterial.emissive.copy(SCRATCH_EMISSIVE);
      skinMaterial.emissiveIntensity = 0.45;
    } else if (auraHex) {
      SCRATCH_COLOR.set('#FFFFFF');
      skinMaterial.color.copy(SCRATCH_COLOR);
      SCRATCH_EMISSIVE.set(auraHex);
      skinMaterial.emissive.copy(SCRATCH_EMISSIVE);
      skinMaterial.emissiveIntensity = 0.18;
    } else {
      SCRATCH_COLOR.set('#FFFFFF');
      skinMaterial.color.copy(SCRATCH_COLOR);
      skinMaterial.emissive.set('#000000');
      skinMaterial.emissiveIntensity = 0;
    }
  };

  return {
    root,
    bodyGroup,
    headPivot,
    rightArmPivot,
    leftArmPivot,
    rightLegPivot,
    leftLegPivot,
    rightHandMount,
    leftHandMount,
    headMount,
    skinMaterial,
    setSkinVariant,
    setPoseState,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      skinMaterial.dispose();
      skinTexture.dispose();
    },
  };
}
