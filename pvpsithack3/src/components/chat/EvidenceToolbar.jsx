import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, FileSearch, PanelRightClose, PanelRightOpen, Search, X } from 'lucide-react';

export function getCitationKey(cit, idx = 0) {
  return cit?.id || `${cit?.document_id || 'doc'}-${cit?.page_number || 0}-${idx}`;
}

/**
 * Integrated collapsible right-side Source Evidence optical-glass toolbar.
 * - Single source of truth via `open` & `onToggle(bool)`
 * - Collapsed: 52px vertical glass rail with Evidence icon and counter
 * - Expanded: 320px-360px single continuous glass surface with doc filter, passage search,
 *   page filter, hairline-separated continuous list, and auto-scroll orange highlight.
 */
export function EvidenceToolbar({
  open,
  onToggle,
  citations = [],
  selectedKey = null,
  onSelectKey,
  onInspectDocument,
}) {
  const [docFilter, setDocFilter] = useState('');
  const [pageFilter, setPageFilter] = useState('');
  const [passageQuery, setPassageQuery] = useState('');
  const [flashHighlight, setFlashHighlight] = useState(false);

  const itemRefs = useRef({});

  // Auto-scroll and trigger short orange highlight whenever a citation becomes selected while open
  useEffect(() => {
    if (!open || !selectedKey) return;
    const el = itemRefs.current[selectedKey];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    setFlashHighlight(true);
    const timer = setTimeout(() => setFlashHighlight(false), 1600);
    return () => clearTimeout(timer);
  }, [open, selectedKey]);

  const docOptions = useMemo(() => {
    const map = new Map();
    citations.forEach((c) => {
      if (c.document_id && !map.has(c.document_id)) {
        map.set(c.document_id, c.document_title || 'Document');
      }
    });
    return Array.from(map.entries());
  }, [citations]);

  const pageOptions = useMemo(() => {
    const pages = new Set(citations.map((c) => c.page_number).filter(Boolean));
    return Array.from(pages).sort((a, b) => a - b);
  }, [citations]);

  const filtered = useMemo(() => {
    return citations
      .map((cit, idx) => ({ cit, idx, key: getCitationKey(cit, idx) }))
      .filter(({ cit }) => {
        if (docFilter && cit.document_id !== docFilter) return false;
        if (pageFilter && String(cit.page_number) !== String(pageFilter)) return false;
        if (passageQuery.trim()) {
          const q = passageQuery.toLowerCase();
          const match =
            (cit.snippet || '').toLowerCase().includes(q) ||
            (cit.document_title || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      });
  }, [citations, docFilter, pageFilter, passageQuery]);

  const renderPanelContent = (isMobile = false) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Compact Single-Line Header */}
      <div className="px-3.5 py-3 border-b border-[var(--border-neutral)] bg-[#FAF5EF]/90 dark:bg-[#221F1B] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileSearch className="w-4 h-4 text-[#D95732] shrink-0" />
          <span className="font-display font-bold text-xs text-[var(--ink)] truncate">
            Source Evidence ({citations.length})
          </span>
        </div>
        <button
          type="button"
          onClick={() => onToggle(false)}
          aria-label="Collapse Evidence"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[#D95732] cursor-pointer shrink-0"
        >
          {isMobile ? <X className="w-3.5 h-3.5" /> : <PanelRightClose className="w-3.5 h-3.5" />}
          <span>Collapse</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="p-3 border-b border-[var(--border-neutral)] space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--ink-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={passageQuery}
            onChange={(e) => setPassageQuery(e.target.value)}
            placeholder="Filter passages..."
            aria-label="Filter evidence passages"
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:border-[#D95732]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={docFilter}
            onChange={(e) => setDocFilter(e.target.value)}
            aria-label="Filter evidence by document"
            className="px-2 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[11px] text-[var(--ink)] truncate focus:outline-none focus:border-[#D95732]"
          >
            <option value="">All Docs</option>
            {docOptions.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
          <select
            value={pageFilter}
            onChange={(e) => setPageFilter(e.target.value)}
            aria-label="Filter evidence by page"
            className="px-2 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[11px] text-[var(--ink)] focus:outline-none focus:border-[#D95732]"
          >
            <option value="">All Pages</option>
            {pageOptions.map((pg) => (
              <option key={pg} value={pg}>
                Page {pg}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Continuous Passage List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-neutral)] min-h-0">
        {filtered.length === 0 ? (
          <div className="p-5 text-xs text-[var(--ink-secondary)] text-center">
            {citations.length === 0
              ? 'Ask a grounded question to inspect cited workshop passages here.'
              : 'No evidence passages match your active filter.'}
          </div>
        ) : (
          filtered.map(({ cit, idx, key }) => {
            const isSelected = selectedKey === key;
            return (
              <div
                key={key}
                ref={(el) => {
                  if (el) itemRefs.current[key] = el;
                }}
                onClick={() => onSelectKey?.(key)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectKey?.(key);
                  }
                }}
                className={`p-3.5 transition-all cursor-pointer space-y-1.5 ${
                  isSelected
                    ? `bg-[#E8D8CA]/55 dark:bg-[#2D2923] border-l-3 border-l-[#D95732] ${
                        flashHighlight ? 'ring-1 ring-inset ring-[#D95732]/45' : ''
                      }`
                    : 'hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-[#D95732] truncate">
                    [Source {idx + 1}] {cit.document_title}
                  </span>
                  <span className="tabular-nums font-mono text-[var(--ink-secondary)] shrink-0">
                    p.{cit.page_number}
                  </span>
                </div>
                <p className="text-xs text-[var(--ink)] leading-relaxed whitespace-pre-line">
                  {cit.snippet}
                </p>
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectDocument?.(cit);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D95732] hover:underline cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> Open Page Viewer
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Integrated Rail / Expanded Toolbar */}
      <aside
        aria-label="Source Evidence Panel"
        className={`hidden lg:flex flex-col shrink-0 bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-2)] rounded-2xl overflow-hidden transition-[width] duration-250 ease-out ${
          open ? 'w-[328px] xl:w-[368px]' : 'w-[54px]'
        }`}
      >
        {!open ? (
          <button
            type="button"
            onClick={() => onToggle(true)}
            aria-label="Open Evidence"
            title="Expand Source Evidence"
            className="w-full h-full flex flex-col items-center justify-start pt-4 gap-3 text-[var(--ink)] hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620] transition-colors cursor-pointer"
          >
            <PanelRightOpen className="w-4 h-4 text-[#D95732]" />
            <span className="px-1.5 py-0.5 rounded-full bg-[#D95732]/15 text-[#D95732] text-[10px] font-bold tabular-nums font-mono">
              {citations.length}
            </span>
            <span
              className="text-[11px] font-semibold tracking-wide text-[var(--ink-secondary)]"
              style={{ writingMode: 'vertical-rl' }}
            >
              Evidence
            </span>
          </button>
        ) : (
          renderPanelContent(false)
        )}
      </aside>

      {/* Mobile & Tablet Overlay Sheet */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-[#171714]/55 backdrop-blur-xs"
            onClick={() => onToggle(false)}
          />
          <div className="relative w-full max-w-sm h-full bg-[var(--surface-card)] border-l border-[var(--border-neutral)] shadow-[var(--shadow-liquid-3)] z-10 rounded-l-2xl">
            {renderPanelContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
