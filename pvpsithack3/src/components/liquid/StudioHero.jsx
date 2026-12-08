import React from 'react';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { StudioHeroIllustration } from './StudioHeroIllustration';
import {
  OrganicTerracottaBlob,
  StudioStarburstMark,
  TerracottaBrushUnderline,
} from '../editorial/EditorialMotifs';

/**
 * Asymmetric Warm Editorial Studio Hero:
 * Oversized Playfair Display typography, Cormorant Garamond editorial description,
 * terracotta organic background accent, starburst motif, and interactive studio preview.
 */
export function StudioHero({
  title,
  description,
  badge,
  illustration = 'notes',
  compact = false,
  actions = null,
  activeState = false,
}) {
  return (
    <LiquidGlassSurface
      variant="featured"
      level={2}
      refract={false}
      className={`rounded-2xl liquid-hero-reveal relative overflow-hidden ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      {/* Large organic terracotta accent behind the right studio preview */}
      <div className="hidden md:block absolute -right-24 -bottom-24 w-72 opacity-85 pointer-events-none">
        <OrganicTerracottaBlob variant="corner" />
      </div>

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2.5 min-w-0 flex-1">
          {badge && (
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D95732]">
              <StudioStarburstMark className="w-3.5 h-3.5" />
              {badge}
            </span>
          )}
          <h1
            className={`font-display font-bold leading-[1.08] text-[var(--ink)] kinetic-heading-enter ${
              compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-[42px]'
            }`}
          >
            {title}
            <TerracottaBrushUnderline className="w-36 h-2.5 mt-1.5 opacity-80" />
          </h1>
          {description && (
            <p className="font-editorial text-base sm:text-xl text-[var(--ink)]/85 max-w-2xl leading-snug kinetic-sub-enter">
              {description}
            </p>
          )}
          {actions && <div className="pt-2 flex flex-wrap gap-2.5">{actions}</div>}
        </div>

        {!compact && (
          <div className="hidden sm:flex items-center justify-center shrink-0">
            <StudioHeroIllustration variant={illustration} active={activeState} />
          </div>
        )}
      </div>
    </LiquidGlassSurface>
  );
}
