import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

export function ensureIndexedTangents(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  if (!pos || !geo.attributes.normal || !geo.attributes.uv) return;
  if (!geo.index) {
    const count = pos.count;
    const indices = new Uint32Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  geo.computeTangents();
}

/**
 * HDR Cinematic Three-Realm Studio PMREM Environment.
 * Provides an overhead moonlight skylight, frontal crystalline softbox for logo clearcoat speculars,
 * left corrupted violet rim fill, right volcanic ember rim fill, and dark ground bounce
 * so obsidian/basalt surfaces retain razor-sharp relief without crushing black.
 */
export const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#0E0D16');

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    // Overhead cool celestial moonlight skylight dome card (HDR)
    const upperSkyMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.9, 2.05, 2.45),
    });
    const topStrip = new THREE.Mesh(boxGeo, upperSkyMat);
    topStrip.position.set(0, 8.2, 1.5);
    topStrip.scale.set(14, 0.35, 5.5);
    envScene.add(topStrip);

    // Frontal angled softbox for crisp diagonal bevel highlights on metallic steel & 3D logo
    const frontSoftboxMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.45, 1.4, 1.75),
    });
    const frontSoftbox = new THREE.Mesh(boxGeo, frontSoftboxMat);
    frontSoftbox.position.set(2.2, 4.4, 8.2);
    frontSoftbox.rotation.set(0.35, 0.25, 0);
    frontSoftbox.scale.set(7.5, 2.2, 0.3);
    envScene.add(frontSoftbox);

    // Left Corrupted realm violet softbox
    const leftVioletMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.35, 0.42, 2.45),
    });
    const leftPanel = new THREE.Mesh(boxGeo, leftVioletMat);
    leftPanel.position.set(-8.5, 0.8, 0.5);
    leftPanel.scale.set(0.4, 6.2, 8.5);
    envScene.add(leftPanel);

    // Right Weapons realm warm ember bounce softbox
    const rightEmberMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.05, 0.72, 0.24),
    });
    const rightPanel = new THREE.Mesh(boxGeo, rightEmberMat);
    rightPanel.position.set(8.5, 0.8, 0.5);
    rightPanel.scale.set(0.4, 6.2, 8.5);
    envScene.add(rightPanel);

    // Subtle cool-slate ground bounce so underside bevels stay legible
    const floorMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.24, 0.22, 0.32),
    });
    const floorPanel = new THREE.Mesh(boxGeo, floorMat);
    floorPanel.position.set(0, -6.5, 0);
    floorPanel.scale.set(18, 0.3, 18);
    envScene.add(floorPanel);

    const renderTarget = pmremGenerator.fromScene(envScene, 0.035);
    const prevEnv = scene.environment;
    scene.environment = renderTarget.texture;

    boxGeo.dispose();
    upperSkyMat.dispose();
    frontSoftboxMat.dispose();
    leftVioletMat.dispose();
    rightEmberMat.dispose();
    floorMat.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = prevEnv;
      renderTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};
