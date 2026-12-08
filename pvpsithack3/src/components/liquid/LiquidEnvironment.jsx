import React from 'react';

/**
 * Warm Editorial Minimalism Background Canvas.
 * Keeps the Warm Ivory (#F1E5DA) / Obsidian Charcoal (#171614) studio paper clean
 * with subtle Cream & Terracotta organic atmospheric balance.
 */
export function LiquidEnvironment() {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none" aria-hidden="true">
      <div className="absolute inset-0 liquid-env-base" />

      <div className="hidden md:block absolute -top-40 -right-28 w-[520px] h-[520px] rounded-full blur-[110px] liquid-env-orb-b opacity-85" />
      <div className="hidden md:block absolute -bottom-44 -left-24 w-[480px] h-[480px] rounded-full blur-[115px] liquid-env-orb-a opacity-75" />

      <div
        className="hidden sm:block absolute top-24 right-[10%] w-60 h-60 rounded-full border border-[#D95732]/14 dark:border-[#D95732]/18"
        style={{ transform: 'rotate(-12deg)' }}
      />
      <div className="hidden sm:block absolute bottom-20 left-[14%] w-72 h-72 rounded-full border border-[#171714]/8 dark:border-[#F1E5DA]/10" />
    </div>
  );
}
