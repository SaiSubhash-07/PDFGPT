import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uDark;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    vec2 distVec = uv - uPointer;
    float d = length(distVec);

    // Localized wave propagation & UV refraction displacement
    float ripple = sin(d * 22.0 - uTime * 2.1) * exp(-d * 4.5) * 0.035;
    float waveX = sin(uv.y * 5.0 + uTime * 0.55) * 0.025;
    float waveY = cos(uv.x * 4.5 - uTime * 0.45) * 0.025;
    vec2 displaced = uv + distVec * ripple + vec2(waveX, waveY);

    // Warm ivory + amber Fresnel highlights vs dark obsidian
    vec3 ivory = mix(vec3(0.957, 0.937, 0.906), vec3(0.067, 0.067, 0.075), uDark);
    vec3 amber = mix(vec3(1.0, 0.722, 0.420), vec3(0.784, 0.290, 0.039), uDark * 0.6);
    vec3 orange = vec3(1.0, 0.475, 0.094);

    float caustics = 0.5 + 0.5 * sin(displaced.x * 7.0 + sin(displaced.y * 6.0 + uTime * 0.6));
    float spec = smoothstep(0.55, 0.98, caustics) * 0.22;
    float pointerGlow = exp(-d * 3.8) * 0.28;

    vec3 col = mix(ivory, amber, caustics * 0.25 + pointerGlow);
    col += orange * (spec * 0.55 + pointerGlow * 0.4);

    gl_FragColor = vec4(col, 0.42);
  }
`;

function ShaderPlane({ dark = false, paused = false }) {
  const meshRef = useRef();
  const pointerTarget = useRef(new THREE.Vector2(0.5, 0.5));

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uDark: { value: dark ? 1.0 : 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    uniforms.uDark.value = dark ? 1.0 : 0.0;
  }, [dark, uniforms]);

  useFrame(({ pointer }, delta) => {
    if (paused) return;
    uniforms.uTime.value += delta;
    pointerTarget.current.set(pointer.x * 0.5 + 0.5, pointer.y * 0.5 + 0.5);
    uniforms.uPointer.value.lerp(pointerTarget.current, 0.08);
  });

  return (
    <mesh ref={meshRef}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

/**
 * Isolated optional GLSL caustic & pointer-wave backdrop strictly for Cinematic mode.
 * Pauses on hidden tab and falls back cleanly without blocking DOM pointer events.
 */
export default function CinematicRefractionShader({ dark = false }) {
  const [visible, setVisible] = useState(typeof document !== 'undefined' ? !document.hidden : true);

  useEffect(() => {
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return (
    <div className="fixed inset-0 -z-10 pointer-events-none select-none opacity-85" aria-hidden="true">
      <WebGLErrorBoundary fallback={null}>
        <Canvas
          dpr={[1, 1.25]}
          frameloop={visible ? 'always' : 'never'}
          gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}
        >
          <ShaderPlane dark={dark} paused={!visible} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
