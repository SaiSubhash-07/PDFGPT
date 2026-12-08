import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LiquidEnvironment } from './LiquidEnvironment';
import { GlassNavigation } from './GlassNavigation';
import { StudioToolbar } from './StudioToolbar';
import { CommandPalette } from '../layout/CommandPalette';
import { EditorialMonogramBadge } from '../editorial/EditorialMotifs';

const SIDEBAR_COLLAPSE_KEY = 'workshopai_sidebar_collapsed';

function readInitialCollapsed() {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    return window.innerWidth >= 1024 && window.innerWidth < 1180;
  } catch {
    return false;
  }
}

/**
 * Glassy Liquid MAX Presentation Shell wrapping all authenticated studio routes.
 * Mounts global SVG optical filters, warm environment, compact grouped accordion sidebar,
 * continuous studio toolbar, main canvas, and translucent liquid-glass footer.
 */
export function LiquidAppShell() {
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(collapsed));
    } catch {
      // ignore storage failure in restricted browsing
    }
  }, [collapsed]);

  const isChatCanvas = location.pathname === '/chat' || location.pathname === '/tutor';

  return (
    <div className="min-h-screen flex relative text-[var(--ink)]">
      <LiquidEnvironment />

      <GlassNavigation
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <StudioToolbar
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenPalette={() => setPaletteOpen(true)}
          onQuickUpload={() => navigate('/documents?upload=1')}
        />

        <main className="flex-1 px-4 pt-5 pb-6 sm:px-6 lg:px-7 max-w-[1560px] w-full mx-auto">
          <Outlet />
        </main>

        {!isChatCanvas && (
          <footer className="mt-auto px-4 sm:px-6 lg:px-7 pb-6 pt-2 max-w-[1560px] w-full mx-auto">
            <div className="border-t border-[var(--border-neutral)] pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[var(--ink-secondary)]">
              <div className="flex items-center gap-3">
                <EditorialMonogramBadge size="sm" label="P" />
                <div>
                  <span className="font-display font-bold text-[var(--ink)] text-sm">PDFGPT</span>
                  <span className="mx-2 opacity-40">•</span>
                  <span className="font-editorial italic text-base text-[#D95732] font-medium">
                    Beyond Pages. Beyond Possibilities.
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-[var(--surface-card)] border border-[var(--border-neutral)]">
                  Grounded Hybrid RAG
                </span>
                <Link to="/documents" className="hover:text-[#D95732] font-medium transition-colors">
                  Library
                </Link>
                <Link to="/analytics" className="hover:text-[#D95732] font-medium transition-colors">
                  Analytics
                </Link>
                <Link to="/settings" className="hover:text-[#D95732] font-medium transition-colors">
                  Settings
                </Link>
              </div>
            </div>
          </footer>
        )}
      </div>

      <CommandPalette open={paletteOpen} onClose={setPaletteOpen} />
    </div>
  );
}
