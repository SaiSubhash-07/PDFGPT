import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Command,
  LogOut,
  Menu,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { apiRequest, createSequentialPoller } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { NAV_GROUPS } from './Sidebar';

export function TopNav({ onOpenMobileMenu, onOpenPalette, onQuickUpload }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, graphicsQuality, setGraphicsQuality } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const currentNavItem =
    NAV_GROUPS.flatMap((g) => g.items).find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) || { label: 'Workspace' };

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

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

  const handleGlobalSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const res = await apiRequest('/documents/search', {
        method: 'POST',
        body: JSON.stringify({ query: searchQuery.trim(), top_k: 5 }),
      });
      setSearchResults(res.results || []);
    } catch {
      setSearchResults([]);
    }
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    loadNotifications();
  };

  const cycleQuality = () => {
    const next =
      graphicsQuality === 'essential'
        ? 'balanced'
        : graphicsQuality === 'balanced'
        ? 'immersive'
        : 'essential';
    setGraphicsQuality(next);
  };

  return (
    <header className="h-16 px-4 lg:px-5 lg:mx-6 lg:mt-3 lg:rounded-[20px] spatial-glass border-b lg:border border-[var(--border-neutral)] shadow-[var(--shadow-elev-1)] flex items-center justify-between gap-3 sticky top-0 lg:top-3 z-20 shrink-0">
      {/* Left: Mobile Drawer Trigger + Current Page Pill + Non-overlapping Search */}
      <div className="flex items-center gap-2.5 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-xl border border-[var(--border-neutral)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--periwinkle)] shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Clear Active Page Identity Badge */}
        <div className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] shadow-[var(--shadow-elev-1)] shrink-0">
          <span className="w-2 h-2 rounded-full bg-[var(--electric-blue)]" aria-hidden="true" />
          <span className="text-xs font-display font-semibold text-[var(--ink)] whitespace-nowrap">
            {currentNavItem.label}
          </span>
        </div>

        {/* Compact Search trigger for tablet/mobile so bar never wraps or overlaps */}
        <button
          type="button"
          onClick={onOpenPalette}
          className="lg:hidden inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink)] min-w-0"
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Search & Jump</span>
        </button>

        {/* Full Search input strictly on >=1024px where width is guaranteed */}
        <form onSubmit={handleGlobalSearch} className="relative hidden lg:block w-full max-w-xs xl:max-w-md">
          <Search className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!e.target.value.trim()) setSearchResults(null);
            }}
            placeholder="Search notes, citations, topics..."
            aria-label="Global document search"
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:border-[var(--electric-blue)]"
          />

          {searchResults !== null && (
            <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[var(--surface)] border border-[var(--border-neutral)] shadow-[var(--shadow-elev-4)] p-2 z-40 max-h-80 overflow-y-auto">
              <div className="flex items-center justify-between px-2 py-1 text-xs text-[var(--ink-secondary)]">
                <span>Retrieved Passages ({searchResults.length})</span>
                <button
                  type="button"
                  onClick={() => setSearchResults(null)}
                  className="text-[var(--electric-blue)] font-medium hover:underline"
                >
                  Close
                </button>
              </div>
              {searchResults.length === 0 ? (
                <div className="p-3 text-xs text-[var(--ink-secondary)]">
                  No matching passages found in your uploaded documents.
                </div>
              ) : (
                searchResults.map((hit) => (
                  <button
                    key={hit.chunk_id}
                    type="button"
                    onClick={() => {
                      setSearchResults(null);
                      navigate(`/documents/${hit.document_id}?page=${hit.page_number}`);
                    }}
                    className="w-full text-left p-2.5 rounded-xl hover:bg-[var(--surface-muted)] transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--electric-blue)] truncate">{hit.document_title}</span>
                      <span className="text-[var(--ink-secondary)] tabular-nums shrink-0">p.{hit.page_number}</span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] line-clamp-2">{hit.snippet}</p>
                  </button>
                ))
              )}
            </div>
          )}
        </form>
      </div>

      {/* Right: Single-row Action Controls */}
      <div className="flex items-center gap-2 shrink-0 flex-nowrap">
        <button
          type="button"
          onClick={onOpenPalette}
          className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--periwinkle)] transition-colors cursor-pointer"
          title="Command Palette (Ctrl+K)"
        >
          <Command className="w-3.5 h-3.5" />
          <span>Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={onQuickUpload}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl spatial-primary-btn text-xs font-semibold cursor-pointer shrink-0"
        >
          <UploadCloud className="w-4 h-4" />
          <span className="hidden sm:inline">Upload</span>
        </button>

        <button
          type="button"
          onClick={cycleQuality}
          className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] text-xs font-medium text-[var(--ink)] hover:border-[var(--periwinkle)] transition-colors cursor-pointer capitalize"
          title={`Graphics quality: ${graphicsQuality}. Click to switch.`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--electric-blue)]" />
          <span>{graphicsQuality}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] text-[var(--ink)] hover:border-[var(--periwinkle)] transition-colors cursor-pointer"
          title="Toggle Light / Dark Theme"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--amber)]" /> : <Moon className="w-4 h-4 text-[var(--electric-blue)]" />}
        </button>

        {/* Notifications (real backend records only) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowNotifs((v) => !v);
              setShowProfile(false);
            }}
            className="p-2 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] text-[var(--ink)] hover:border-[var(--periwinkle)] relative cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--electric-blue)] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[var(--surface)] border border-[var(--border-neutral)] shadow-[var(--shadow-elev-4)] p-3 z-40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[var(--ink)]">Workspace Activity</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] text-[var(--electric-blue)] hover:underline"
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
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                        n.is_read
                          ? 'bg-[var(--surface-muted)] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
                          : 'bg-[var(--lavender-soft)] border-[var(--periwinkle)] text-[var(--ink)]'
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
            className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-neutral)] hover:border-[var(--periwinkle)] transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg bg-[var(--lavender-soft)] text-[var(--ink)] border border-[var(--periwinkle)] flex items-center justify-center text-xs font-bold">
              {user?.full_name?.[0]?.toUpperCase() || 'U'}
            </div>
            <span className="hidden md:inline text-xs font-semibold text-[var(--ink)] max-w-[110px] truncate">
              {user?.full_name || 'Learner'}
            </span>
          </button>

          {showProfile && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[var(--surface)] border border-[var(--border-neutral)] shadow-[var(--shadow-elev-4)] p-2 z-40">
              <div className="px-3 py-2 border-b border-[var(--border-neutral)]">
                <div className="text-xs font-semibold text-[var(--ink)] truncate">{user?.full_name}</div>
                <div className="text-[11px] text-[var(--ink-secondary)] truncate">{user?.email}</div>
                <div className="mt-1 inline-block text-[10px] px-2 py-0.5 rounded-full bg-[var(--lavender-soft)] text-[var(--ink)] font-medium capitalize">
                  {user?.knowledge_level} level
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowProfile(false);
                  navigate('/settings');
                }}
                className="w-full text-left px-3 py-2 text-xs text-[var(--ink)] hover:bg-[var(--surface-muted)] rounded-xl mt-1"
              >
                Account & Preferences
              </button>
              <button
                type="button"
                onClick={logout}
                className="w-full text-left px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-xl flex items-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
