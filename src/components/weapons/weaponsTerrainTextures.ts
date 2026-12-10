import * as THREE from 'three';

function hashPixel(x: number, y: number, seed: number): number {
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function makePixelTexture(
  draw: (ctx: CanvasRenderingContext2D) => void,
  size = 16,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export interface WeaponsBlockTextureAtlas {
  stone: THREE.CanvasTexture;
  iron_ore: THREE.CanvasTexture;
  gold_ore: THREE.CanvasTexture;
  diamond_ore: THREE.CanvasTexture;
  iron_block: THREE.CanvasTexture;
  gold_block: THREE.CanvasTexture;
  oak_log: THREE.CanvasTexture;
  oak_leaves: THREE.CanvasTexture;
  sculk: THREE.CanvasTexture;
  ice: THREE.CanvasTexture;
  deepslate: THREE.CanvasTexture;
  cobweb: THREE.CanvasTexture;
  dispose: () => void;
}

export function createWeaponsBlockTextures(): WeaponsBlockTextureAtlas {
  const paintNoisyStone = (
    ctx: CanvasRenderingContext2D,
    baseHex: string,
    lightHex: string,
    darkHex: string,
    seed: number,
  ) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hashPixel(x, y, seed);
        if (r > 0.72) {
          ctx.fillStyle = lightHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (r < 0.25) {
          ctx.fillStyle = darkHex;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  };

  const paintOre = (
    ctx: CanvasRenderingContext2D,
    fleckHex: string,
    fleckHighlight: string,
    seed: number,
  ) => {
    paintNoisyStone(ctx, '#73767B', '#878B91', '#5B5E63', seed);
    const specks = [
      [3, 3], [4, 3], [10, 4], [11, 5], [5, 8], [6, 9],
      [11, 11], [12, 11], [3, 12], [8, 6],
    ];
    for (const [sx, sy] of specks) {
      ctx.fillStyle = fleckHex;
      ctx.fillRect(sx, sy, 2, 2);
      ctx.fillStyle = fleckHighlight;
      ctx.fillRect(sx, sy, 1, 1);
    }
  };

  const stone = makePixelTexture((ctx) => {
    paintNoisyStone(ctx, '#73767B', '#888C92', '#5A5D62', 11);
  });

  const deepslate = makePixelTexture((ctx) => {
    paintNoisyStone(ctx, '#26272E', '#33353E', '#191A20', 17);
  });

  const iron_ore = makePixelTexture((ctx) => {
    paintOre(ctx, '#C89E82', '#E5C6B0', 23);
  });

  const gold_ore = makePixelTexture((ctx) => {
    paintOre(ctx, '#D8A22B', '#FCE26B', 29);
  });

  const diamond_ore = makePixelTexture((ctx) => {
    paintOre(ctx, '#2DB9BA', '#7DF9F2', 31);
  });

  const iron_block = makePixelTexture((ctx) => {
    ctx.fillStyle = '#D5D8DC';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#B8BDC4';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = '#E6E9EE';
    ctx.fillRect(2, 2, 12, 2);
    ctx.fillRect(2, 2, 2, 12);
    ctx.fillStyle = '#979DA6';
    ctx.fillRect(2, 13, 12, 1);
  });

  const gold_block = makePixelTexture((ctx) => {
    ctx.fillStyle = '#F6CD3F';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#E0AC28';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = '#FFF18E';
    ctx.fillRect(2, 2, 12, 2);
    ctx.fillRect(2, 2, 2, 12);
    ctx.fillStyle = '#B88416';
    ctx.fillRect(2, 13, 12, 1);
  });

  const oak_log = makePixelTexture((ctx) => {
    ctx.fillStyle = '#6B5133';
    ctx.fillRect(0, 0, 16, 16);
    for (let x = 0; x < 16; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? '#553E24' : '#7C603F';
      ctx.fillRect(x, 0, 1, 16);
    }
    for (let y = 0; y < 16; y += 3) {
      ctx.fillStyle = '#4B361E';
      ctx.fillRect((y * 5) % 14, y, 2, 2);
    }
  });

  const oak_leaves = makePixelTexture((ctx) => {
    ctx.fillStyle = '#365E24';
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hashPixel(x, y, 59);
        if (r > 0.65) {
          ctx.fillStyle = '#4A7C32';
          ctx.fillRect(x, y, 1, 1);
        } else if (r < 0.25) {
          ctx.fillStyle = '#244218';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });

  const sculk = makePixelTexture((ctx) => {
    ctx.fillStyle = '#071A21';
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hashPixel(x, y, 71);
        if (r > 0.8) {
          ctx.fillStyle = '#14B8C4';
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.68) {
          ctx.fillStyle = '#0D5E6B';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });

  const ice = makePixelTexture((ctx) => {
    ctx.fillStyle = '#85C4FF';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#B8E0FF';
    ctx.fillRect(2, 2, 5, 1);
    ctx.fillRect(3, 3, 5, 1);
    ctx.fillRect(9, 10, 4, 1);
    ctx.fillStyle = '#62A8EB';
    ctx.fillRect(0, 14, 16, 2);
  });

  const cobweb = makePixelTexture((ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = '#EDF1F6';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect(i, i, 1, 1);
      ctx.fillRect(15 - i, i, 1, 1);
    }
    ctx.fillRect(7, 0, 2, 16);
    ctx.fillRect(0, 7, 16, 2);
    ctx.fillRect(3, 3, 10, 1);
    ctx.fillRect(3, 12, 10, 1);
    ctx.fillRect(3, 3, 1, 10);
    ctx.fillRect(12, 3, 1, 10);
  });

  const all = [
    stone,
    iron_ore,
    gold_ore,
    diamond_ore,
    iron_block,
    gold_block,
    oak_log,
    oak_leaves,
    sculk,
    ice,
    deepslate,
    cobweb,
  ];

  return {
    stone,
    iron_ore,
    gold_ore,
    diamond_ore,
    iron_block,
    gold_block,
    oak_log,
    oak_leaves,
    sculk,
    ice,
    deepslate,
    cobweb,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
