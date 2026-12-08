import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

function layout3DModel(vizType, nodes) {
  const pos = {};
  if (vizType === 'binary_tree') {
    const coords = [
      [0, 2.2, 0],
      [-2.1, 0.7, 0.3],
      [2.1, 0.7, -0.3],
      [-3.1, -1.0, 0.5],
      [-1.1, -1.0, 0.2],
      [1.1, -1.0, -0.2],
      [3.1, -1.0, -0.5],
    ];
    nodes.forEach((n, i) => {
      pos[n.id] = coords[i] || [(i - 3) * 1.1, -2.2, 0];
    });
  } else if (vizType === 'neural_network') {
    const groups = { input: [], hidden: [], output: [] };
    nodes.forEach((n) => {
      const g = groups[n.group] ? n.group : 'hidden';
      groups[g].push(n);
    });
    const xMap = { input: -3.0, hidden: 0, output: 3.0 };
    Object.entries(groups).forEach(([g, list]) => {
      list.forEach((n, idx) => {
        const y = (idx - (list.length - 1) / 2) * 1.45;
        pos[n.id] = [xMap[g], y, (idx % 2) * 0.3];
      });
    });
  } else if (vizType === 'stack_queue') {
    const stackNodes = nodes.filter((n) => n.group === 'stack');
    const queueNodes = nodes.filter((n) => n.group !== 'stack');
    stackNodes.forEach((n, i) => {
      pos[n.id] = [-2.2, -1.2 + i * 1.1, 0];
    });
    queueNodes.forEach((n, i) => {
      pos[n.id] = [1.0 + i * 1.35, 0, 0];
    });
  } else {
    nodes.forEach((n, i) => {
      if (i === 0 && vizType === 'solar_system') {
        pos[n.id] = [0, 0, 0];
      } else {
        const angle = (i / Math.max(1, nodes.length)) * Math.PI * 2;
        const r = vizType === 'solar_system' ? 1.4 + i * 0.85 : 2.6;
        pos[n.id] = [Math.cos(angle) * r, ((i % 3) - 1) * 0.55, Math.sin(angle) * r];
      }
    });
  }
  return pos;
}

function ModelScene({ viz, highlightId, onSelect, onHover }) {
  const rotRef = useRef();
  const positions = useMemo(() => layout3DModel(viz.viz_type, viz.nodes || []), [viz]);

  useFrame((_, delta) => {
    if (viz.viz_type === 'geometric_model' && rotRef.current) {
      rotRef.current.rotation.y += delta * 0.35;
    }
  });

  if (viz.viz_type === 'geometric_model') {
    return (
      <group ref={rotRef}>
        <mesh>
          <icosahedronGeometry args={[1.65, 0]} />
          <meshStandardMaterial color="#D95732" wireframe emissive="#E8D8CA" emissiveIntensity={0.65} />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[1.6, 0]} />
          <meshPhysicalMaterial color="#E8D8CA" transparent opacity={0.32} roughness={0.18} clearcoat={0.85} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      {(viz.edges || []).map((e, idx) => {
        const p1 = positions[e.from];
        const p2 = positions[e.to];
        if (!p1 || !p2) return null;
        return <Line key={idx} points={[p1, p2]} color="#817A72" lineWidth={1.8} />;
      })}
      {(viz.nodes || []).map((n, idx) => {
        const p = positions[n.id];
        if (!p) return null;
        const isHi = highlightId === n.id;
        const color = isHi ? '#F1E5DA' : idx === 0 ? '#D95732' : '#E8D8CA';
        return (
          <mesh
            key={n.id}
            position={p}
            onClick={() => onSelect?.(n)}
            onPointerOver={() => onHover?.(n)}
            onPointerOut={() => onHover?.(null)}
          >
            {viz.viz_type === 'stack_queue' ? (
              <boxGeometry args={[0.9, 0.55, 0.55]} />
            ) : (
              <sphereGeometry args={[idx === 0 && viz.viz_type === 'solar_system' ? 0.55 : 0.34, 24, 24]} />
            )}
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isHi ? 1.1 : 0.5} />
          </mesh>
        );
      })}
    </group>
  );
}

export default function VisualModel3D({ viz, highlightId, onSelect }) {
  const [hovered, setHovered] = useState(null);

  return (
    <div className="w-full h-[380px] rounded-2xl overflow-hidden bg-[#171714] border border-[#E8D8CA]/25 relative">
      {hovered && (
        <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-xl bg-[#171714]/90 border border-[#D95732]/45 text-xs text-[#F1E5DA] pointer-events-none">
          {hovered.label}
        </div>
      )}
      <WebGLErrorBoundary
        fallback={
          <div className="w-full h-full flex items-center justify-center text-sm text-[#F1E5DA]/75">
            WebGL unavailable — switch to 2D diagram view.
          </div>
        }
      >
        <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.4, 7.2], fov: 46 }}>
          <color attach="background" args={['#171714']} />
          <ambientLight intensity={0.95} />
          <pointLight position={[6, 6, 6]} intensity={1.7} color="#D95732" />
          <pointLight position={[-6, -4, 4]} intensity={1.2} color="#E8D8CA" />
          <ModelScene viz={viz} highlightId={highlightId} onSelect={onSelect} onHover={setHovered} />
          <OrbitControls enableDamping />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
