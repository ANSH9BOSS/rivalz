import * as THREE from 'three';
import { CONCEPT_LOGO_ASSETS } from '../../data/corruptionRegistry';
import { buildPixelExtrusionGeometryFromRgba } from '../minecraft/PixelArtExtruder';
import { loadCrispLogoPixelGrid } from './TransparentLogoLoader';
import type { ConceptId } from '../../types/brand';

export interface ConceptLogo3DHandle {
  conceptId: ConceptId;
  group: THREE.Group;
  setOpacity: (alpha: number) => void;
  setHoverIntensity: (hover: number) => void;
  dispose: () => void;
}

function makePixelCanvasTexture(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = new ImageData(new Uint8ClampedArray(rgba), width, height);
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSelectiveEmissiveTexture(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  predicate: (r: number, g: number, b: number, px: number, py: number) => boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const out = ctx.createImageData(width, height);
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const i = (py * width + px) * 4;
        if (rgba[i + 3] < 128) {
          out.data[i + 3] = 255;
          continue;
        }
        const r = rgba[i];
        const g = rgba[i + 1];
        const b = rgba[i + 2];
        if (predicate(r, g, b, px, py)) {
          out.data[i] = r;
          out.data[i + 1] = g;
          out.data[i + 2] = b;
          out.data[i + 3] = 255;
        } else {
          out.data[i] = 0;
          out.data[i + 1] = 0;
          out.data[i + 2] = 0;
          out.data[i + 3] = 255;
        }
      }
    }
    ctx.putImageData(out, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Generates an exact 24x24 pixel-art sword sprite oriented bottom-left (pommel)
 * to top-right (tip), or horizontally mirrored for symmetrical crossing.
 */
function buildPixelSwordRgba(mirrored: boolean): Uint8ClampedArray {
  const size = 24;
  const rgba = new Uint8ClampedArray(size * size * 4);

  const setPx = (x: number, y: number, hex: string) => {
    const fx = mirrored ? size - 1 - x : x;
    if (fx < 0 || fx >= size || y < 0 || y >= size) return;
    const i = (y * size + fx) * 4;
    const [r, g, b] = parseHexRgb(hex);
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = 255;
  };

  // Brushed metallic silver blade body along main anti-diagonal
  for (let t = 8; t <= 19; t++) {
    const bx = t;
    const by = size - 1 - t;
    // Center fuller spine
    setPx(bx, by, '#5B6273');
    // Upper-left specular silver edge
    setPx(bx - 1, by, '#E8ECF4');
    setPx(bx, by - 1, '#FFFFFF');
    // Lower-right bevel edge
    setPx(bx + 1, by, '#9CA4B5');
    setPx(bx, by + 1, '#848C9E');
  }

  // Razor tip (top-right corner at x=20..21, y=2..3)
  setPx(19, 3, '#FFFFFF');
  setPx(20, 4, '#D6DCE8');
  setPx(20, 3, '#FFFFFF');
  setPx(20, 2, '#E8ECF4');
  setPx(21, 3, '#C2C9D6');
  setPx(21, 2, '#FFFFFF');

  // Restrained amber hilt collar inlay
  setPx(8, 15, '#E0A45B');

  // Crossguard perpendicular through (6..7, 16..17)
  const guardCells: Array<[number, number, string]> = [
    [3, 13, '#262933'],
    [4, 13, '#4E5566'],
    [4, 14, '#5A6275'],
    [5, 14, '#363A47'],
    [5, 15, '#5A6275'],
    [6, 15, '#2C303B'],
    [6, 16, '#E0A45B'],
    [7, 16, '#F2C382'],
    [6, 17, '#C98A40'],
    [7, 17, '#E0A45B'],
    [8, 17, '#363A47'],
    [8, 18, '#4E5566'],
    [9, 18, '#2C303B'],
    [9, 19, '#4E5566'],
    [10, 19, '#262933'],
    [10, 20, '#1D1F27'],
  ];
  for (const [gx, gy, hex] of guardCells) {
    setPx(gx, gy, hex);
  }

  // Dark forged grip
  const gripCells: Array<[number, number, string]> = [
    [5, 17, '#1B1D24'],
    [5, 18, '#2D303B'],
    [4, 18, '#181A20'],
    [4, 19, '#2A2D38'],
    [3, 19, '#16181E'],
    [3, 20, '#262933'],
  ];
  for (const [gx, gy, hex] of gripCells) {
    setPx(gx, gy, hex);
  }

  // Restrained amber pommel cap
  setPx(2, 20, '#B87D38');
  setPx(3, 21, '#B87D38');
  setPx(2, 21, '#E0A45B');
  setPx(1, 21, '#E0A45B');
  setPx(2, 22, '#C98A40');
  setPx(1, 22, '#F2C382');

  return rgba;
}

/**
 * Constructs an authentic, non-flat sculpted 3D representation for any official concept logo:
 * - `ranked`: Extruded 3D pixel sculpture built directly from `/assets/aistudio/image_4d91798e.png`
 *   with black background cleanly removed and studio metallic finish.
 * - `corrupted`: Extruded 3D pixel sculpture built directly from `/assets/aistudio/image_95fe106d.png`
 *   with subtle inner violet crystalline luminescence.
 * - `weapons`: Symmetrical 3D crossed Minecraft pixel swords with metallic silver blades,
 *   dark forged hilts, and restrained amber accents (z-offset so blades never z-fight).
 */
export async function createConceptLogo3D(
  conceptId: ConceptId,
  targetHeight = 1.85,
): Promise<ConceptLogo3DHandle> {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];
  const textures: THREE.Texture[] = [];

  if (conceptId === 'weapons') {
    const frontRgba = buildPixelSwordRgba(false);
    const backRgba = buildPixelSwordRgba(true);

    const frontEx = buildPixelExtrusionGeometryFromRgba(
      frontRgba,
      24,
      24,
      targetHeight,
      0.068,
    );
    const backEx = buildPixelExtrusionGeometryFromRgba(
      backRgba,
      24,
      24,
      targetHeight,
      0.068,
    );

    const frontTex = makePixelCanvasTexture(frontRgba, 24, 24);
    const backTex = makePixelCanvasTexture(backRgba, 24, 24);

    const amberPredicate = (r: number, g: number, b: number) =>
      r > 180 && g > 120 && b < 140;
    const frontEmissive = makeSelectiveEmissiveTexture(frontRgba, 24, 24, amberPredicate);
    const backEmissive = makeSelectiveEmissiveTexture(backRgba, 24, 24, amberPredicate);

    const makeSwordMat = (
      map: THREE.Texture,
      emissiveMap: THREE.Texture,
    ) =>
      new THREE.MeshStandardMaterial({
        map,
        emissiveMap,
        emissive: new THREE.Color('#E0A45B'),
        emissiveIntensity: 0.24,
        vertexColors: true,
        metalness: 0.86,
        roughness: 0.22,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 1,
      });

    const frontMat = makeSwordMat(frontTex, frontEmissive);
    const backMat = makeSwordMat(backTex, backEmissive);

    const frontMesh = new THREE.Mesh(frontEx.geometry, frontMat);
    frontMesh.position.z = 0.055;
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;

    const backMesh = new THREE.Mesh(backEx.geometry, backMat);
    backMesh.position.z = -0.055;
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;

    group.add(backMesh, frontMesh);

    geometries.push(frontEx.geometry, backEx.geometry);
    materials.push(frontMat, backMat);
    textures.push(frontTex, backTex, frontEmissive, backEmissive);
  } else {
    const spec = CONCEPT_LOGO_ASSETS[conceptId];
    const isRanked = conceptId === 'ranked';
    const gridSize = 52;
    const sampled = await loadCrispLogoPixelGrid(spec.logoPath, gridSize, isRanked);

    const ex = buildPixelExtrusionGeometryFromRgba(
      sampled.rgba,
      sampled.width,
      sampled.height,
      targetHeight,
      isRanked ? 0.145 : 0.135,
    );

    const colorTex = makePixelCanvasTexture(sampled.rgba, sampled.width, sampled.height);
    const emissiveTex = makeSelectiveEmissiveTexture(
      sampled.rgba,
      sampled.width,
      sampled.height,
      (r, g, b) => {
        if (isRanked) {
          // Subtle luminous catch only on bright gold trophy highlights
          return r > 235 && g > 210 && b > 140;
        }
        // Subtle inner violet energy inside Corrupted crest
        return b > 140 && b > g * 1.15;
      },
    );

    const mat = new THREE.MeshStandardMaterial({
      map: colorTex,
      emissiveMap: emissiveTex,
      emissive: new THREE.Color(isRanked ? '#FFE28A' : '#873CFF'),
      emissiveIntensity: isRanked ? 0.14 : 0.34,
      vertexColors: true,
      metalness: isRanked ? 0.48 : 0.44,
      roughness: isRanked ? 0.26 : 0.28,
      envMapIntensity: isRanked ? 1.4 : 1.25,
      transparent: true,
      opacity: 1,
    });

    const mesh = new THREE.Mesh(ex.geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    geometries.push(ex.geometry);
    materials.push(mat);
    textures.push(colorTex, emissiveTex);
  }

  return {
    conceptId,
    group,
    setOpacity: (alpha: number) => {
      const clamped = THREE.MathUtils.clamp(alpha, 0, 1);
      for (const m of materials) {
        m.opacity = clamped;
        m.transparent = clamped < 0.995;
        m.depthWrite = clamped >= 0.96;
      }
      group.visible = clamped > 0.015;
    },
    setHoverIntensity: (hover: number) => {
      const baseEmissive =
        conceptId === 'ranked' ? 0.14 : conceptId === 'weapons' ? 0.24 : 0.34;
      for (const m of materials) {
        m.emissiveIntensity = baseEmissive + hover * 0.2;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
