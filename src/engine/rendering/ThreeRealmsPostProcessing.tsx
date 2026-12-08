import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { QualityProfile } from '../performance/PerformanceEngine';

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uShadowLift: { value: 0.015 },
    uVibrance: { value: 1.05 },
    uVignette: { value: 0.08 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uShadowLift;
    uniform float uVibrance;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      col += uShadowLift * (1.0 - smoothstep(0.0, 0.25, col));

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uVibrance);

      vec2 centered = vUv - 0.5;
      float dist = length(centered * vec2(1.0, 0.85));
      float vig = 1.0 - smoothstep(0.42, 0.92, dist) * uVignette;
      col *= vig;

      gl_FragColor = vec4(max(col, 0.0), tex.a);
    }
  `,
};

interface ThreeRealmsPostProcessingProps {
  profile: QualityProfile;
  isSoftwareGl: boolean;
}

export const ThreeRealmsPostProcessing: React.FC<
  ThreeRealmsPostProcessingProps
> = ({ profile, isSoftwareGl }) => {
  const { gl, scene, camera, size } = useThree();

  // Only engage multi-pass HDR bloom composer on Ultra hardware tier; High/Auto uses fast native 1-pass MSAA
  const enabled =
    !isSoftwareGl && profile.bloom && profile.level === 'ultra';

  const pipeline = useMemo(() => {
    if (!enabled) return null;

    const width = Math.max(1, Math.floor(size.width * profile.dpr));
    const height = Math.max(1, Math.floor(size.height * profile.dpr));

    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      samples: profile.msaaSamples,
    });

    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(1);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.18,
      0.36,
      0.94,
    );
    composer.addPass(bloomPass);

    const gradePass = new ShaderPass(CinematicGradeShader);
    composer.addPass(gradePass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    return {
      composer,
      renderTarget,
      bloomPass,
      gradePass,
      outputPass,
    };
  }, [
    enabled,
    gl,
    scene,
    camera,
    size.width,
    size.height,
    profile.dpr,
    profile.msaaSamples,
  ]);

  useEffect(() => {
    gl.toneMappingExposure = profile.toneMappingExposure;
  }, [gl, profile.toneMappingExposure]);

  useEffect(() => {
    return () => {
      if (!pipeline) return;
      pipeline.bloomPass.dispose();
      pipeline.gradePass.dispose();
      pipeline.outputPass.dispose();
      pipeline.composer.dispose();
      pipeline.renderTarget.dispose();
    };
  }, [pipeline]);

  useFrame(() => {
    if (!pipeline) return;
    pipeline.composer.render();
  }, enabled ? 1 : 0);

  return null;
};
