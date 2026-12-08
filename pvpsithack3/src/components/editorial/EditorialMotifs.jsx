import React from 'react';

/**
 * Hand-drawn editorial motifs inspired by Claude / creative-studio print layouts:
 * - Organic terracotta silhouette shape
 * - Hand-drawn inked loop arrow
 * - Terracotta brushstroke underline
 * - Anthropic-style sunburst & palette sketch glyphs
 * - Studio browser preview chrome frame
 */

export function OrganicTerracottaBlob({ className = '', variant = 'hero' }) {
  if (variant === 'corner') {
    return (
      <svg
        viewBox="0 0 600 520"
        fill="none"
        className={`absolute pointer-events-none select-none ${className}`}
        aria-hidden="true"
      >
        <path
          d="M170,40 C295,-18 465,12 548,125 C618,220 595,388 492,464 C378,548 188,512 96,412 C14,322 44,98 170,40 Z"
          fill="#D95732"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 640 540"
      fill="none"
      className={`absolute pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M362,24 C495,-4 606,76 628,198 C652,326 576,476 446,518 C312,562 128,514 58,392 C-8,278 44,126 168,66 C236,33 296,38 362,24 Z"
        fill="#D95732"
      />
    </svg>
  );
}

export function HandDrawnLoopArrow({ className = '' }) {
  return (
    <svg
      viewBox="0 0 110 64"
      fill="none"
      className={`absolute pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M98,46 C86,18 54,10 38,24 C26,35 37,50 47,42 C57,34 45,14 25,20 C16,23 11,29 7,36"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6,26 L6.5,37.5 L18,34"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TerracottaBrushUnderline({ className = '' }) {
  return (
    <svg
      viewBox="0 0 260 16"
      fill="none"
      preserveAspectRatio="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M3,11 C68,5 162,4 256,8"
        stroke="#D95732"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.82"
      />
    </svg>
  );
}

export function EditorialBurstMarks({ className = '' }) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      className={`absolute pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path d="M12,34 L18,16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M28,28 L42,10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M40,42 L58,34" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function StudioStarburstMark({ className = 'w-7 h-7' }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {Array.from({ length: 12 }).map((_, idx) => {
        const angle = idx * 30;
        return (
          <line
            key={angle}
            x1="20"
            y1="4"
            x2="20"
            y2="14"
            stroke="#D95732"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform={`rotate(${angle} 20 20)`}
          />
        );
      })}
    </svg>
  );
}

export function EditorialMonogramBadge({ size = 'md', label = 'P' }) {
  const dim = size === 'sm' ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm';
  return (
    <div
      className={`${dim} rounded-full bg-[#171714] dark:bg-[#F1E5DA] text-[#F1E5DA] dark:text-[#171714] flex items-center justify-center shrink-0 font-editorial italic font-bold shadow-sm border border-black/10`}
      aria-hidden="true"
    >
      {label}
    </div>
  );
}

export function EditorialPaletteMark({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M16 4C9.4 4 4 9.1 4 15.5C4 21.5 8.8 26 14.5 26C16.2 26 17.5 24.8 17.5 23.3C17.5 22.6 17.2 22 16.8 21.5C16.4 21 16.2 20.4 16.2 19.7C16.2 18.2 17.4 17 18.9 17H22.2C25.4 17 28 14.4 28 11.2C28 7.1 22.6 4 16 4Z"
        stroke="#D95732"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10.5" cy="12" r="1.4" fill="#D95732" />
      <circle cx="15.5" cy="9.8" r="1.4" fill="#D95732" />
      <circle cx="20.8" cy="11.5" r="1.4" fill="#D95732" />
      <circle cx="9.8" cy="17.2" r="1.4" fill="#D95732" />
    </svg>
  );
}

/**
 * Clean vector representation of the PDFGPT mascot emblem.
 */
export function PdfGptMascot({ className = 'w-12 h-12' }) {
  return (
    <svg viewBox="0 0 88 88" fill="none" className={className} aria-hidden="true">
      <circle cx="44" cy="11" r="4.5" fill="#D95732" stroke="#171714" strokeWidth="2.2" />
      <line x1="44" y1="15.5" x2="44" y2="23" stroke="#171714" strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M19 56 C10 64 26 76 52 70 C74 65 80 49 71 42"
        stroke="#D95732"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <rect x="13" y="33" width="7" height="16" rx="3.5" fill="#D95732" />
      <rect x="68" y="33" width="7" height="16" rx="3.5" fill="#D95732" />
      <rect x="20" y="23" width="48" height="36" rx="16" fill="#FFFFFF" stroke="#171714" strokeWidth="3.2" />
      <rect x="27" y="29" width="34" height="22" rx="10" fill="#171714" />
      <path d="M33 41 C34.5 36.5 39.5 36.5 41 41" stroke="#60B5E5" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M47 41 C48.5 36.5 53.5 36.5 55 41" stroke="#60B5E5" strokeWidth="2.8" strokeLinecap="round" />
      <rect x="30" y="54" width="28" height="16" rx="5" fill="#FFFFFF" stroke="#171714" strokeWidth="2.8" />
      <text x="44" y="65.5" textAnchor="middle" fill="#D95732" fontSize="10.5" fontWeight="800" fontFamily="DM Sans, sans-serif">
        PDF
      </text>
    </svg>
  );
}

/**
 * Clean floating studio browser window chrome (inspired by the Prague.html preview card).
 */
export function StudioWindowFrame({
  title = 'workspace.app',
  badge = 'Live RAG',
  toolbarRight = null,
  className = '',
  children,
}) {
  return (
    <div
      className={`rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-3)] overflow-hidden ${className}`}
    >
      <div className="h-10 px-4 bg-[#FAF5EF] dark:bg-[#2A2620] border-b border-[var(--border-neutral)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D95732]/75" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#E8D8CA] border border-[#171714]/15" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#817A72]/45" />
          </div>
          <span className="text-[11.5px] font-mono text-[var(--ink-secondary)] truncate">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="px-2.5 py-0.5 rounded-md bg-[#D95732] text-white text-[10.5px] font-semibold tracking-wide">
              {badge}
            </span>
          )}
          {toolbarRight}
        </div>
      </div>
      <div>{children}</div>
    </div>
  );
}
