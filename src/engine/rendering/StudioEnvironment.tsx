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
 * Restrained Moonlit Night & Obsidian Studio PMREM Environment.
 * Provides cool silver-slate skylight and subtle muted violet bounce so
 * materials reflect natural depth without plastic neon glare.
 */
export const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#07070A');

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    // Soft cool moonlight sky overhead strip
    const moonSkyMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.85, 0.88, 1.0),
    });
    const topStrip = new THREE.Mesh(boxGeo, moonSkyMat);
    topStrip.position.set(2.0, 7.0, 1.5);
    topStrip.scale.set(11, 0.35, 3.2);
    envScene.add(topStrip);

    // Subtle deep-violet horizon bounce (restrained, not neon)
    const leftVioletMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.38, 0.14, 0.62),
    });
    const leftPanel = new THREE.Mesh(boxGeo, leftVioletMat);
    leftPanel.position.set(-7.5, 0.5, 0.0);
    leftPanel.scale.set(0.4, 5.5, 8.0);
    envScene.add(leftPanel);

    // Cool slate-obsidian right fill
    const rightSlateMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.24, 0.25, 0.32),
    });
    const rightPanel = new THREE.Mesh(boxGeo, rightSlateMat);
    rightPanel.position.set(7.5, 0.5, 0.0);
    rightPanel.scale.set(0.4, 5.5, 8.0);
    envScene.add(rightPanel);

    const renderTarget = pmremGenerator.fromScene(envScene, 0.045);
    const prevEnv = scene.environment;
    scene.environment = renderTarget.texture;

    boxGeo.dispose();
    moonSkyMat.dispose();
    leftVioletMat.dispose();
    rightSlateMat.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = prevEnv;
      renderTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};
