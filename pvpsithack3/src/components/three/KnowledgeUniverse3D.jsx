import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Line, OrbitControls, Sparkles } from '@react-three/drei';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

function compute3DLayout(nodes) {
  const posMap = {};
  const docs = nodes.filter((n) => n.node_type === 'document');
  const others = nodes.filter((n) => n.node_type !== 'document');

  docs.forEach((d, idx) => {
    const angle = (idx / Math.max(1, docs.length)) * Math.PI * 2;
    const radius = docs.length === 1 ? 0 : 3.2;
    posMap[d.id] = [Math.cos(angle) * radius, 0.3 * Math.sin(idx), Math.sin(angle) * radius];
  });

  const byDoc = {};
  others.forEach((n) => {
    const key = n.document_id || 'global';
    byDoc[key] = byDoc[key] || [];
    byDoc[key].push(n);
  });

  Object.entries(byDoc).forEach(([docId, group]) => {
    const parentDoc = docs.find((d) => d.id === docId);
    const center = parentDoc ? posMap[parentDoc.id] : [0, 0, 0];
    group.forEach((node, idx) => {
      const phi = Math.acos(1 - (2 * (idx + 0.5)) / Math.max(1, group.length));
      const theta = Math.PI * (1 + Math.sqrt(5)) * idx;
      const r = 1.9 + (idx % 3) * 0.45;
      posMap[node.id] = [
        center[0] + r * Math.sin(phi) * Math.cos(theta),
        center[1] + r * Math.cos(phi) * 0.85,
        center[2] + r * Math.sin(phi) * Math.sin(theta),
      ];
    });
  });

  nodes.forEach((n, i) => {
    if (!posMap[n.id]) {
      const a = (i / Math.max(1, nodes.length)) * Math.PI * 2;
      posMap[n.id] = [Math.cos(a) * 2.5, (i % 3) - 1, Math.sin(a) * 2.5];
    }
  });

  return posMap;
}

function getNodeColor(node, isSelected, isNeighbor) {
  if (isSelected) return '#F1E5DA';
  if (node.learning_status?.is_weak) return '#E8D8CA';
  if (node.learning_status?.is_completed) return '#3E7B5E';
  if (node.node_type === 'document') return '#D95732';
  if (isNeighbor) return '#E8D8CA';
  return '#B84929';
}

function GraphScene({ nodes, edges, selectedId, onSelect, onHover, paused }) {
  const groupRef = useRef();

  const positions = useMemo(() => compute3DLayout(nodes), [nodes]);
  const neighborIds = useMemo(() => {
    const s = new Set();
    if (!selectedId) return s;
    edges.forEach((e) => {
      if (e.source === selectedId) s.add(e.target);
      if (e.target === selectedId) s.add(e.source);
    });
    return s;
  }, [edges, selectedId]);

  useFrame((_, delta) => {
    if (!paused && groupRef.current && !selectedId) {
      groupRef.current.rotation.y += delta * 0.08;
    }
  });

  return (
    <group ref={groupRef}>
      {edges.map((e) => {
        const p1 = positions[e.source];
        const p2 = positions[e.target];
        if (!p1 || !p2) return null;
        const highlighted = selectedId && (e.source === selectedId || e.target === selectedId);
        return (
          <Line
            key={e.id}
            points={[p1, p2]}
            color={highlighted ? '#D95732' : '#817A72'}
            lineWidth={highlighted ? 2.2 : 1.1}
            transparent
            opacity={highlighted ? 0.95 : 0.45}
          />
        );
      })}

      {nodes.map((node) => {
        const pos = positions[node.id];
        if (!pos) return null;
        const isSelected = node.id === selectedId;
        const isNeighbor = neighborIds.has(node.id);
        const color = getNodeColor(node, isSelected, isNeighbor);
        const baseRadius = node.node_type === 'document' ? 0.4 : 0.18 + Math.min(0.14, (node.importance || 1) * 0.08);

        return (
          <mesh
            key={node.id}
            position={pos}
            onClick={(ev) => {
              ev.stopPropagation();
              onSelect(node);
            }}
            onPointerOver={(ev) => {
              ev.stopPropagation();
              onHover?.(node);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              onHover?.(null);
              document.body.style.cursor = 'default';
            }}
          >
            <sphereGeometry args={[isSelected ? baseRadius * 1.28 : baseRadius, 24, 24]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={isSelected ? 1.15 : node.learning_status?.is_weak ? 0.85 : 0.55}
              roughness={0.25}
              metalness={0.35}
            />
          </mesh>
        );
      })}

      {!paused && <Sparkles count={50} scale={11} size={2.0} speed={0.25} color="#E8D8CA" />}
    </group>
  );
}

export function KnowledgeGraph2DFallback({ nodes, edges, selectedId, onSelect }) {
  const layout = useMemo(() => {
    const map = {};
    const w = 780;
    const h = 440;
    nodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2;
      const ring = n.node_type === 'document' ? 85 : 165 + (idx % 2) * 35;
      map[n.id] = {
        x: w / 2 + Math.cos(angle) * ring * 1.4,
        y: h / 2 + Math.sin(angle) * ring * 0.9,
      };
    });
    return map;
  }, [nodes]);

  return (
    <div className="w-full h-full bg-[#171714] rounded-2xl border border-[#E8D8CA]/25 overflow-hidden relative">
      <svg viewBox="0 0 780 440" className="w-full h-full">
        {edges.map((e) => {
          const p1 = layout[e.source];
          const p2 = layout[e.target];
          if (!p1 || !p2) return null;
          const active = selectedId && (e.source === selectedId || e.target === selectedId);
          return (
            <line
              key={e.id}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={active ? '#D95732' : '#817A72'}
              strokeWidth={active ? 2 : 1}
              strokeOpacity={active ? 0.9 : 0.45}
            />
          );
        })}
        {nodes.map((n) => {
          const p = layout[n.id];
          if (!p) return null;
          const isSel = n.id === selectedId;
          const fill = getNodeColor(n, isSel, false);
          return (
            <g
              key={n.id}
              transform={`translate(${p.x}, ${p.y})`}
              className="cursor-pointer"
              onClick={() => onSelect(n)}
            >
              <circle r={n.node_type === 'document' ? 14 : 9} fill={fill} stroke="#0F172A" strokeWidth="2" />
              <text
                y={22}
                textAnchor="middle"
                fill="#E2E8F0"
                fontSize="10"
                className="select-none pointer-events-none"
              >
                {n.label.slice(0, 22)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function KnowledgeUniverse3D({ nodes, edges, selectedId, onSelect, force2D = false }) {
  const containerRef = useRef(null);
  const [visible, setVisible] = useState(true);
  const [hoveredNode, setHoveredNode] = useState(null);

  useEffect(() => {
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting && !document.hidden),
      { threshold: 0.08 }
    );
    if (containerRef.current) observer.observe(containerRef.current);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      observer.disconnect();
    };
  }, []);

  if (force2D) {
    return (
      <KnowledgeGraph2DFallback
        nodes={nodes}
        edges={edges}
        selectedId={selectedId}
        onSelect={onSelect}
      />
    );
  }

  return (
    <div ref={containerRef} className="w-full h-full rounded-2xl overflow-hidden bg-[#171714] relative">
      {hoveredNode && (
        <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-xl bg-[#171714]/90 border border-[#D95732]/45 text-xs text-[#F1E5DA] pointer-events-none">
          <span className="font-semibold">{hoveredNode.label}</span>
          <span className="text-[#E8D8CA] ml-2">({hoveredNode.node_type})</span>
        </div>
      )}
      <WebGLErrorBoundary
        fallback={
          <KnowledgeGraph2DFallback
            nodes={nodes}
            edges={edges}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        }
      >
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 1.8, 6.8], fov: 46 }}
          frameloop={visible ? 'always' : 'never'}
        >
          <color attach="background" args={['#171714']} />
          <ambientLight intensity={0.95} />
          <pointLight position={[8, 8, 8]} intensity={1.8} color="#D95732" />
          <pointLight position={[-8, -5, -6]} intensity={1.35} color="#E8D8CA" />
          <GraphScene
            nodes={nodes}
            edges={edges}
            selectedId={selectedId}
            onSelect={onSelect}
            onHover={setHoveredNode}
            paused={!visible}
          />
          <OrbitControls enableDamping dampingFactor={0.08} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
