import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrainCircuit, Eye, MessageSquare, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { EmptyState } from '../components/common/SkeletonLoader';
import { DocumentViewerModal } from '../components/viewer/DocumentViewerModal';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput, GlassSelect, LiquidGlassSurface } from '../components/liquid/LiquidGlassSurface';

const KnowledgeUniverse3D = lazy(() => import('../components/three/KnowledgeUniverse3D'));

export function KnowledgeUniversePage() {
  const { graphicsQuality } = useTheme();
  const navigate = useNavigate();

  const [graph, setGraph] = useState({ nodes: [], edges: [], subjects: [] });
  const [documents, setDocuments] = useState([]);
  const [docFilter, setDocFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [search, setSearch] = useState('');
  const [use3DExperimental, setUse3DExperimental] = useState(true);
  const [selectedNode, setSelectedNode] = useState(null);
  const [viewerDoc, setViewerDoc] = useState(null);

  const loadGraph = useCallback(async () => {
    const qs = new URLSearchParams();
    if (docFilter) qs.set('document_id', docFilter);
    if (subjectFilter) qs.set('subject', subjectFilter);
    const [gRes, dRes] = await Promise.all([
      apiRequest(`/knowledge-graph?${qs.toString()}`),
      apiRequest('/documents?status=ready'),
    ]);
    setGraph(gRes);
    setDocuments(dRes.items || []);
  }, [docFilter, subjectFilter]);

  useEffect(() => {
    loadGraph().catch(() => {});
  }, [loadGraph]);

  const filteredNodes = search.trim()
    ? graph.nodes.filter((n) => n.label.toLowerCase().includes(search.toLowerCase()))
    : graph.nodes;
  const visibleIds = new Set(filteredNodes.map((n) => n.id));
  const filteredEdges = graph.edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target));

  const relatedConcepts = selectedNode
    ? graph.edges
        .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
        .map((e) => {
          const otherId = e.source === selectedNode.id ? e.target : e.source;
          const other = graph.nodes.find((n) => n.id === otherId);
          return other ? { ...other, relationship: e.relationship } : null;
        })
        .filter(Boolean)
    : [];

  const force2D = !use3DExperimental || graphicsQuality === 'essential';

  return (
    <div className="space-y-4">
      <StudioHero
        badge="Concept Relationship Atlas"
        title="Spatial Knowledge Graph"
        description="Explore extracted workshop concepts and page-grounded source links across interactive 3D WebGL or 2D graph views."
        illustration="universe"
        compact={graph.nodes.length > 0}
        actions={
          <button
            type="button"
            onClick={() => setUse3DExperimental((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] cursor-pointer"
          >
            {force2D ? 'Open 3D Spatial View' : 'Use 2D Graph View'}
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[200px] max-w-xs">
          <GlassInput
            icon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search concept node..."
          />
        </div>
        <GlassSelect value={docFilter} onChange={(e) => setDocFilter(e.target.value)} className="text-xs">
          <option value="">All Documents</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </GlassSelect>
        <GlassSelect value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="text-xs">
          <option value="">All Subjects</option>
          {(graph.subjects || []).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </GlassSelect>
      </div>

      {graph.nodes.length === 0 ? (
        <EmptyState
          icon={BrainCircuit}
          title="Knowledge graph is empty"
          description="Upload and index workshop documents first — concepts and relationships are automatically extracted."
          action={
            <button type="button" onClick={() => navigate('/documents')} className="px-4 py-2 rounded-xl bg-[#D95732] hover:bg-[#B84929] text-white text-xs font-semibold cursor-pointer">
              Upload Documents
            </button>
          }
        />
      ) : (
        <div className="grid lg:grid-cols-4 gap-4">
          <LiquidGlassSurface level={2} className="lg:col-span-3 h-[540px] rounded-2xl p-2 relative">
            <Suspense fallback={<div className="w-full h-full rounded-xl bg-[var(--surface-muted)] animate-pulse" />}>
              <KnowledgeUniverse3D
                nodes={filteredNodes}
                edges={filteredEdges}
                selectedId={selectedNode?.id}
                onSelect={(node) => setSelectedNode(node)}
                force2D={force2D}
              />
            </Suspense>

            <div className="absolute bottom-4 left-4 flex flex-wrap gap-3 px-3 py-1.5 rounded-xl bg-[#171714]/90 border border-[#E8D8CA]/25 text-[11px] text-[#F1E5DA]">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#D95732]" /> Document</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#E8D8CA]" /> Concept</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> Weak Topic</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#3E7B5E]" /> Mastered</span>
            </div>
          </LiquidGlassSurface>

          <LiquidGlassSurface variant="frosted" className="rounded-[26px] p-5 flex flex-col justify-between gap-4">
            {!selectedNode ? (
              <div className="text-xs text-[var(--ink-secondary)] space-y-2 my-auto text-center">
                <BrainCircuit className="w-8 h-8 text-[#D95732] mx-auto" />
                <p>Select any node to inspect its source citation, mastery status, and related concepts.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-[#E8D8CA]/80 dark:bg-[#2D2923] text-[#D95732] font-semibold">
                    {selectedNode.node_type}
                  </span>
                  <h2 className="font-display font-bold text-lg text-[var(--ink)] mt-2">{selectedNode.label}</h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
                    {selectedNode.document_title} {selectedNode.source_page ? `• Page ${selectedNode.source_page}` : ''}
                  </p>
                </div>

                <p className="text-xs text-[var(--ink)] leading-relaxed">
                  {selectedNode.description || 'Extracted workshop concept.'}
                </p>

                <div className="p-3 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs flex justify-between">
                  <span className="text-[var(--ink-secondary)]">Mastery</span>
                  <span className="font-bold tabular-nums text-[var(--ink)]">
                    {selectedNode.learning_status?.attempts
                      ? `${selectedNode.learning_status.mastery_score}%`
                      : 'Not quizzed yet'}
                  </span>
                </div>

                {relatedConcepts.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">Connected Concepts</div>
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                      {relatedConcepts.map((rc) => (
                        <button
                          key={rc.id}
                          type="button"
                          onClick={() => setSelectedNode(rc)}
                          className="px-2 py-1 rounded-lg bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] hover:border-[#D95732] text-[11px] text-[var(--ink)] cursor-pointer"
                        >
                          {rc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/chat?ask=${encodeURIComponent(`Explain '${selectedNode.label}' from my notes in detail.`)}`)
                    }
                    className="w-full py-2 rounded-xl bg-[#D95732] hover:bg-[#B84929] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Ask AI About Concept
                  </button>
                  {selectedNode.document_id && (
                    <button
                      type="button"
                      onClick={() =>
                        setViewerDoc({
                          id: selectedNode.document_id,
                          page: selectedNode.source_page || 1,
                        })
                      }
                      className="w-full py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] inline-flex items-center justify-center gap-1.5 hover:border-[#D95732] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Open Source Page
                    </button>
                  )}
                </div>
              </div>
            )}
          </LiquidGlassSurface>
        </div>
      )}

      {viewerDoc && (
        <DocumentViewerModal
          documentId={viewerDoc.id}
          initialPage={viewerDoc.page}
          onClose={() => setViewerDoc(null)}
        />
      )}
    </div>
  );
}
