import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { apiRequest } from '../../api/client';

/**
 * Recessed Optical-Glass Search Capsule with Liquid Orange Focus Glow & Floating Results.
 */
export function LiquidSearch({ onOpenPalette }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const searchAbortRef = useRef(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setResults(null);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      searchAbortRef.current?.abort();
    };
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    try {
      const res = await apiRequest('/documents/search', {
        method: 'POST',
        body: JSON.stringify({ query: query.trim(), top_k: 5 }),
        signal: controller.signal,
      });
      setResults(res.results || []);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setResults([]);
      }
    }
  };

  const handleClear = () => {
    searchAbortRef.current?.abort();
    setQuery('');
    setResults(null);
    inputRef.current?.focus();
  };

  return (
    <div className="flex items-center gap-2 flex-1 min-w-0">
      {/* Compact mobile/tablet search & palette trigger */}
      <button
        type="button"
        onClick={onOpenPalette}
        className="lg:hidden inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[#D95732] min-w-0 cursor-pointer"
        aria-label="Open Search and Jump palette"
      >
        <Search className="w-3.5 h-3.5 text-[#D95732] shrink-0" />
        <span className="truncate">Search & Jump</span>
      </button>

      {/* Desktop Warm Cream Search Capsule */}
      <form
        onSubmit={handleSearch}
        className={`relative hidden lg:flex items-center w-full transition-all duration-300 ${
          focused ? 'max-w-lg' : 'max-w-md'
        }`}
      >
        <div
          className={`relative w-full rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border flex items-center transition-all duration-200 ${
            focused
              ? 'border-[#D95732] ring-2 ring-[#D95732]/20'
              : 'border-[var(--border-neutral)]'
          }`}
        >
          <Search
            className={`w-4 h-4 ml-3.5 shrink-0 transition-colors ${
              focused ? 'text-[#D95732]' : 'text-[var(--ink-secondary)]'
            }`}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value.trim()) setResults(null);
            }}
            placeholder="Search notes, citations, topics..."
            aria-label="Global document search"
            className="w-full px-3 py-2 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="mr-2 p-1 rounded-full hover:bg-[#D95732]/12 text-[var(--ink-secondary)] hover:text-[#D95732] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Floating Editorial Search Results Surface */}
        {results !== null && (
          <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] p-2.5 z-50 max-h-80 overflow-y-auto animate-[popIn_160ms_ease-out]">
            <div className="flex items-center justify-between px-2 py-1 text-xs text-[var(--ink-secondary)] border-b border-[var(--border-neutral)] mb-1">
              <span className="font-semibold">Retrieved Passages ({results.length})</span>
              <button
                type="button"
                onClick={() => setResults(null)}
                className="text-[#D95732] font-semibold hover:underline cursor-pointer"
              >
                Close
              </button>
            </div>
            {results.length === 0 ? (
              <div className="p-3 text-xs text-[var(--ink-secondary)]">
                No matching passages found in your uploaded documents.
              </div>
            ) : (
              results.map((hit) => (
                <button
                  key={hit.chunk_id}
                  type="button"
                  onClick={() => {
                    setResults(null);
                    navigate(`/documents/${hit.document_id}?page=${hit.page_number}`);
                  }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-[#E8D8CA]/50 dark:hover:bg-[#2D2923] transition-colors space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#D95732] truncate">
                      {hit.document_title}
                    </span>
                    <span className="text-[var(--ink-secondary)] tabular-nums shrink-0 font-mono">
                      p.{hit.page_number}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] line-clamp-2">{hit.snippet}</p>
                </button>
              ))
            )}
          </div>
        )}
      </form>
    </div>
  );
}
