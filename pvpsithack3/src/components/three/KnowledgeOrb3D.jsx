import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, MeshDistortMaterial, OrbitControls, Sparkles } from '@react-three/drei';
import { useTheme } from '../../context/ThemeContext';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

function OrbMesh({ nodeCount = 8, paused = false }) {
  const ringRef = useRef();
  useFrame((_, delta) => {
    if (paused || !ringRef.current) return;
    ringRef.current.rotation.z += delta * 0.28;
    ringRef.current.rotation.x += delta * 0.14;
  });

  const satellites = Array.from({ length: Math.min(10, Math.max(3, nodeCount)) }).map((_, idx, arr) => {
    const angle = (idx / arr.length) * Math.PI * 2;
    return [Math.cos(angle) * 2.1, Math.sin(angle * 2) * 0.55, Math.sin(angle) * 2.1];
  });

  return (
    <group>
      <Float speed={paused ? 0 : 1.6} rotationIntensity={0.4} floatIntensity={0.6}>
        <mesh>
          <icosahedronGeometry args={[1.25, 4]} />
          <MeshDistortMaterial
            color="#7C3AED"
            emissive="#3B82F6"
            emissiveIntensity={0.55}
            roughness={0.2}
            metalness={0.75}
            distort={0.28}
            speed={paused ? 0 : 2.1}
          />
        </mesh>
      </Float>

      <group ref={ringRef}>
        <mesh rotation={[Math.PI / 2.6, 0, 0]}>
          <torusGeometry args={[2.05, 0.025, 16, 72]} />
          <meshStandardMaterial color="#22D3EE" emissive="#22D3EE" emissiveIntensity={0.8} />
        </mesh>
        {satellites.map((pos, idx) => (
          <mesh key={idx} position={pos}>
            <sphereGeometry args={[0.09, 16, 16]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#22D3EE' : '#A78BFA'}
              emissive={idx % 2 === 0 ? '#22D3EE' : '#7C3AED'}
              emissiveIntensity={0.9}
            />
          </mesh>
        ))}
      </group>

      {!paused && <Sparkles count={45} scale={5} size={2.2} speed={0.35} color="#22D3EE" />}
    </group>
  );
}

function OrbFallback({ topicsCount }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-950/60 via-slate-900/80 to-cyan-950/50 border border-violet-500/20">
      <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-violet-600 via-blue-500 to-cyan-400 shadow-[0_0_50px_rgba(34,211,238,0.35)] flex items-center justify-center">
        <span className="text-xs font-semibold text-white tracking-wide">{topicsCount} Concepts</span>
      </div>
      <p className="mt-3 text-xs text-slate-400">2D Lightweight Mode Active</p>
    </div>
  );
}

export default function KnowledgeOrb3D({ topicsCount = 8 }) {
  const { performanceMode } = useTheme();
  const containerRef = useRef(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting && !document.hidden),
      { threshold: 0.1 }
    );
    if (containerRef.current) observer.observe(containerRef.current);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      observer.disconnect();
    };
  }, []);

  if (performanceMode) {
    return <OrbFallback topicsCount={topicsCount} />;
  }

  return (
    <div ref={containerRef} className="w-full h-full rounded-2xl overflow-hidden">
      <WebGLErrorBoundary fallback={<OrbFallback topicsCount={topicsCount} />}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.3, 5.2], fov: 44 }}
          frameloop={visible ? 'always' : 'never'}
        >
          <ambientLight intensity={0.65} />
          <pointLight position={[5, 5, 5]} intensity={1.8} color="#22D3EE" />
          <pointLight position={[-4, -3, 3]} intensity={1.2} color="#7C3AED" />
          <OrbMesh nodeCount={topicsCount} paused={!visible} />
          <OrbitControls enableZoom={false} enablePan={false} autoRotate={visible} autoRotateSpeed={0.9} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
