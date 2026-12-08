import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';
import { IntelligenceOrb } from '../spatial/IntelligenceOrb';

function SpatialOrbScene({ status = 'idle', paused = false }) {
  const outerRingRef = useRef();
  const innerRingRef = useRef();
  const coreRef = useRef();

  const colorMap = {
    idle: '#D95732',
    listening: '#E8D8CA',
    transcribing: '#F1E5DA',
    retrieving: '#D95732',
    generating: '#B84929',
    verifying: '#3E7B5E',
    speaking: '#E8D8CA',
    error: '#EF4444',
  };
  const coreColor = colorMap[status] || '#D95732';
  const speed = status === 'idle' ? 0.35 : 1.1;

  useFrame((_, delta) => {
    if (paused) return;
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += delta * 0.42 * speed;
      outerRingRef.current.rotation.x += delta * 0.16 * speed;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.y -= delta * 0.55 * speed;
    }
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * 0.3 * speed;
    }
  });

  return (
    <group>
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[1.05, 3]} />
        <meshPhysicalMaterial
          color="#F1E5DA"
          emissive={coreColor}
          emissiveIntensity={status === 'idle' ? 0.35 : 0.7}
          roughness={0.14}
          metalness={0.08}
          transmission={0.45}
          thickness={0.75}
          ior={1.45}
          clearcoat={1}
          clearcoatRoughness={0.08}
        />
      </mesh>
      <mesh ref={outerRingRef} rotation={[Math.PI / 2.8, 0.25, 0]}>
        <torusGeometry args={[1.72, 0.045, 16, 64]} />
        <meshPhysicalMaterial color="#E8D8CA" emissive="#D95732" emissiveIntensity={0.45} roughness={0.18} clearcoat={0.8} />
      </mesh>
      <mesh ref={innerRingRef} rotation={[Math.PI / 3.4, -0.5, 0]}>
        <torusGeometry args={[1.45, 0.028, 12, 48]} />
        <meshPhysicalMaterial color="#D95732" emissive="#B84929" emissiveIntensity={0.45} roughness={0.22} clearcoat={0.8} />
      </mesh>
    </group>
  );
}

/**
 * Lightweight, isolated Three.js Spatial AI Orb for Immersive mode (or explicit WebGL view),
 * backed cleanly by WebGLErrorBoundary and instant CSS 3D IntelligenceOrb fallback.
 */
export default function SpatialOrb3D({ status = 'idle', size = 112 }) {
  const wrapRef = useRef(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting && !document.hidden),
      { threshold: 0.1 }
    );
    if (wrapRef.current) observer.observe(wrapRef.current);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      style={{ width: size, height: size }}
      className="relative rounded-full overflow-hidden mx-auto"
      aria-label={`3D AI Orb (${status})`}
    >
      <WebGLErrorBoundary fallback={<IntelligenceOrb status={status} size={size} showStatusBadge={false} />}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.2, 4.3], fov: 42 }}
          frameloop={visible ? 'always' : 'never'}
          gl={{ alpha: true, antialias: true }}
        >
          <ambientLight intensity={0.9} />
          <pointLight position={[4, 4, 4]} intensity={1.5} color="#FFFFFF" />
          <pointLight position={[-4, -3, 3]} intensity={1.1} color="#97A9FA" />
          <SpatialOrbScene status={status} paused={!visible} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
