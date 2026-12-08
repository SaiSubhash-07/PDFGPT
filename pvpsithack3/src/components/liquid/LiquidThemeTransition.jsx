import React from 'react';

/**
 * Fallback non-blocking SVG wave sweep overlay when switching Light/Dark theme
 * without ViewTransition API support. Never blocks clicks or resets state.
 */
export function LiquidThemeTransition({ active, targetTheme }) {
  if (!active) return null;

  const isToDark = targetTheme === 'dark';
  return (
    <div
      className="fixed inset-0 z-[9999] pointer-events-none liquid-theme-sweep-overlay"
      aria-hidden="true"
    >
      <div
        className={`w-full h-full ${
          isToDark
            ? 'bg-gradient-to-tr from-[#171614] via-[#211F1B]/95 to-[#D95732]/30'
            : 'bg-gradient-to-tr from-[#F1E5DA] via-[#FAF5EF]/95 to-[#E8D8CA]/40'
        }`}
      />
    </div>
  );
}
