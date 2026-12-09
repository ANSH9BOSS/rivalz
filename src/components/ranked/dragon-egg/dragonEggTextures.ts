import * as THREE from 'three';

export interface DragonEggTextureSet {
  grassTop: THREE.CanvasTexture;
  grassSide: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  pathTop: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  oakLogSide: THREE.CanvasTexture;
  oakLogTop: THREE.CanvasTexture;
  oakLeaves: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  playerSkins: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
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

function finalizePixelTexture(
  canvas: HTMLCanvasElement,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function paintGrid16(
  paintPixel: (x: number, y: number, rng: () => number) => string,
  seed: number,
  repeat = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(seed);
  if (ctx) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = paintPixel(x, y, rng);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return finalizePixelTexture(canvas, repeat);
}

function buildPlayerSkinTexture(palette: {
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
  // 64x64 standard Minecraft skin atlas UV layout (modern 64x64)
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(palette.seed);
  if (!ctx) return finalizePixelTexture(canvas);

  const fill = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  const ditherFill = (
    x: number,
    y: number,
    w: number,
    h: number,
    base: string,
    shade: string,
    prob = 0.25,
  ) => {
    for (let py = y; py < y + h; py++) {
      for (let px = x; px < x + w; px++) {
        ctx.fillStyle = rng() < prob ? shade : base;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  };

  // Clear transparent
  ctx.clearRect(0, 0, 64, 64);

  // HEAD (0..32, 0..16): Top(8,0,8,8), Bottom(16,0,8,8), Right(0,8,8,8), Front(8,8,8,8), Left(16,8,8,8), Back(24,8,8,8)
  ditherFill(8, 0, 8, 8, palette.hair, palette.hairShade, 0.35);
  ditherFill(16, 0, 8, 8, palette.skinShade, palette.skin, 0.3);
  ditherFill(0, 8, 8, 8, palette.skin, palette.skinShade, 0.18);
  ditherFill(16, 8, 8, 8, palette.skin, palette.skinShade, 0.18);
  ditherFill(24, 8, 8, 8, palette.hair, palette.hairShade, 0.35);
  // Hair sides + bangs
  ditherFill(0, 8, 8, 3, palette.hair, palette.hairShade, 0.3);
  ditherFill(16, 8, 8, 3, palette.hair, palette.hairShade, 0.3);
  fill(0, 11, 2, 3, palette.hairShade);
  fill(22, 11, 2, 3, palette.hairShade);
  // Face Front (8,8,8,8)
  ditherFill(8, 8, 8, 8, palette.skin, palette.skinShade, 0.14);
  ditherFill(8, 8, 8, 2, palette.hair, palette.hairShade, 0.3);
  fill(8, 10, 1, 1, palette.hair);
  fill(15, 10, 1, 1, palette.hair);
  // Eyes
  fill(9, 12, 1, 1, '#FFFFFF');
  fill(10, 12, 1, 1, palette.eye);
  fill(13, 12, 1, 1, palette.eye);
  fill(14, 12, 1, 1, '#FFFFFF');
  // Subtle nose & mouth
  fill(11, 13, 2, 1, palette.skinShade);
  fill(11, 14, 2, 1, palette.skinShade);

  // TORSO (16..40, 16..32): Top(20,16,8,4), Bottom(28,16,8,4), Right(16,20,4,12), Front(20,20,8,12), Left(28,20,4,12), Back(32,20,8,12)
  ditherFill(16, 16, 24, 16, palette.shirt, palette.shirtTrim, 0.16);
  // Collar & center trim on torso front (20,20,8,12)
  fill(22, 20, 4, 2, palette.skinShade);
  fill(20, 29, 8, 3, palette.shirtTrim);
  fill(23, 22, 2, 7, palette.shirtTrim);

  // RIGHT LEG (0..16, 16..32) & LEFT LEG (16..32, 48..64)
  const paintLeg = (ox: number, oy: number) => {
    ditherFill(ox, oy, 16, 16, palette.pants, palette.boots, 0.12);
    // Top / Waistband
    fill(ox + 4, oy, 4, 4, palette.pants);
    // Boots bottom 3px
    fill(ox, oy + 13, 16, 3, palette.boots);
    fill(ox + 8, oy, 4, 4, palette.boots);
  };
  paintLeg(0, 16);
  paintLeg(16, 48);

  // RIGHT ARM (40..56, 16..32) & LEFT ARM (32..48, 48..64)
  const paintArm = (ox: number, oy: number) => {
    ditherFill(ox, oy, 16, 10, palette.shirt, palette.shirtTrim, 0.18);
    // Cuff
    fill(ox, oy + 9, 16, 1, palette.shirtTrim);
    // Forearm & hand
    ditherFill(ox, oy + 10, 16, 6, palette.skin, palette.skinShade, 0.14);
    fill(ox + 8, oy, 4, 4, palette.skinShade);
  };
  paintArm(40, 16);
  paintArm(32, 48);

  return finalizePixelTexture(canvas);
}

export function createDragonEggTextureSet(): DragonEggTextureSet {
  const grassPalette = ['#5D9C3B', '#68AA43', '#4E8B31', '#74B64B', '#549135'];
  const dirtPalette = ['#866043', '#775338', '#6B4930', '#946B4C', '#5C3D28'];
  const pathPalette = ['#9E8558', '#8F774C', '#AE9464', '#7F6941', '#947B50'];
  const stonePalette = ['#7D8186', '#707479', '#8C9096', '#64686D', '#767A7F'];
  const cobblePalette = ['#686C73', '#565A61', '#7E828A', '#4B4F55', '#70747B'];
  const sandPalette = ['#DBD09E', '#CFC28D', '#E4DAB0', '#C3B680'];

  const grassTop = paintGrid16(
    (_x, _y, rng) => grassPalette[Math.floor(rng() * grassPalette.length)],
    101,
  );

  const grassSide = paintGrid16((x, y, rng) => {
    const overhang = 2 + ((x * 7 + (x % 3)) % 2);
    if (y <= overhang) {
      return grassPalette[Math.floor(rng() * grassPalette.length)];
    }
    if (y === overhang + 1 && rng() < 0.38) {
      return grassPalette[Math.floor(rng() * grassPalette.length)];
    }
    return dirtPalette[Math.floor(rng() * dirtPalette.length)];
  }, 102);

  const dirt = paintGrid16(
    (_x, _y, rng) => dirtPalette[Math.floor(rng() * dirtPalette.length)],
    103,
  );

  const pathTop = paintGrid16((x, y, rng) => {
    if ((x + y * 3) % 11 === 0) return dirtPalette[1];
    return pathPalette[Math.floor(rng() * pathPalette.length)];
  }, 104);

  const stone = paintGrid16((x, y, rng) => {
    const band = (y + Math.floor(x / 3)) % 4 === 0 ? 1 : 0;
    const idx = Math.min(stonePalette.length - 1, Math.floor(rng() * 4) + band);
    return stonePalette[idx];
  }, 105);

  const cobble = paintGrid16((x, y, rng) => {
    if (x % 5 === 0 || y % 4 === 0) return cobblePalette[3];
    return cobblePalette[Math.floor(rng() * cobblePalette.length)];
  }, 106);

  const oakLogSide = paintGrid16((x, _y, rng) => {
    const ridge = x % 3 === 0 ? '#4B3720' : x % 3 === 1 ? '#6A5031' : '#5B4429';
    return rng() < 0.22 ? '#43301C' : ridge;
  }, 107);

  const oakLogTop = paintGrid16((x, y) => {
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const d = Math.max(dx, dy);
    if (d > 6.2) return '#4B3720';
    if (d > 4.2) return '#A68352';
    if (d > 2.2) return '#8B6B40';
    return '#B69362';
  }, 108);

  const oakLeaves = paintGrid16((x, y, rng) => {
    const shade = (x + y) % 5 === 0;
    if (shade && rng() < 0.4) return '#2B5B1B';
    const leafColors = ['#3F7F26', '#4E9232', '#356E1F', '#5DA13E', '#47862D'];
    return leafColors[Math.floor(rng() * leafColors.length)];
  }, 109);

  const sand = paintGrid16(
    (_x, _y, rng) => sandPalette[Math.floor(rng() * sandPalette.length)],
    110,
  );

  const water = paintGrid16((x, y, rng) => {
    const wave = (x + y) % 4 === 0;
    if (wave && rng() < 0.5) return '#56A4F5';
    return rng() < 0.45 ? '#2E72CE' : '#3984DF';
  }, 111, true);

  const playerSkins: [
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
  ] = [
    // P1: Vex (Egg Holder — royal obsidian/gold tunic)
    buildPlayerSkinTexture({
      hair: '#221C29',
      hairShade: '#15101B',
      skin: '#D6A986',
      skinShade: '#BC8C68',
      eye: '#C04AE8',
      shirt: '#262033',
      shirtTrim: '#E2B44B',
      pants: '#1B1924',
      boots: '#100F16',
      seed: 301,
    }),
    // P2: Kael (Explorer — forest teal/cobalt ranger)
    buildPlayerSkinTexture({
      hair: '#4A3121',
      hairShade: '#322015',
      skin: '#E0B899',
      skinShade: '#C69977',
      eye: '#38BDF8',
      shirt: '#2D6B7A',
      shirtTrim: '#89C2CE',
      pants: '#2C3847',
      boots: '#1D222B',
      seed: 302,
    }),
    // P3: Soren (Scout — crimson/slate adventurer)
    buildPlayerSkinTexture({
      hair: '#B8894F',
      hairShade: '#966C3A',
      skin: '#C99672',
      skinShade: '#AC7A58',
      eye: '#34D399',
      shirt: '#7D353C',
      shirtTrim: '#C9B29B',
      pants: '#2F2C33',
      boots: '#1B1A1F',
      seed: 303,
    }),
  ];

  const all = [
    grassTop,
    grassSide,
    dirt,
    pathTop,
    stone,
    cobble,
    oakLogSide,
    oakLogTop,
    oakLeaves,
    sand,
    water,
    ...playerSkins,
  ];

  return {
    grassTop,
    grassSide,
    dirt,
    pathTop,
    stone,
    cobble,
    oakLogSide,
    oakLogTop,
    oakLeaves,
    sand,
    water,
    playerSkins,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
