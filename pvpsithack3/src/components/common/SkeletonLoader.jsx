import React from 'react';

export function SkeletonCard({ lines = 3, className = '' }) {
  return (
    <div className={`bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-2)] rounded-[var(--radius-card)] p-5 animate-pulse space-y-3 ${className}`}>
      <div className="h-4 w-1/3 rounded bg-[#D95732]/18" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-3 rounded bg-[#E8D8CA]"
          style={{ width: `${Math.max(45, 95 - idx * 14)}%` }}
        />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="bg-[var(--surface-card)] border border-dashed border-[var(--border-neutral)] rounded-[var(--radius-card)] p-8 text-center flex flex-col items-center justify-center gap-3">
      {Icon && (
        <div className="w-11 h-11 rounded-full bg-[#E8D8CA]/70 dark:bg-[#2D2923] border border-[#D95732]/35 flex items-center justify-center text-[#D95732]">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-lg font-display font-bold text-[var(--ink)]">{title}</h3>
      <p className="text-sm text-[var(--ink-secondary)] max-w-md">{description}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
