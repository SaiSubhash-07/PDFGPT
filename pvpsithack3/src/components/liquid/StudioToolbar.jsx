import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ClipboardPaste,
  Command,
  LogOut,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { apiRequest, createSequentialPoller } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { GlassDialog, GlassInput } from './LiquidGlassSurface';
import { LiquidSearch } from './LiquidSearch';
import { LiquidWaveButton } from './LiquidWaveButton';
import { ALL_NAV_ITEMS } from './GlassNavigation';

/**
 * Floating continuous optical-glass StudioToolbar.
 * Connects existing Search, Upload, Paste Notes (via /documents/upload),
 * Notifications, Graphics tier, Liquid Theme Sweep, and Profile menu.
 */
export function StudioToolbar({ onOpenMobileMenu, onOpenPalette, onQuickUpload }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, graphicsQuality, setGraphicsQuality } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const currentNavItem =
    ALL_NAV_ITEMS.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) || { label: 'Workspace' };

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  // Paste Notes Modal -> posts directly to existing POST /api/documents/upload
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('Workshop Study Note');
  const [pasteSubject, setPasteSubject] = useState('Workshop Notes');
  const [pasteBody, setPasteBody] = useState('');
  const [pasting, setPasting] = useState(false);
  const [pasteErr, setPasteErr] = useState('');

  const loadNotifications = async (signal) => {
    try {
      const data = await apiRequest('/notifications', { signal });
      setNotifications(data.items || []);
      setUnreadCount(data.unread_count || 0);
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    const poller = createSequentialPoller({
      task: (signal) => loadNotifications(signal),
      intervalMs: 30000,
      maxBackoffMs: 60000,
      runImmediately: true,
    });
    return () => poller.stop();
  }, []);

  const handleMarkAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    loadNotifications();
  };

  const cycleQuality = () => {
    const next =
      graphicsQuality === 'essential'
        ? 'balanced'
        : graphicsQuality === 'balanced'
        ? 'cinematic'
        : 'essential';
    setGraphicsQuality(next);
  };

  const handlePasteSubmit = async (e) => {
    e.preventDefault();
    if (!pasteBody.trim()) {
      setPasteErr('Paste or write your study note content first.');
      return;
    }
    setPasteErr('');
    setPasting(true);
    try {
      const safeName = `${pasteTitle.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'note'}.md`;
      const blob = new Blob([`# ${pasteTitle.trim()}\n\n${pasteBody.trim()}`], { type: 'text/markdown' });
      const file = new File([blob], safeName, { type: 'text/markdown' });
      const formData = new FormData();
      formData.append('files', file);
      formData.append('subject', pasteSubject.trim() || 'Workshop Notes');
      await apiRequest('/documents/upload', { method: 'POST', body: formData, timeoutMs: 120000 });
      setPasteBody('');
      setPasteOpen(false);
      navigate('/documents');
    } catch (err) {
      setPasteErr(err.message || 'Failed to upload pasted note');
    } finally {
      setPasting(false);
    }
  };

  return (
    <>
      <header className="h-15 px-4 lg:px-5 lg:mx-7 lg:mt-3 lg:rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-1)] flex items-center justify-between gap-2.5 sticky top-0 lg:top-3 z-30 shrink-0">
        {/* Left: Mobile Drawer Trigger + Active Route Pill + Search */}
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[var(--ink)] hover:border-[#D95732] shrink-0 cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E8D8CA]/55 dark:bg-[#2D2923] border border-[var(--border-neutral)] shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#D95732]" aria-hidden="true" />
            <span className="text-xs font-display font-bold text-[var(--ink)] whitespace-nowrap">
              {currentNavItem.label}
            </span>
          </div>

          <LiquidSearch onOpenPalette={onOpenPalette} />
        </div>

        {/* Right: Editorial Utility Controls + Primary Terracotta Upload CTA */}
        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={onOpenPalette}
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[#D95732] transition-colors cursor-pointer"
            title="Command Palette (Ctrl+K)"
          >
            <Command className="w-3.5 h-3.5 text-[#D95732]" />
            <span>Ctrl+K</span>
          </button>

          <button
            type="button"
            onClick={() => setPasteOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] transition-colors cursor-pointer shrink-0"
            title="Paste Notes directly into knowledge library"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-[#D95732]" />
            <span className="hidden md:inline">Paste Notes</span>
          </button>

          <LiquidWaveButton size="sm" icon={UploadCloud} onClick={onQuickUpload} aria-label="Upload">
            <span className="hidden sm:inline">Upload</span>
          </LiquidWaveButton>

          <button
            type="button"
            onClick={cycleQuality}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] transition-colors cursor-pointer capitalize"
            title={`Graphics quality: ${graphicsQuality}. Click to switch.`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#D95732]" />
            <span>{graphicsQuality}</span>
          </button>

          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            className="p-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[var(--ink)] hover:border-[#D95732] transition-colors cursor-pointer"
            title="Editorial Theme Switch"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#D95732]" />
            ) : (
              <Moon className="w-4 h-4 text-[#B84929]" />
            )}
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifs((v) => !v);
                setShowProfile(false);
              }}
              className="p-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[var(--ink)] hover:border-[#D95732] relative cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D95732] text-[10px] font-bold text-white flex items-center justify-center tabular-nums shadow-xs">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] p-3 z-50 animate-[popIn_160ms_ease-out]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[var(--ink)]">Workspace Activity</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] text-[#D95732] font-semibold hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[var(--ink-secondary)] py-4 text-center">No notifications yet.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setShowNotifs(false);
                          if (n.link) navigate(n.link);
                        }}
                        className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          n.is_read
                            ? 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
                            : 'bg-[#D95732]/10 border-[#D95732]/40 text-[var(--ink)]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{n.title}</div>
                        <div className="text-[11px] opacity-85 mt-0.5">{n.message}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowProfile((v) => !v);
                setShowNotifs(false);
              }}
              className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] hover:border-[#D95732] transition-colors cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-[#171714] dark:bg-[#D95732] text-[#F1E5DA] flex items-center justify-center text-xs font-bold">
                {user?.full_name?.[0]?.toUpperCase() || 'U'}
              </div>
              <span className="hidden md:inline text-xs font-semibold text-[var(--ink)] max-w-[110px] truncate">
                {user?.full_name || 'Learner'}
              </span>
            </button>

            {showProfile && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] p-2 z-50 animate-[popIn_160ms_ease-out]">
                <div className="px-3 py-2 border-b border-[var(--border-neutral)]">
                  <div className="text-xs font-bold text-[var(--ink)] truncate">{user?.full_name}</div>
                  <div className="text-[11px] text-[var(--ink-secondary)] truncate">{user?.email}</div>
                  <div className="mt-1 inline-block text-[10px] px-2 py-0.5 rounded-full bg-[#D95732]/12 text-[#D95732] font-semibold capitalize">
                    {user?.knowledge_level} level
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowProfile(false);
                    navigate('/settings');
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-[var(--ink)] hover:bg-[#E8D8CA]/50 dark:hover:bg-[#2D2923] rounded-xl mt-1 cursor-pointer"
                >
                  Account & Display Settings
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="w-full text-left px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-xl flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Paste Notes Glass Modal -> Indexed natively via POST /documents/upload */}
      <GlassDialog
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Paste Workshop Notes"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handlePasteSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Note Title</label>
              <GlassInput
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="Lecture 04 Notes"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Subject Tag</label>
              <GlassInput
                value={pasteSubject}
                onChange={(e) => setPasteSubject(e.target.value)}
                placeholder="AI Workshop"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Note Content (Markdown supported)</label>
            <textarea
              rows={7}
              value={pasteBody}
              onChange={(e) => setPasteBody(e.target.value)}
              placeholder="Paste lecture excerpts, formulas, code snippets, or workshop outlines..."
              className="w-full p-3.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:border-[#D95732]"
            />
          </div>
          {pasteErr && (
            <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-300 impact-shake">
              {pasteErr}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="px-4 py-2 rounded-xl liquid-glass-recessed text-xs font-semibold text-[var(--ink)] cursor-pointer"
            >
              Cancel
            </button>
            <LiquidWaveButton type="submit" size="sm" disabled={pasting} icon={UploadCloud}>
              {pasting ? 'Indexing Note...' : 'Index Pasted Note'}
            </LiquidWaveButton>
          </div>
        </form>
      </GlassDialog>
    </>
  );
}
