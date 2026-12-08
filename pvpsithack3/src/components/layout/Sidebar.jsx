import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Bookmark,
  BookOpen,
  Bot,
  BrainCircuit,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  History,
  Layers,
  MessageSquare,
  Network,
  Settings,
  X,
} from 'lucide-react';

export const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Overview', icon: Compass },
      { to: '/chat', label: 'AI Chat', icon: MessageSquare },
      { to: '/documents', label: 'Documents', icon: FileText },
      { to: '/notebooks', label: 'Study Notes', icon: BookOpen },
    ],
  },
  {
    label: 'Learning Tools',
    items: [
      { to: '/tutor', label: 'AI Tutor', icon: Bot },
      { to: '/quizzes', label: 'Quiz Lab', icon: HelpCircle },
      { to: '/flashcards', label: 'Flashcards', icon: Layers },
      { to: '/exam-prep', label: 'Exam Prep', icon: GraduationCap },
      { to: '/study-planner', label: 'Workshop Recovery', icon: CalendarClock },
    ],
  },
  {
    label: 'Spatial Labs',
    items: [
      { to: '/knowledge-universe', label: 'Knowledge Universe', icon: BrainCircuit },
      { to: '/visual-lab', label: '3D Concept Lab', icon: FlaskConical },
      { to: '/mind-maps', label: 'Mind Maps', icon: Network },
    ],
  },
  {
    label: 'Analytics & Account',
    items: [
      { to: '/analytics', label: 'Analytics & Eval', icon: BarChart3 },
      { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
      { to: '/history', label: 'History', icon: History },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

function BrandCubeMark() {
  return (
    <div
      className="w-9 h-9 rounded-xl bg-[var(--electric-blue)] text-white flex items-center justify-center shrink-0 shadow-sm font-display font-bold text-sm"
      aria-hidden="true"
    >
      W7
    </div>
  );
}

export function Sidebar({ collapsed, setCollapsed, mobileOpen, setMobileOpen }) {
  const widthClass = collapsed ? 'w-[74px]' : 'w-[256px]';

  const renderLinks = (isMobile = false) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="space-y-1">
          {(!collapsed || isMobile) && (
            <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
              {group.label}
            </div>
          )}
          <nav className="space-y-0.5" aria-label={group.label}>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => isMobile && setMobileOpen(false)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--electric-blue)] ${
                      isActive
                        ? 'bg-[var(--lavender-soft)] text-[var(--ink)] font-semibold border-l-[3px] border-[var(--electric-blue)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)]'
                    }`
                  }
                >
                  <Icon className="w-[17px] h-[17px] shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:flex flex-col shrink-0 ${widthClass} h-[calc(100vh-1.5rem)] sticky top-3 my-3 ml-3 rounded-[24px] depth-level-2 transition-all duration-200 z-30 overflow-hidden`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-neutral)] shrink-0">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <BrandCubeMark />
            {!collapsed && (
              <div className="truncate">
                <div className="font-display font-bold text-sm text-[var(--ink)] leading-tight">
                  PDFGPT
                </div>
                <div className="text-[11px] text-[var(--ink-secondary)]">
                  7.0 Spatial
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
        {renderLinks(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#161525]/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full bg-[var(--surface)] border-r border-[var(--border-neutral)] flex flex-col z-10 shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-neutral)]">
              <div className="flex items-center gap-2.5">
                <BrandCubeMark />
                <div>
                  <div className="font-display font-bold text-sm text-[var(--ink)]">PDFGPT</div>
                  <div className="text-[11px] text-[var(--ink-secondary)]">7.0 Spatial</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderLinks(true)}
          </aside>
        </div>
      )}
    </>
  );
}
