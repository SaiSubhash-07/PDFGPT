import React, { Suspense, lazy, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';

const GlassSculpture3D = lazy(() => import('../three/GlassSculpture3D'));

function LayeredCssGlassObject({ variant = 'notes', active = false }) {
  if (variant === 'flashcards') {
    return (
      <div className="relative w-32 h-24 perspective-1200 select-none" aria-hidden="true">
        <div
          className="absolute inset-0 rounded-2xl bg-[#E8D8CA] border border-[var(--border-neutral)] shadow-sm"
          style={{ transform: 'translate(-10px, 8px) rotate(-7deg)' }}
        />
        <div
          className="absolute inset-0 rounded-2xl bg-[#D95732]/25 border border-[#D95732]/35 shadow-sm"
          style={{ transform: 'translate(8px, 4px) rotate(4deg)' }}
        />
        <div className="relative w-full h-full rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-md p-3 flex flex-col justify-between">
          <div className="flex justify-between items-center text-[10px] font-bold text-[#D95732]">
            <span>DECK</span>
            <span>SM-2</span>
          </div>
          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-[var(--ink)]/25 w-4/5" />
            <div className="h-1.5 rounded-full bg-[#D95732]/75 w-3/5" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'mindmap' || variant === 'universe') {
    return (
      <div className="relative w-32 h-24 flex items-center justify-center select-none" aria-hidden="true">
        <span className="absolute inset-x-4 h-0.5 bg-[#D95732]/65" />
        <span className="absolute w-7 h-7 rounded-full bg-[#E8D8CA] border border-[#171714]/15 shadow-sm -translate-x-10 -translate-y-4" />
        <span className="relative z-10 w-11 h-11 rounded-full bg-[#D95732] border border-white/70 shadow-md flex items-center justify-center">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F1E5DA]" />
        </span>
        <span className="absolute w-8 h-8 rounded-full bg-[#FFFFFF] border border-[#171714]/15 shadow-sm translate-x-10 translate-y-4" />
      </div>
    );
  }

  if (variant === 'voice') {
    return (
      <div className="relative w-24 h-24 flex items-center justify-center select-none" aria-hidden="true">
        <span
          className={`absolute inset-0 rounded-full border-2 border-dashed border-[#D95732]/55 ${
            active ? 'orb-ring-spin' : ''
          }`}
        />
        <span
          className={`relative w-14 h-14 rounded-full bg-[#D95732] border border-[#F1E5DA]/75 shadow-lg ${
            active ? 'orb-core-active' : ''
          }`}
        />
      </div>
    );
  }

  if (variant === 'quiz') {
    return (
      <div className="relative w-28 h-24 select-none" aria-hidden="true">
        <div
          className="absolute inset-1 rounded-2xl bg-[#E8D8CA] border border-[var(--border-neutral)]"
          style={{ transform: 'rotate(-6deg)' }}
        />
        <div className="relative w-full h-full rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-md p-3 flex flex-col justify-between">
          <div className="flex items-center gap-1.5">
            <span className="w-5 h-5 rounded-lg bg-[#D95732] text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
              ✓
            </span>
            <span className="h-1.5 flex-1 rounded-full bg-[var(--ink)]/20" />
          </div>
          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-[var(--ink)]/25 w-full" />
            <div className="h-1.5 rounded-full bg-[#D95732]/75 w-2/3" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'recovery') {
    return (
      <div className="relative w-32 h-24 flex items-center justify-between px-2 select-none" aria-hidden="true">
        <div className="absolute left-5 right-5 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[#E8D8CA]" />
        {[1, 2, 3].map((step) => (
          <div
            key={step}
            className={`relative z-10 w-8 h-8 rounded-xl border border-[var(--border-neutral)] shadow-sm flex items-center justify-center font-display font-bold text-xs ${
              step === 1
                ? 'bg-[#D95732] text-white border-[#B84929]'
                : 'bg-[var(--surface-card)] text-[var(--ink)]'
            }`}
          >
            {step}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="relative w-28 h-24 select-none" aria-hidden="true">
      <div
        className="absolute inset-0 rounded-2xl bg-[#E8D8CA] border border-[var(--border-neutral)]"
        style={{ transform: 'rotate(-5deg) translate(-4px, 3px)' }}
      />
      <div
        className="absolute inset-0 rounded-2xl bg-[#D95732]/20 border border-[#D95732]/30"
        style={{ transform: 'rotate(4deg) translate(3px, 1px)' }}
      />
      <div className="relative w-full h-full rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-md p-3 flex flex-col justify-between">
        <span className="px-2 py-0.5 rounded-md bg-[#D95732] text-white text-[9px] font-bold w-fit">
          PDFGPT
        </span>
        <div className="space-y-1.5">
          <div className="h-1.5 rounded-full bg-[var(--ink)]/25 w-full" />
          <div className="h-1.5 rounded-full bg-[var(--ink)]/18 w-4/5" />
          <div className="h-1.5 rounded-full bg-[#D95732]/75 w-3/5" />
        </div>
      </div>
    </div>
  );
}

/**
 * Dimensional Module-Specific Hero Object:
 * Uses CSS preserve-3d pointer parallax in Essential/Balanced and mounts Three.js WebGL
 * MeshPhysicalMaterial sculptures cleanly in Balanced (featured) or Cinematic modes.
 */
export function StudioHeroIllustration({ variant = 'notes', active = false, forceCss = false }) {
  const { graphicsQuality } = useTheme();
  const boxRef = useRef(null);
  const useThree = !forceCss && graphicsQuality === 'cinematic';
  const fallback = <LayeredCssGlassObject variant={variant} active={active} />;

  const handleMove = (e) => {
    if (!boxRef.current || graphicsQuality === 'essential') return;
    const r = boxRef.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
    const py = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
    boxRef.current.style.transform = `perspective(600px) rotateX(${(-py * 12).toFixed(2)}deg) rotateY(${(px * 12).toFixed(2)}deg)`;
  };

  const handleLeave = () => {
    if (boxRef.current) boxRef.current.style.transform = 'perspective(600px) rotateX(0deg) rotateY(0deg)';
  };

  if (!useThree) {
    return (
      <div
        ref={boxRef}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        className="w-36 h-28 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out"
      >
        {fallback}
      </div>
    );
  }

  return (
    <div className="w-40 h-32 shrink-0">
      <Suspense fallback={<div className="w-full h-full flex items-center justify-center">{fallback}</div>}>
        <GlassSculpture3D variant={variant} active={active} height={128} fallback={fallback} />
      </Suspense>
    </div>
  );
}
