import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

function ModuleObjectMesh({ variant = 'login', active = false, paused = false }) {
  const groupRef = useRef();
  const orbitRef = useRef();

  useFrame(({ pointer }, delta) => {
    if (paused) return;
    const speed = active ? 1.15 : 0.28;
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.22 * speed;
      groupRef.current.rotation.x += (pointer.y * 0.28 - groupRef.current.rotation.x) * 0.05;
      groupRef.current.rotation.z += (pointer.x * -0.18 - groupRef.current.rotation.z) * 0.05;
    }
    if (orbitRef.current) {
      orbitRef.current.rotation.z -= delta * 0.36 * speed;
    }
  });

  if (variant === 'flashcards') {
    return (
      <group ref={groupRef}>
        {[-0.28, 0, 0.28].map((zOff, i) => (
          <mesh key={i} position={[i * 0.14 - 0.14, i * 0.1 - 0.1, zOff]} rotation={[0.08, -0.18 + i * 0.09, (i - 1) * 0.07]}>
            <boxGeometry args={[1.6, 1.05, 0.09]} />
            {i === 2 ? (
              <meshPhysicalMaterial
                color="#F1E5DA"
                attenuationColor="#E8D8CA"
                transmission={0.78}
                thickness={0.9}
                ior={1.45}
                roughness={0.08}
                clearcoat={1}
              />
            ) : (
              <meshStandardMaterial color={i === 1 ? '#D95732' : '#E8D8CA'} transparent opacity={0.62} roughness={0.22} />
            )}
          </mesh>
        ))}
      </group>
    );
  }

  if (variant === 'mindmap' || variant === 'universe') {
    const sats = [
      [-1.35, 0.55, 0.2],
      [1.3, 0.45, -0.3],
      [-0.8, -0.85, -0.25],
      [1.05, -0.7, 0.35],
    ];
    return (
      <group ref={groupRef}>
        <mesh>
          <sphereGeometry args={[0.72, 28, 28]} />
          <meshPhysicalMaterial
            color="#F1E5DA"
            attenuationColor="#E8D8CA"
            transmission={0.82}
            thickness={1.4}
            ior={1.48}
            roughness={0.07}
            clearcoat={1}
          />
        </mesh>
        <mesh scale={0.34}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#D95732" emissive="#B84929" emissiveIntensity={0.65} />
        </mesh>
        {sats.map((pos, idx) => (
          <group key={idx}>
            <Line points={[[0, 0, 0], pos]} color="#E8D8CA" lineWidth={1.6} />
            <mesh position={pos}>
              <sphereGeometry args={[0.24, 18, 18]} />
              <meshStandardMaterial color={idx % 2 === 0 ? '#D95732' : '#E8D8CA'} roughness={0.2} metalness={0.25} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (variant === 'recovery') {
    const pts = [
      [-1.15, -0.55, 0],
      [0, 0.05, 0.2],
      [1.15, 0.65, 0],
    ];
    return (
      <group ref={groupRef}>
        <Line points={pts} color="#E8D8CA" lineWidth={2.5} />
        {pts.map((p, idx) => (
          <mesh key={idx} position={p}>
            <octahedronGeometry args={[idx === 2 ? 0.42 : 0.34, 1]} />
            <meshStandardMaterial
              color={idx === 0 ? '#D95732' : '#E8D8CA'}
              emissive="#B84929"
              emissiveIntensity={idx === 0 ? 0.6 : 0.25}
              roughness={0.18}
            />
          </mesh>
        ))}
      </group>
    );
  }

  if (variant === 'quiz') {
    return (
      <group ref={groupRef}>
        <mesh position={[0, 0.2, 0]} rotation={[0.25, 0.3, 0]}>
          <dodecahedronGeometry args={[0.92, 0]} />
          <meshPhysicalMaterial
            color="#F1E5DA"
            attenuationColor="#E8D8CA"
            transmission={0.8}
            thickness={1.2}
            ior={1.48}
            roughness={0.08}
            clearcoat={1}
          />
        </mesh>
        <mesh ref={orbitRef} position={[0, -0.55, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <boxGeometry args={[1.65, 1.0, 0.14]} />
          <meshStandardMaterial color="#D95732" transparent opacity={0.55} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  // Default / login / voice / notes amber-glass lens core + orbital ring
  return (
    <group ref={groupRef}>
      <mesh>
        <icosahedronGeometry args={[1.08, 2]} />
        <meshPhysicalMaterial
          color="#F1E5DA"
          attenuationColor="#E8D8CA"
          attenuationDistance={1.55}
          transmission={0.82}
          thickness={1.4}
          ior={1.48}
          roughness={0.08}
          metalness={0.04}
          clearcoat={1}
          clearcoatRoughness={0.06}
        />
      </mesh>

      <mesh scale={0.52}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#D95732"
          emissive="#B84929"
          emissiveIntensity={active ? 0.95 : 0.45}
          roughness={0.22}
          metalness={0.35}
        />
      </mesh>

      <mesh ref={orbitRef} rotation={[Math.PI / 2.6, 0.3, 0]}>
        <torusGeometry args={[1.62, 0.055, 18, 72]} />
        <meshStandardMaterial
          color="#E8D8CA"
          emissive="#D95732"
          emissiveIntensity={0.32}
          roughness={0.16}
          metalness={0.38}
        />
      </mesh>
    </group>
  );
}

/**
 * Shared Lazy Three.js Module-Specific Amber-Glass Sculpture.
 * Automatically pauses offscreen and when tab is hidden; bounded DPR and WebGLErrorBoundary safe.
 */
export default function GlassSculpture3D({
  variant = 'login',
  active = false,
  height = 176,
  fallback = null,
}) {
  const wrapRef = useRef(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting && !document.hidden),
      { threshold: 0.05 }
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
      style={{ height }}
      className="w-full relative overflow-hidden rounded-2xl select-none"
    >
      <WebGLErrorBoundary fallback={fallback}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.2, 4.35], fov: 42 }}
          frameloop={visible ? 'always' : 'never'}
          gl={{ alpha: true, antialias: true }}
        >
          <ambientLight intensity={1.1} />
          <directionalLight position={[4, 5, 4]} intensity={1.85} color="#F1E5DA" />
          <pointLight position={[-4, -2, 3]} intensity={1.45} color="#D95732" />
          <pointLight position={[3, -3, -2]} intensity={0.95} color="#E8D8CA" />
          <ModuleObjectMesh variant={variant} active={active} paused={!visible} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
