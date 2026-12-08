import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bookmark,
  BookOpen,
  Bot,
  BrainCircuit,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  HelpCircle,
  History,
  Layers,
  LogOut,
  MessageSquare,
  Network,
  Settings,
  Sparkles,
  UserCog,
  X,
} from 'lucide-react';
import { useOptionalAuth } from '../../context/AuthContext';

const EXPANDED_GROUP_KEY = 'workshopai_nav_expanded_group';

export const OVERVIEW_NAV_ITEM = {
  to: '/',
  label: 'Overview',
  icon: Compass,
  group: 'Overview',
};

export const NAV_GROUPS = [
  {
    id: 'workspace',
    label: 'Workspace',
    icon: FolderKanban,
    items: [
      { to: '/chat', label: 'AI Chat', icon: MessageSquare },
      { to: '/documents', label: 'Documents', icon: FileText },
      { to: '/notebooks', label: 'Study Notes', icon: BookOpen },
    ],
  },
  {
    id: 'learning',
    label: 'Learning Tools',
    icon: Sparkles,
    items: [
      { to: '/tutor', label: 'AI Tutor', icon: Bot },
      { to: '/quizzes', label: 'Quiz Lab', icon: HelpCircle },
      { to: '/flashcards', label: 'Flashcards', icon: Layers },
      { to: '/exam-prep', label: 'Exam Prep', icon: GraduationCap },
      { to: '/study-planner', label: 'Workshop Recovery', icon: CalendarClock },
    ],
  },
  {
    id: 'visual',
    label: 'Visual Labs',
    icon: FlaskConical,
    items: [
      { to: '/knowledge-universe', label: 'Knowledge Universe', icon: BrainCircuit },
      { to: '/visual-lab', label: '3D Concept Lab', icon: FlaskConical },
      { to: '/mind-maps', label: 'Mind Maps', icon: Network },
    ],
  },
  {
    id: 'insights',
    label: 'Insights & System',
    icon: BarChart3,
    items: [
      { to: '/analytics', label: 'Analytics & Eval', icon: BarChart3 },
      { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
      { to: '/history', label: 'History', icon: History },
    ],
  },
  {
    id: 'account',
    label: 'Account & Settings',
    icon: UserCog,
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
  },
];

export const ALL_NAV_ITEMS = [
  OVERVIEW_NAV_ITEM,
  ...NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))),
];

function isPathActive(pathname, to) {
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
}

function findGroupIdForPath(pathname) {
  const match = NAV_GROUPS.find((g) => g.items.some((item) => isPathActive(pathname, item.to)));
  return match?.id || null;
}

function readStoredGroup() {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(EXPANDED_GROUP_KEY);
    if (!val || val === 'none') return null;
    return NAV_GROUPS.some((g) => g.id === val) ? val : null;
  } catch {
    return null;
  }
}

function BrandGlassMark({ compact = false }) {
  return (
    <div
      className={`${
        compact ? 'w-8 h-8 text-sm' : 'w-9 h-9 text-base'
      } rounded-full bg-[#171714] dark:bg-[#F1E5DA] text-[#F1E5DA] dark:text-[#171714] font-editorial italic font-bold flex items-center justify-center shadow-sm shrink-0 border border-black/10`}
      aria-hidden="true"
    >
      P
    </div>
  );
}

/**
 * Compact Grouped Accordion Liquid Glass Navigation System.
 * Preserves all 16 routes, Liquid Glass materials, orange active styling,
 * single-open accordion expansion with localStorage memory, and icon-only popover menus.
 */
export function GlassNavigation({ collapsed, setCollapsed, mobileOpen, setMobileOpen }) {
  const location = useLocation();
  const auth = useOptionalAuth();
  const activeRouteGroupId = findGroupIdForPath(location.pathname);

  const [expandedGroup, setExpandedGroup] = useState(
    () => findGroupIdForPath(location.pathname) || readStoredGroup()
  );
  const [popover, setPopover] = useState(null);
  const popoverRef = useRef(null);
  const triggerRefs = useRef({});

  // Auto-expand the group containing the active route whenever route changes
  useEffect(() => {
    const matchedGroup = findGroupIdForPath(location.pathname);
    if (matchedGroup) {
      setExpandedGroup(matchedGroup);
      try {
        window.localStorage.setItem(EXPANDED_GROUP_KEY, matchedGroup);
      } catch {
        // ignore storage errors
      }
    }
    setPopover(null);
  }, [location.pathname]);

  // Close collapsed popover cleanly when expanding sidebar or pressing Escape / outside click
  useEffect(() => {
    if (!collapsed) setPopover(null);
  }, [collapsed]);

  useEffect(() => {
    if (!popover) return undefined;
    const onPointerDown = (e) => {
      const triggerEl = triggerRefs.current[popover.groupId];
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        (!triggerEl || !triggerEl.contains(e.target))
      ) {
        setPopover(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        const gid = popover.groupId;
        setPopover(null);
        triggerRefs.current[gid]?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [popover]);

  const handleToggleGroup = (groupId, e) => {
    if (collapsed && e?.currentTarget) {
      if (popover?.groupId === groupId) {
        setPopover(null);
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const maxTop = typeof window !== 'undefined' ? Math.max(16, window.innerHeight - 250) : rect.top;
      setPopover({
        groupId,
        top: Math.min(rect.top, maxTop),
        left: rect.right + 10,
      });
      return;
    }

    setExpandedGroup((prev) => {
      const next = prev === groupId ? null : groupId;
      try {
        window.localStorage.setItem(EXPANDED_GROUP_KEY, next || 'none');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleSignOut = () => {
    setPopover(null);
    setMobileOpen(false);
    auth?.logout?.();
  };

  const widthClass = collapsed ? 'w-[70px]' : 'w-[214px] xl:w-[224px]';
  const overviewActive = isPathActive(location.pathname, OVERVIEW_NAV_ITEM.to);
  const OverviewIcon = OVERVIEW_NAV_ITEM.icon;
  const activePopoverGroup = popover ? NAV_GROUPS.find((g) => g.id === popover.groupId) : null;

  const renderChildLinks = (group, isMobile, onItemClick) => (
    <nav className="space-y-0.5" aria-label={group.label}>
      {group.items.map((item) => {
        const Icon = item.icon;
        const active = isPathActive(location.pathname, item.to);
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => {
              if (isMobile) setMobileOpen(false);
              onItemClick?.();
            }}
            className={`relative group flex items-center gap-2.5 min-h-[34px] px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#D95732] ${
              active
                ? 'bg-[#E8D8CA]/65 dark:bg-[#2D2923] text-[var(--ink)] font-semibold'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620]'
            }`}
          >
            {active && (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#D95732]"
                aria-hidden="true"
              />
            )}
            <Icon
              className={`w-[15px] h-[15px] shrink-0 transition-colors ${
                active ? 'text-[#D95732]' : 'group-hover:text-[#D95732]'
              }`}
            />
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}

      {group.id === 'account' && auth?.user && (
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full relative group flex items-center gap-2.5 min-h-[34px] px-2.5 py-1.5 rounded-xl text-[12.5px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D95732]"
        >
          <LogOut className="w-[15px] h-[15px] shrink-0" />
          <span className="truncate">Sign Out</span>
        </button>
      )}
    </nav>
  );

  const renderSidebarBody = (isMobile = false) => {
    const isIconOnly = collapsed && !isMobile;

    return (
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 space-y-1.5">
      {/* Standalone Overview Item (Always Visible) */}
        <div className="relative group/tip pb-1.5 border-b border-[var(--border-neutral)]">
          <NavLink
            to={OVERVIEW_NAV_ITEM.to}
            end
            onClick={() => {
              setPopover(null);
              if (isMobile) setMobileOpen(false);
            }}
            title={isIconOnly ? OVERVIEW_NAV_ITEM.label : undefined}
            aria-label={OVERVIEW_NAV_ITEM.label}
            className={`relative group flex items-center ${
              isIconOnly ? 'justify-center px-0' : 'gap-2.5 px-3'
            } min-h-[38px] py-2 rounded-lg text-[13px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-[#D95732] ${
              overviewActive
                ? 'bg-[#E8D8CA]/70 dark:bg-[#2D2923] text-[var(--ink)]'
                : 'text-[var(--ink)] hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620]'
            }`}
          >
            {overviewActive && (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#D95732]"
                aria-hidden="true"
              />
            )}
            <OverviewIcon
              className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                overviewActive ? 'text-[#D95732]' : 'group-hover:text-[#D95732]'
              }`}
            />
            {!isIconOnly && <span className="truncate">{OVERVIEW_NAV_ITEM.label}</span>}
          </NavLink>

          {isIconOnly && (
            <span
              role="tooltip"
              className="pointer-events-none fixed z-50 ml-3 hidden lg:inline-flex items-center px-2.5 py-1 rounded-md bg-[#171714] text-[#F1E5DA] text-[11px] font-medium shadow-md opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity -mt-8 left-[74px]"
            >
              Overview
            </span>
          )}
        </div>

        {/* Collapsible Grouped Accordion Sections */}
        {NAV_GROUPS.map((group) => {
          const GroupIcon = group.icon;
          const hasActiveRoute = activeRouteGroupId === group.id;
          const isOpen = !isIconOnly && expandedGroup === group.id;
          const isPopoverOpen = isIconOnly && popover?.groupId === group.id;
          const panelId = `nav-group-${isMobile ? 'm-' : ''}${group.id}`;

          return (
            <div key={group.id} className="relative group/tip">
              <button
                ref={(el) => {
                  if (!isMobile) triggerRefs.current[group.id] = el;
                }}
                type="button"
                aria-expanded={isIconOnly ? isPopoverOpen : isOpen}
                aria-controls={panelId}
                aria-label={group.label}
                title={isIconOnly ? group.label : undefined}
                onClick={(e) => handleToggleGroup(group.id, isMobile ? null : e)}
                className={`relative w-full group flex items-center ${
                  isIconOnly ? 'justify-center px-0' : 'justify-between px-3'
                } min-h-[38px] py-2 rounded-lg text-[13px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D95732] ${
                  hasActiveRoute || isOpen || isPopoverOpen
                    ? 'bg-[#FAF5EF] dark:bg-[#2A2620] text-[var(--ink)] font-semibold border border-[var(--border-neutral)]'
                    : 'text-[var(--ink-secondary)] font-medium hover:text-[var(--ink)] hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620]'
                }`}
              >
                {hasActiveRoute && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#D95732]"
                    aria-hidden="true"
                  />
                )}
                <span className="flex items-center gap-2.5 min-w-0">
                  <GroupIcon
                    className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                      hasActiveRoute || isOpen || isPopoverOpen
                        ? 'text-[#D95732]'
                        : 'group-hover:text-[#D95732]'
                    }`}
                  />
                  {!isIconOnly && <span className="truncate">{group.label}</span>}
                </span>

                {!isIconOnly && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 sidebar-chevron ${
                      isOpen ? 'rotate-180 text-[#D95732]' : 'text-[var(--ink-secondary)]'
                    }`}
                  />
                )}
              </button>

              {isIconOnly && !isPopoverOpen && (
                <span
                  role="tooltip"
                  className="pointer-events-none fixed z-50 ml-3 hidden lg:inline-flex items-center px-2.5 py-1 rounded-md bg-[#171714] text-[#F1E5DA] text-[11px] font-medium shadow-md opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity -mt-8 left-[74px]"
                >
                  {group.label}
                </span>
              )}

              {!isIconOnly && (
                <div
                  id={panelId}
                  data-open={isOpen ? 'true' : 'false'}
                  aria-hidden={!isOpen}
                  className="sidebar-accordion-panel"
                >
                  <div className="sidebar-accordion-inner">
                    <div className="ml-4 pl-2.5 pt-1 pb-0.5 border-l border-[var(--border-neutral)]">
                      {renderChildLinks(group, isMobile)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <aside
        aria-label="Primary Sidebar"
        className={`hidden lg:flex flex-col shrink-0 ${widthClass} h-[calc(100vh-1.5rem)] sticky top-3 my-3 ml-3 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-2)] transition-[width] duration-200 z-30 overflow-hidden`}
      >
        <div
          className={`h-15 ${
            collapsed ? 'px-2 justify-between gap-1' : 'px-3.5 justify-between'
          } flex items-center bg-[#FAF5EF] dark:bg-[#221F1B] border-b border-[var(--border-neutral)] shrink-0`}
        >
          <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
            <BrandGlassMark compact={collapsed} />
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-display font-bold text-[15px] text-[var(--ink)] leading-tight truncate">
                  PDFGPT
                </div>
                <div className="font-editorial italic text-[10.5px] font-semibold text-[#D95732] leading-[1.15]">
                  Beyond Pages. Beyond Possibilities.
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[#D95732] hover:bg-[#E8D8CA]/50 dark:hover:bg-[#2D2923] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#D95732]"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {renderSidebarBody(false)}
      </aside>

      {/* Icon-Only Collapsed Mode Floating Popover Submenu */}
      {collapsed && activePopoverGroup && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={`${activePopoverGroup.label} menu`}
          style={{ top: `${popover.top}px`, left: `${popover.left}px` }}
          className="hidden lg:block fixed z-50 w-56 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] p-2.5 animate-[popIn_150ms_ease-out]"
        >
          <div className="px-2 pb-1.5 mb-1.5 border-b border-[var(--border-neutral)] flex items-center justify-between">
            <span className="text-xs font-display font-bold text-[var(--ink)]">
              {activePopoverGroup.label}
            </span>
            <span className="text-[10px] font-mono font-semibold text-[#D95732]">
              {activePopoverGroup.items.length}
            </span>
          </div>
          {renderChildLinks(activePopoverGroup, false, () => setPopover(null))}
        </div>
      )}

      {/* Tablet / Mobile Responsive Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#171714]/55 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full bg-[var(--surface-card)] border-r border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] flex flex-col z-10 rounded-r-2xl">
            <div className="h-14 px-3.5 flex items-center justify-between bg-[#FAF5EF] dark:bg-[#221F1B] border-b border-[var(--border-neutral)] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <BrandGlassMark />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[var(--ink)] leading-tight truncate">PDFGPT</div>
                  <div className="font-editorial italic text-[10.5px] font-semibold text-[#D95732] leading-tight truncate">
                    Beyond Pages. Beyond Possibilities.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
