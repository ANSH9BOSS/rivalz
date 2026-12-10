import * as THREE from 'three';
import { buildPixelExtrusionGeometryFromRgba, loadPixelExtrudedGeometry } from '../../minecraft/PixelArtExtruder';

export type HeldItemKind =
  | 'none'
  | 'sword'
  | 'trident'
  | 'egg'
  | 'feather'
  | 'iron_ingot'
  | 'poppy'
  | 'wind_charge'
  | 'golden_apple'
  | 'totem';

export type CharacterFireKind = 'none' | 'fire' | 'blue_fire' | 'radioactive';

export interface CharacterHudState {
  hp: number; // 0..24 (20 = 10 hearts, 24 = Health Boost II 12 hearts)
  maxHp: number;
  absorptionHp: number;
  armorPct: number; // 0..100
  statusTag: string;
  tagColor: string;
}

export interface CharacterVisualPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  walkPhase: number;
  walkSpeed: number;
  swingProgress: number; // 0..1
  crouching: boolean;
  blockingShield: boolean;
  shieldStunned: boolean;
  hasHelmet: boolean;
  hasArmor: boolean;
  hurtFlash: number; // 0..1
  opacity: number; // 0..1 (invisibility)
  glowing: boolean;
  fireKind: CharacterFireKind;
  heldItem: HeldItemKind;
  hud: CharacterHudState;
}

export interface MinecraftCharacterRigHandle {
  root: THREE.Group;
  applyPose: (pose: CharacterVisualPose, elapsedSec: number) => void;
  dispose: () => void;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeNearestTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function build64x64Skin(opts: {
  hair: string;
  hairShade: string;
  skin: string;
  skinShade: string;
  eye: string;
  shirt: string;
  shirtTrim: string;
  pants: string;
  boots: string;
  seed: number;
}): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(opts.seed);

  const fill = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const dither = (x: number, y: number, w: number, h: number, a: string, b: string, p = 0.22) => {
    for (let py = y; py < y + h; py++) {
      for (let px = x; px < x + w; px++) {
        ctx.fillStyle = rng() < p ? b : a;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  };

  ctx.clearRect(0, 0, 64, 64);

  // Head
  dither(8, 0, 8, 8, opts.hair, opts.hairShade, 0.3);
  dither(16, 0, 8, 8, opts.skinShade, opts.skin, 0.25);
  dither(0, 8, 8, 8, opts.skin, opts.skinShade, 0.16);
  dither(16, 8, 8, 8, opts.skin, opts.skinShade, 0.16);
  dither(24, 8, 8, 8, opts.hair, opts.hairShade, 0.3);
  dither(0, 8, 8, 3, opts.hair, opts.hairShade, 0.3);
  dither(16, 8, 8, 3, opts.hair, opts.hairShade, 0.3);
  dither(8, 8, 8, 8, opts.skin, opts.skinShade, 0.12);
  dither(8, 8, 8, 2, opts.hair, opts.hairShade, 0.3);
  fill(9, 12, 1, 1, '#FFFFFF');
  fill(10, 12, 1, 1, opts.eye);
  fill(13, 12, 1, 1, opts.eye);
  fill(14, 12, 1, 1, '#FFFFFF');
  fill(11, 13, 2, 1, opts.skinShade);
  fill(11, 14, 2, 1, opts.skinShade);

  // Torso
  dither(16, 16, 24, 16, opts.shirt, opts.shirtTrim, 0.18);
  fill(22, 20, 4, 2, opts.skinShade);
  fill(20, 29, 8, 3, opts.shirtTrim);
  fill(23, 22, 2, 7, opts.shirtTrim);

  // Legs
  const paintLeg = (ox: number, oy: number) => {
    dither(ox, oy, 16, 16, opts.pants, opts.boots, 0.14);
    fill(ox, oy + 13, 16, 3, opts.boots);
  };
  paintLeg(0, 16);
  paintLeg(16, 48);

  // Arms
  const paintArm = (ox: number, oy: number) => {
    dither(ox, oy, 16, 10, opts.shirt, opts.shirtTrim, 0.2);
    fill(ox, oy + 9, 16, 1, opts.shirtTrim);
    dither(ox, oy + 10, 16, 6, opts.skin, opts.skinShade, 0.14);
  };
  paintArm(40, 16);
  paintArm(32, 48);

  return finalizeNearestTex(canvas);
}

function applyBoxSkinUVs(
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
  const setFace = (faceIdx: number, px: number, py: number, pw: number, ph: number) => {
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

  setFace(0, u + d + w, v + d, d, h);
  setFace(1, u, v + d, d, h);
  setFace(2, u + d, v, w, d);
  setFace(3, u + d + w, v, w, d);
  setFace(4, u + d, v + d, w, h);
  setFace(5, u + d + w + d, v + d, w, h);
  uvAttr.needsUpdate = true;
  return geo;
}

function createProceduralItemMesh(
  kind: 'egg' | 'feather' | 'poppy' | 'totem',
  scaleHeight = 0.42,
): { mesh: THREE.Mesh; texture: THREE.CanvasTexture; geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial } {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 16, 16);

  const px = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };

  if (kind === 'egg') {
    px(6, 2, 4, 1, '#CFC5B2');
    px(5, 3, 6, 2, '#EAE1CE');
    px(4, 5, 8, 6, '#F4EDE0');
    px(5, 11, 6, 2, '#DDD2BE');
    px(6, 13, 4, 1, '#BFB39E');
    px(6, 5, 2, 2, '#FFFFFF');
  } else if (kind === 'feather') {
    for (let i = 0; i < 10; i++) {
      px(3 + i, 12 - i, 2, 2, i < 3 ? '#CBD5E1' : '#F8FAFC');
      if (i >= 3 && i < 9) {
        px(2 + i, 11 - i, 1, 2, '#E2E8F0');
        px(5 + i, 12 - i, 1, 1, '#94A3B8');
      }
    }
  } else if (kind === 'poppy') {
    px(7, 7, 2, 7, '#2F6F28');
    px(6, 9, 1, 2, '#3D8C32');
    px(5, 3, 6, 5, '#E11D48');
    px(4, 4, 8, 3, '#F43F5E');
    px(7, 5, 2, 2, '#1F2937');
  } else {
    // Totem of Undying
    px(5, 2, 6, 5, '#FACC15');
    px(4, 6, 8, 3, '#EAB308');
    px(2, 6, 2, 2, '#FEF08A');
    px(12, 6, 2, 2, '#FEF08A');
    px(6, 4, 1, 1, '#10B981');
    px(9, 4, 1, 1, '#10B981');
    px(6, 9, 4, 4, '#CA8A04');
    px(7, 13, 2, 1, '#A16207');
  }

  const rgba = ctx.getImageData(0, 0, 16, 16).data;
  const { geometry } = buildPixelExtrusionGeometryFromRgba(rgba, 16, 16, scaleHeight, 0.12);
  const texture = finalizeNearestTex(c);
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    roughness: 0.4,
    metalness: 0.12,
  });
  const mesh = new THREE.Mesh(geometry, material);
  return { mesh, texture, geometry, material };
}

export function createMinecraftCharacterRig(opts: {
  role: 'caster' | 'target';
  accentHex: string;
  blockUnit?: number;
}): MinecraftCharacterRigHandle {
  const unit = opts.blockUnit ?? 0.52;
  const px = unit / 16; // 32px = 2 blocks tall = 1.04 world units
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinTex =
    opts.role === 'caster'
      ? build64x64Skin({
          hair: '#1D1824',
          hairShade: '#110D16',
          skin: '#D6A986',
          skinShade: '#BA8B67',
          eye: opts.accentHex,
          shirt: '#211B2E',
          shirtTrim: opts.accentHex,
          pants: '#171522',
          boots: '#0D0C12',
          seed: 701,
        })
      : build64x64Skin({
          hair: '#5A3A28',
          hairShade: '#3E271A',
          skin: '#E1B999',
          skinShade: '#C69977',
          eye: '#38BDF8',
          shirt: '#374151',
          shirtTrim: '#94A3B8',
          pants: '#1F2937',
          boots: '#111827',
          seed: 902,
        });

  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    roughness: 0.68,
    metalness: 0.05,
    transparent: true,
    opacity: 1,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: opts.role === 'caster' ? '#3B3F4C' : '#4B5563',
    emissive: new THREE.Color(opts.role === 'caster' ? opts.accentHex : '#000000'),
    emissiveIntensity: opts.role === 'caster' ? 0.18 : 0,
    roughness: 0.34,
    metalness: 0.58,
    transparent: true,
    opacity: 1,
  });

  const shieldWoodMat = new THREE.MeshStandardMaterial({
    color: '#7C5332',
    roughness: 0.78,
  });
  const shieldRimMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    metalness: 0.65,
    roughness: 0.3,
  });

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [skinMat, armorMat, shieldWoodMat, shieldRimMat];
  const ownedTextures: THREE.Texture[] = [skinTex];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };

  // Right leg & Left leg
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * px, 12 * px, 0);
  const rightLeg = new THREE.Mesh(
    trackGeo(applyBoxSkinUVs(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 0, 16, 4, 12, 4)),
    skinMat,
  );
  rightLeg.position.y = -6 * px;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  bodyGroup.add(rightLegPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * px, 12 * px, 0);
  const leftLeg = new THREE.Mesh(
    trackGeo(applyBoxSkinUVs(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 16, 48, 4, 12, 4)),
    skinMat,
  );
  leftLeg.position.y = -6 * px;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  bodyGroup.add(leftLegPivot);

  // Torso + chestplate armor shell
  const torso = new THREE.Mesh(
    trackGeo(applyBoxSkinUVs(new THREE.BoxGeometry(8 * px, 12 * px, 4 * px), 16, 16, 8, 12, 4)),
    skinMat,
  );
  torso.position.set(0, 18 * px, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const chestArmor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(8.8 * px, 11.4 * px, 4.8 * px)),
    armorMat,
  );
  chestArmor.position.set(0, 18.2 * px, 0);
  bodyGroup.add(chestArmor);

  // Head + optional Helmet overlay
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 24 * px, 0);
  const head = new THREE.Mesh(
    trackGeo(applyBoxSkinUVs(new THREE.BoxGeometry(8 * px, 8 * px, 8 * px), 0, 0, 8, 8, 8)),
    skinMat,
  );
  head.position.set(0, 4 * px, 0);
  head.castShadow = true;
  headPivot.add(head);

  const helmetGroup = new THREE.Group();
  const helmTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9 * px, 3.4 * px, 9 * px)), armorMat);
  helmTop.position.set(0, 7 * px, 0);
  const helmBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9 * px, 5 * px, 2 * px)), armorMat);
  helmBack.position.set(0, 4 * px, -3.6 * px);
  const helmL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4 * px, 4 * px, 7 * px)), armorMat);
  helmL.position.set(4 * px, 4.2 * px, 0);
  const helmR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4 * px, 4 * px, 7 * px)), armorMat);
  helmR.position.set(-4 * px, 4.2 * px, 0);
  helmetGroup.add(helmTop, helmBack, helmL, helmR);
  headPivot.add(helmetGroup);
  bodyGroup.add(headPivot);

  // Right arm + handMount
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-6 * px, 22 * px, 0);
  const rightArm = new THREE.Mesh(
    trackGeo(applyBoxSkinUVs(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 40, 16, 4, 12, 4)),
    skinMat,
  );
  rightArm.position.y = -4 * px;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  const handMount = new THREE.Group();
  handMount.position.set(0, -9.5 * px, 3.2 * px);
  handMount.rotation.set(-Math.PI * 0.35, 0, 0);
  rightArmPivot.add(handMount);
  bodyGroup.add(rightArmPivot);

  // Left arm + Shield mount
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(6 * px, 22 * px, 0);
  const leftArm = new THREE.Mesh(
    trackGeo(applyBoxSkinUVs(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 32, 48, 4, 12, 4)),
    skinMat,
  );
  leftArm.position.y = -4 * px;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);

  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(2.4 * px, -6.5 * px, 2.8 * px);
  const shieldBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8 * px, 11 * px, 6.2 * px)), shieldWoodMat);
  const shieldRim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0 * px, 11.6 * px, 6.8 * px)), shieldRimMat);
  shieldRim.scale.set(0.7, 1.0, 1.0);
  shieldRim.position.x = -0.1 * px;
  shieldGroup.add(shieldBoard, shieldRim);
  leftArmPivot.add(shieldGroup);
  bodyGroup.add(leftArmPivot);

  // Held items registry
  const itemMeshes = new Map<HeldItemKind, THREE.Object3D>();
  let alive = true;

  const attachExtrudedUrl = (kind: HeldItemKind, url: string, worldH: number) => {
    void loadPixelExtrudedGeometry(url, worldH)
      .then((res) => {
        if (!alive) return;
        const m = new THREE.MeshStandardMaterial({
          map: res.texture,
          emissiveMap: res.emissiveTexture,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveIntensity: kind === 'wind_charge' ? 0.55 : 0.18,
          vertexColors: true,
          roughness: 0.34,
          metalness: 0.25,
        });
        ownedMats.push(m);
        const mesh = new THREE.Mesh(res.geometry, m);
        mesh.visible = false;
        mesh.rotation.set(0, Math.PI * 0.5, 0);
        handMount.add(mesh);
        itemMeshes.set(kind, mesh);
      })
      .catch(() => {});
  };

  attachExtrudedUrl('sword', '/assets/minecraft/textures/item/netherite_sword.png', 0.54);
  attachExtrudedUrl('trident', '/assets/minecraft/textures/item/trident.png', 0.72);
  attachExtrudedUrl('iron_ingot', '/assets/minecraft/textures/item/iron_ingot.png', 0.36);
  attachExtrudedUrl('wind_charge', '/assets/minecraft/textures/item/wind_charge.png', 0.34);
  attachExtrudedUrl('golden_apple', '/assets/minecraft/textures/item/golden_apple.png', 0.34);

  (['egg', 'feather', 'poppy', 'totem'] as const).forEach((k) => {
    const built = createProceduralItemMesh(k, 0.36);
    ownedGeos.push(built.geometry);
    ownedMats.push(built.material);
    ownedTextures.push(built.texture);
    built.mesh.visible = false;
    built.mesh.rotation.set(0, Math.PI * 0.5, 0);
    handMount.add(built.mesh);
    itemMeshes.set(k, built.mesh);
  });

  // Glowing + Fire subtle aura shell around torso (additive border/flame cues)
  const fireMat = new THREE.MeshBasicMaterial({
    color: '#FF6B1A',
    transparent: true,
    opacity: 0,
    wireframe: true,
  });
  ownedMats.push(fireMat);
  const fireShell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5 * px, 22 * px, 6.5 * px)), fireMat);
  fireShell.position.set(0, 14 * px, 0);
  fireShell.visible = false;
  bodyGroup.add(fireShell);

  // Overhead pixel HUD canvas sprite (crisp NearestFilter, tiny footprints)
  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 256;
  hudCanvas.height = 68;
  const hudCtx = hudCanvas.getContext('2d')!;
  const hudTex = finalizeNearestTex(hudCanvas);
  ownedTextures.push(hudTex);
  const hudMat = new THREE.SpriteMaterial({
    map: hudTex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  ownedMats.push(hudMat);
  const hudSprite = new THREE.Sprite(hudMat);
  hudSprite.position.set(0, 38.5 * px, 0);
  hudSprite.scale.set(1.22, 0.325, 1);
  root.add(hudSprite);

  let lastHudKey = '';
  const drawHud = (hud: CharacterHudState) => {
    const key = `${hud.hp.toFixed(1)}|${hud.maxHp}|${hud.absorptionHp.toFixed(1)}|${Math.round(hud.armorPct)}|${hud.statusTag}|${hud.tagColor}`;
    if (key === lastHudKey) return;
    lastHudKey = key;

    hudCtx.clearRect(0, 0, 256, 68);

    // Status tag line at top
    if (hud.statusTag) {
      hudCtx.fillStyle = 'rgba(5, 5, 8, 0.86)';
      hudCtx.fillRect(18, 2, 220, 24);
      hudCtx.strokeStyle = hud.tagColor;
      hudCtx.lineWidth = 2;
      hudCtx.strokeRect(18, 2, 220, 24);

      hudCtx.font = 'bold 14px monospace';
      hudCtx.textAlign = 'center';
      hudCtx.textBaseline = 'middle';
      hudCtx.fillStyle = hud.tagColor;
      hudCtx.fillText(hud.statusTag.slice(0, 24), 128, 15);
    }

    // Crisp pixel hearts row (each full heart = 2 HP)
    const heartCount = Math.min(12, Math.ceil(hud.maxHp / 2));
    const startX = 128 - (heartCount * 14) / 2;
    const drawHeart = (hx: number, hy: number, state: 'empty' | 'half' | 'full' | 'abs') => {
      hudCtx.fillStyle = '#14121B';
      hudCtx.fillRect(hx, hy + 1, 11, 9);
      hudCtx.fillRect(hx + 2, hy, 3, 10);
      hudCtx.fillRect(hx + 6, hy, 3, 10);
      hudCtx.fillRect(hx + 4, hy + 10, 3, 2);

      if (state === 'empty') return;
      const col = state === 'abs' ? '#FACC15' : '#EF4444';
      const fillW = state === 'half' ? 5 : 9;
      hudCtx.fillStyle = col;
      hudCtx.fillRect(hx + 1, hy + 2, fillW, 6);
      hudCtx.fillRect(hx + 2, hy + 1, Math.min(fillW, 2), 1);
      if (state !== 'half') hudCtx.fillRect(hx + 7, hy + 1, 2, 1);
      hudCtx.fillRect(hx + 4, hy + 8, Math.min(fillW - 2, 3), 2);
    };

    for (let i = 0; i < heartCount; i++) {
      const threshold = (i + 1) * 2;
      const st = hud.hp >= threshold ? 'full' : hud.hp >= threshold - 1 ? 'half' : 'empty';
      drawHeart(startX + i * 14, 34, st);
    }

    // Absorption gold hearts strip if active
    const absHearts = Math.min(4, Math.ceil(hud.absorptionHp / 2));
    for (let a = 0; a < absHearts; a++) {
      drawHeart(startX + (heartCount + a) * 14, 34, 'abs');
    }

    // Subtle armor bar below hearts
    hudCtx.fillStyle = '#1A1A24';
    hudCtx.fillRect(58, 54, 140, 6);
    hudCtx.fillStyle = hud.armorPct > 45 ? '#94A3B8' : '#F97316';
    hudCtx.fillRect(58, 54, Math.round((Math.max(0, Math.min(100, hud.armorPct)) / 100) * 140), 6);

    hudTex.needsUpdate = true;
  };

  const applyPose: MinecraftCharacterRigHandle['applyPose'] = (pose, elapsedSec) => {
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(0, pose.yaw, 0);

    // Crouch articulation
    bodyGroup.position.y = pose.crouching ? -2.2 * px : 0;
    torso.rotation.x = pose.crouching ? 0.36 : 0;
    chestArmor.rotation.x = pose.crouching ? 0.36 : 0;
    headPivot.position.y = pose.crouching ? 21.8 * px : 24 * px;

    // Locomotion limb swing
    const legAmp = Math.min(0.75, pose.walkSpeed) * 0.72;
    const legSin = Math.sin(pose.walkPhase) * legAmp;
    rightLegPivot.rotation.x = legSin;
    leftLegPivot.rotation.x = -legSin;

    // Attack swing curve on right arm
    const swingAngle =
      pose.swingProgress > 0
        ? -Math.sin(pose.swingProgress * Math.PI) * 1.45 - 0.35
        : -legSin * 0.85;
    rightArmPivot.rotation.x = swingAngle;
    rightArmPivot.rotation.z = pose.swingProgress > 0 ? -0.22 * Math.sin(pose.swingProgress * Math.PI) : 0.04;

    // Shield block & stun on left arm
    if (pose.shieldStunned) {
      shieldGroup.visible = true;
      leftArmPivot.rotation.set(-0.2, 0, -0.35 + Math.sin(elapsedSec * 28) * 0.08);
      shieldWoodMat.color.set('#524844');
      shieldRimMat.color.set('#EF4444');
    } else if (pose.blockingShield) {
      shieldGroup.visible = true;
      leftArmPivot.rotation.set(-0.95, 0.45, -0.18);
      shieldWoodMat.color.set('#7C5332');
      shieldRimMat.color.set('#E2E8F0');
    } else {
      shieldGroup.visible = false;
      leftArmPivot.rotation.set(legSin * 0.85, 0, -0.04);
    }

    helmetGroup.visible = pose.hasHelmet;
    chestArmor.visible = pose.hasArmor;

    // Hurt red flash / invisibility / glowing
    skinMat.opacity = pose.opacity;
    armorMat.opacity = pose.opacity * 0.95;
    if (pose.hurtFlash > 0.05) {
      skinMat.emissive.set('#EF4444');
      skinMat.emissiveIntensity = pose.hurtFlash * 1.15;
    } else if (pose.glowing) {
      skinMat.emissive.set('#F8FAFC');
      skinMat.emissiveIntensity = 0.55;
    } else {
      skinMat.emissive.set('#000000');
      skinMat.emissiveIntensity = 0;
    }

    // Fire shell states (Fire, Blue Fire, Radioactive Fire)
    if (pose.fireKind !== 'none') {
      fireShell.visible = true;
      fireMat.color.set(
        pose.fireKind === 'blue_fire'
          ? '#38BDF8'
          : pose.fireKind === 'radioactive'
            ? '#84CC16'
            : '#FF6B1A',
      );
      fireMat.opacity = 0.42 + Math.sin(elapsedSec * 16) * 0.2;
    } else {
      fireShell.visible = false;
    }

    // Held item toggle
    itemMeshes.forEach((m, k) => {
      m.visible = k === pose.heldItem;
    });

    drawHud(pose.hud);
  };

  return {
    root,
    applyPose,
    dispose: () => {
      alive = false;
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTextures.forEach((t) => t.dispose());
    },
  };
}
