import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ChevronRight, FlaskConical, Info, Layers, Network, TrendingUp } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { DepthSurface, SpatialQuantityControl } from '../components/spatial/SpatialPrimitives';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput, GlassSelect, LiquidGlassSurface } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

const VisualModel3D = lazy(() => import('../components/three/VisualModel3D'));

const VIZ_OPTIONS = [
  { id: 'mind_map', label: 'Mind Map' },
  { id: 'flowchart', label: 'Flowchart' },
  { id: 'concept_map', label: 'Concept Map' },
  { id: 'architecture', label: 'Architecture Diagram' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'comparison', label: 'Comparison Chart' },
  { id: 'binary_tree', label: '3D Binary Tree' },
  { id: 'graph_traversal', label: '3D Graph Traversal' },
  { id: 'stack_queue', label: '3D Stack & Queue' },
  { id: 'neural_network', label: '3D Neural Network' },
  { id: 'solar_system', label: '3D Solar System' },
  { id: 'geometric_model', label: '3D Geometric Model' },
];

/**
 * Deterministic Interactive Simulations (Section 26):
 * 1) Computer Networks Packet Routing Topology
 * 2) Machine Learning Linear Regression Explorer (deterministic OLS calculation)
 */
function DeterministicConceptSimulator() {
  const [sim, setSim] = useState('networks');
  const [packetHop, setPacketHop] = useState(0);
  const [slope, setSlope] = useState(1.6);
  const [intercept, setIntercept] = useState(1.0);

  const samplePts = [
    { x: 1, y: 2.5 },
    { x: 2, y: 4.1 },
    { x: 3, y: 5.9 },
    { x: 4, y: 7.4 },
    { x: 5, y: 9.2 },
  ];
  const mse = (
    samplePts.reduce((acc, p) => {
      const pred = slope * p.x + intercept;
      return acc + (p.y - pred) ** 2;
    }, 0) / samplePts.length
  ).toFixed(3);

  const hops = ['Client Host', 'Edge Switch', 'Core Router A', 'Gateway Router B', 'Destination Server'];

  return (
    <DepthSurface level={2} className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-neutral)] pb-3">
        <div>
          <h2 className="font-display font-bold text-base text-[var(--ink)]">
            Interactive Deterministic Concept Lab
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Computed deterministically in-browser — no fabricated AI numbers.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSim('networks')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
              sim === 'networks'
                ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)]'
                : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
            }`}
          >
            <Network className="w-3.5 h-3.5" /> Network Topology
          </button>
          <button
            type="button"
            onClick={() => setSim('ml')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
              sim === 'ml'
                ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)]'
                : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" /> Linear Regression MSE
          </button>
        </div>
      </div>

      {sim === 'networks' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--ink)]">
              Active Packet Hop: <strong className="text-[#D95732]">{hops[packetHop]}</strong> (TTL: {64 - packetHop})
            </div>
            <button
              type="button"
              onClick={() => setPacketHop((h) => (h + 1) % hops.length)}
              className="px-3.5 py-1.5 rounded-xl bg-[#D95732] hover:bg-[#B84929] text-white text-xs font-semibold cursor-pointer shadow-xs transition-colors"
            >
              Step Packet Forward
            </button>
          </div>
          <svg viewBox="0 0 760 140" className="w-full h-36 rounded-2xl bg-[#171714] border border-[#E8D8CA]/25">
            {hops.map((label, i) => {
              const x = 80 + i * 150;
              const active = i === packetHop;
              return (
                <g key={label}>
                  {i < hops.length - 1 && (
                    <line x1={x + 26} y1={65} x2={x + 124} y2={65} stroke={i < packetHop ? '#D95732' : '#4A453E'} strokeWidth="2.5" />
                  )}
                  <rect
                    x={x - 28}
                    y={43}
                    width={56}
                    height={44}
                    rx={12}
                    fill={active ? '#D95732' : '#26231F'}
                    stroke={active ? '#F1E5DA' : '#E8D8CA'}
                    strokeWidth={active ? 2.5 : 1.2}
                  />
                  <text x={x} y={69} textAnchor="middle" fill="#F1E5DA" fontSize="11" fontWeight="600">
                    {i === 0 || i === 4 ? 'HOST' : i === 1 ? 'SW' : 'RTR'}
                  </text>
                  <text x={x} y={110} textAnchor="middle" fill="#E8D8CA" fontSize="10">
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="grid md:grid-cols-3 gap-5 items-center">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-[var(--ink)] flex justify-between tabular-nums">
                <span>Slope (w)</span>
                <span>{slope.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min="0"
                max="3"
                step="0.1"
                value={slope}
                onChange={(e) => setSlope(Number(e.target.value))}
                className="w-full accent-[#D95732]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink)] flex justify-between tabular-nums">
                <span>Intercept (b)</span>
                <span>{intercept.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min="-2"
                max="4"
                step="0.2"
                value={intercept}
                onChange={(e) => setIntercept(Number(e.target.value))}
                className="w-full accent-[#D95732]"
              />
            </div>
            <div className="p-3 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs text-[var(--ink)] tabular-nums">
              Model: <strong>y = {slope.toFixed(2)}x + {intercept.toFixed(2)}</strong>
              <div>Mean Squared Error: <strong>{mse}</strong></div>
            </div>
          </div>

          <svg viewBox="0 0 420 220" className="md:col-span-2 w-full h-52 rounded-2xl bg-[#171714] border border-[#E8D8CA]/25">
            <line x1="40" y1="190" x2="390" y2="190" stroke="#4A453E" strokeWidth="1.5" />
            <line x1="40" y1="20" x2="40" y2="190" stroke="#4A453E" strokeWidth="1.5" />
            <line
              x1={40}
              y1={190 - intercept * 16}
              x2={40 + 5.5 * 60}
              y2={190 - (slope * 5.5 + intercept) * 16}
              stroke="#D95732"
              strokeWidth="2.5"
            />
            {samplePts.map((pt, i) => {
              const cx = 40 + pt.x * 60;
              const cy = 190 - pt.y * 16;
              return <circle key={i} cx={cx} cy={cy} r="5.5" fill="#E8D8CA" stroke="#F1E5DA" strokeWidth="1.5" />;
            })}
          </svg>
        </div>
      )}
    </DepthSurface>
  );
}

function StructuredDiagram2D({ viz, highlightId, onSelect }) {
  const nodes = viz?.nodes || [];
  const edges = viz?.edges || [];
  const w = 820;
  const h = 420;

  const posMap = {};
  if (viz?.viz_type === 'flowchart' || viz?.viz_type === 'timeline') {
    nodes.forEach((n, idx) => {
      const cols = Math.min(4, Math.max(2, Math.ceil(nodes.length / 2)));
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      posMap[n.id] = {
        x: 115 + col * ((w - 230) / Math.max(1, cols - 1)),
        y: 120 + row * 170,
      };
    });
  } else {
    nodes.forEach((n, idx) => {
      if (idx === 0) {
        posMap[n.id] = { x: w / 2, y: h / 2 };
      } else {
        const angle = ((idx - 1) / Math.max(1, nodes.length - 1)) * Math.PI * 2;
        posMap[n.id] = {
          x: w / 2 + Math.cos(angle) * 260,
          y: h / 2 + Math.sin(angle) * 145,
        };
      }
    });
  }

  return (
    <div className="w-full h-[380px] rounded-2xl bg-[#171714] border border-[#E8D8CA]/25 overflow-hidden">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#E8D8CA" />
          </marker>
        </defs>
        {edges.map((e, i) => {
          const p1 = posMap[e.from];
          const p2 = posMap[e.to];
          if (!p1 || !p2) return null;
          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2;
          return (
            <g key={i}>
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="#817A72"
                strokeWidth="1.6"
                markerEnd={viz?.viz_type === 'flowchart' ? 'url(#arrow)' : undefined}
              />
              {e.label && (
                <text x={mx} y={my - 5} textAnchor="middle" fill="#E8D8CA" fontSize="10">
                  {e.label}
                </text>
              )}
            </g>
          );
        })}
        {nodes.map((n, i) => {
          const p = posMap[n.id];
          if (!p) return null;
          const isHi = highlightId === n.id;
          return (
            <g key={n.id} transform={`translate(${p.x}, ${p.y})`} className="cursor-pointer" onClick={() => onSelect?.(n)}>
              <rect
                x={-72}
                y={-22}
                width={144}
                height={44}
                rx={12}
                fill={isHi ? '#D95732' : i === 0 ? '#2D2923' : '#211F1B'}
                stroke={isHi ? '#F1E5DA' : '#E8D8CA'}
                strokeWidth={isHi ? 2.2 : 1.2}
              />
              <text y={4} textAnchor="middle" fill="#F1E5DA" fontSize="11" fontWeight="600">
                {n.label.slice(0, 20)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function VisualLearningLabPage({ defaultType = 'binary_tree', title = '3D Concept Lab' }) {
  const { graphicsQuality } = useTheme();
  const [vizType, setVizType] = useState(defaultType);
  const [topic, setTopic] = useState('Binary Search Tree Traversal');
  const [nodeLimit, setNodeLimit] = useState(12);
  const [viz, setViz] = useState(null);
  const [activeStep, setActiveStep] = useState(0);
  const [selectedNode, setSelectedNode] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setVizType(defaultType);
    if (defaultType === 'mind_map') {
      setTopic('Core Workshop Concepts');
    }
  }, [defaultType]);

  const handleGenerate = async (overrideType) => {
    const t = overrideType || vizType;
    setLoading(true);
    try {
      const data = await apiRequest('/visualizations/generate', {
        method: 'POST',
        body: JSON.stringify({ viz_type: t, topic }),
      });
      setViz(data);
      setActiveStep(0);
      setSelectedNode(data.nodes?.[0] || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleGenerate(defaultType).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultType]);

  const currentStepObj = viz?.steps?.[activeStep];
  const highlightId = selectedNode?.id || currentStepObj?.highlight_node;
  const visibleNodes = (viz?.nodes || []).slice(0, Math.max(3, Number(nodeLimit) || 12));
  const visibleNodeIds = new Set(visibleNodes.map((n) => n.id));
  const displayedViz = viz
    ? {
        ...viz,
        nodes: visibleNodes,
        edges: (viz.edges || []).filter((e) => visibleNodeIds.has(e.from) && visibleNodeIds.has(e.to)),
      }
    : null;

  return (
    <div className="space-y-5">
      <StudioHero
        badge={defaultType === 'mind_map' ? 'Spatial Knowledge Topology' : 'Interactive Concept Models'}
        title={title}
        description="Validated structured diagrams, mind maps, and interactive 3D simulations with customizable visible node density."
        illustration={defaultType === 'mind_map' ? 'mindmap' : 'labs'}
        compact={Boolean(viz)}
      />

      <LiquidGlassSurface level={2} className="rounded-[26px] p-5">
        <div className="grid md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3">
            <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Visualization Type</label>
            <GlassSelect
              value={vizType}
              onChange={(e) => setVizType(e.target.value)}
              className="w-full"
            >
              {VIZ_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </GlassSelect>
          </div>
          <div className="md:col-span-4">
            <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Topic / Concept</label>
            <GlassInput
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter concept or algorithm..."
            />
          </div>
          <div className="md:col-span-3">
            <SpatialQuantityControl
              id="viz-node-limit"
              label="Visible Nodes"
              value={nodeLimit}
              onChange={setNodeLimit}
              min={3}
              max={15}
              presets={[5, 8, 12, 15]}
            />
          </div>
          <div className="md:col-span-2">
            <LiquidWaveButton
              type="button"
              disabled={loading}
              onClick={() => handleGenerate()}
              icon={FlaskConical}
              className="w-full"
            >
              {loading ? 'Building...' : defaultType === 'mind_map' ? 'Generate Mind Map' : 'Start Lesson'}
            </LiquidWaveButton>
          </div>
        </div>
      </LiquidGlassSurface>

      {displayedViz && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg text-[var(--ink)]">{displayedViz.title}</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[11px] font-medium text-[var(--ink)]">
                <Info className="w-3 h-3 text-[#D95732]" /> {displayedViz.accuracy_badge}
              </span>
            </div>

            {displayedViz.is_3d && graphicsQuality !== 'essential' ? (
              <Suspense fallback={<div className="h-[380px] rounded-2xl liquid-glass-recessed animate-pulse" />}>
                <VisualModel3D viz={displayedViz} highlightId={highlightId} onSelect={setSelectedNode} />
              </Suspense>
            ) : displayedViz.viz_type === 'comparison' && displayedViz.comparison_rows?.length ? (
              <DepthSurface level={2} className="p-5 overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-glass)] text-[var(--ink)]">
                      <th className="py-2 pr-4">Aspect</th>
                      <th className="py-2 pr-4">Concept A</th>
                      <th className="py-2">Concept B</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedViz.comparison_rows.map((r, idx) => (
                      <tr key={idx} className="border-b border-[var(--border-neutral)]">
                        <td className="py-2.5 pr-4 font-semibold text-[var(--ink)]">{r.aspect}</td>
                        <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">{r.item_a}</td>
                        <td className="py-2.5 text-[var(--ink-secondary)]">{r.item_b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DepthSurface>
            ) : (
              <StructuredDiagram2D viz={displayedViz} highlightId={highlightId} onSelect={setSelectedNode} />
            )}

            <p className="text-xs text-[var(--ink-secondary)]">{displayedViz.summary}</p>
          </div>

          <DepthSurface level={2} className="p-5 space-y-4">
            <h3 className="font-display font-semibold text-sm text-[var(--ink)] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#D95732]" /> Step-by-Step Walkthrough
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {(viz.steps || []).map((st, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setActiveStep(idx);
                    const target = viz.nodes?.find((n) => n.id === st.highlight_node);
                    if (target) setSelectedNode(target);
                  }}
                  className={`w-full text-left p-3 rounded-xl border text-xs transition-colors cursor-pointer ${
                    activeStep === idx
                      ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)]'
                      : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink)]'
                  }`}
                >
                  <div className="font-semibold flex items-center justify-between">
                    <span>
                      Step {st.step}: {st.title}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1">{st.detail}</p>
                </button>
              ))}
            </div>

            {selectedNode && (
              <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--periwinkle)] space-y-1 text-xs">
                <div className="font-semibold text-[var(--ink)]">Selected: {selectedNode.label}</div>
                <p className="text-[var(--ink-secondary)]">{selectedNode.detail}</p>
              </div>
            )}
          </DepthSurface>
        </div>
      )}

      <DeterministicConceptSimulator />
    </div>
  );
}
