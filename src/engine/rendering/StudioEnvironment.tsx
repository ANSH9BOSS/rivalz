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

/**
 * Restrained Obsidian Rift PMREM Environment.
 * Provides crisp cool slate upper fill and calibrated deep violet lateral
 * reflection bounce so rough mineral obsidian edges catch subtle architectural definition.
 */
export const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#08070B');

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    // Subtle cool overhead skylight strip for obsidian bevel definition
    const upperSkyMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.58, 0.62, 0.78),
    });
    const topStrip = new THREE.Mesh(boxGeo, upperSkyMat);
    topStrip.position.set(1.2, 7.5, 2.0);
    topStrip.scale.set(10, 0.3, 2.8);
    envScene.add(topStrip);

    // Deep restrained violet rim bounce on left flank
    const leftVioletMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.32, 0.11, 0.56),
    });
    const leftPanel = new THREE.Mesh(boxGeo, leftVioletMat);
    leftPanel.position.set(-7.5, 0.4, 0.5);
    leftPanel.scale.set(0.35, 4.8, 7.2);
    envScene.add(leftPanel);

    // Subtle cool basalt bounce on right flank
    const rightBasaltMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.18, 0.19, 0.25),
    });
    const rightPanel = new THREE.Mesh(boxGeo, rightBasaltMat);
    rightPanel.position.set(7.5, 0.4, 0.5);
    rightPanel.scale.set(0.35, 4.8, 7.2);
    envScene.add(rightPanel);

    const renderTarget = pmremGenerator.fromScene(envScene, 0.04);
    const prevEnv = scene.environment;
    scene.environment = renderTarget.texture;

    boxGeo.dispose();
    upperSkyMat.dispose();
    leftVioletMat.dispose();
    rightBasaltMat.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = prevEnv;
      renderTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};
