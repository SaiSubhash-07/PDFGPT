import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { ALL_NAV_ITEMS } from '../liquid/GlassNavigation';

export function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onClose((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        onClose(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = ALL_NAV_ITEMS.filter(
    (i) =>
      i.label.toLowerCase().includes(query.toLowerCase()) ||
      i.group.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-[#171714]/55 backdrop-blur-xs"
      onClick={() => onClose(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] overflow-hidden animate-[popIn_160ms_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 bg-[#FAF5EF] dark:bg-[#221F1B] border-b border-[var(--border-neutral)]">
          <Search className="w-4 h-4 text-[#D95732]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to studio, library, or page..."
            className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none"
          />
          <span className="text-[11px] font-mono text-[var(--ink-secondary)] px-2 py-0.5 rounded bg-[var(--surface-card)] border border-[var(--border-neutral)]">
            ESC
          </span>
        </div>
        <div className="max-h-80 overflow-y-auto p-2.5 space-y-1">
          {filtered.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => {
                  navigate(item.to);
                  onClose(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left hover:bg-[#E8D8CA]/50 dark:hover:bg-[#2D2923] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 text-[#D95732]" />
                  <span className="text-sm font-semibold text-[var(--ink)]">{item.label}</span>
                </div>
                <span className="text-[11px] text-[var(--ink-secondary)]">{item.group}</span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="p-6 text-center text-xs text-[var(--ink-secondary)]">
              No matching workspace destination.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
