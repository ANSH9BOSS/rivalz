import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { QualityProfile } from '../performance/PerformanceEngine';

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uShadowLift: { value: 0.012 },
    uVibrance: { value: 1.07 },
    uVignette: { value: 0.14 },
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

      // Subtle shadow lift so dark obsidian/basalt surface details remain legible
      col += uShadowLift * (1.0 - smoothstep(0.0, 0.25, col));

      // Gentle HDR saturation preservation
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uVibrance);

      // Clean peripheral cinematic framing vignette
      vec2 centered = vUv - 0.5;
      float dist = length(centered * vec2(1.0, 0.85));
      float vig = 1.0 - smoothstep(0.36, 0.88, dist) * uVignette;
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

  const enabled =
    !isSoftwareGl &&
    (profile.bloom || profile.smaa || profile.msaaSamples > 0) &&
    (profile.level === 'ultra' || profile.level === 'high');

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

    let bloomPass: UnrealBloomPass | null = null;
    if (profile.bloom) {
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        profile.level === 'ultra' ? 0.34 : 0.28,
        0.48,
        0.86,
      );
      composer.addPass(bloomPass);
    }

    const gradePass = new ShaderPass(CinematicGradeShader);
    composer.addPass(gradePass);

    let smaaPass: SMAAPass | null = null;
    if (profile.smaa) {
      smaaPass = new SMAAPass();
      smaaPass.setSize(width, height);
      composer.addPass(smaaPass);
    }

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    return {
      composer,
      renderTarget,
      bloomPass,
      gradePass,
      smaaPass,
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
    profile.bloom,
    profile.smaa,
    profile.level,
  ]);

  useEffect(() => {
    gl.toneMappingExposure = profile.toneMappingExposure;
  }, [gl, profile.toneMappingExposure]);

  useEffect(() => {
    return () => {
      if (!pipeline) return;
      pipeline.bloomPass?.dispose();
      pipeline.smaaPass?.dispose();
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
