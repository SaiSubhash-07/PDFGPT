import React, { Suspense, lazy } from 'react';
import { useTheme } from '../../context/ThemeContext';

const SpatialOrb3D = lazy(() => import('../three/SpatialOrb3D'));

const STATE_CONFIG = {
  idle: { label: 'Ready', ring: '#97A9FA', core: '#5478F4', active: false },
  listening: { label: 'Listening', ring: '#DA8EF2', core: '#5478F4', active: true },
  transcribing: { label: 'Transcribing', ring: '#F3C65D', core: '#5478F4', active: true },
  retrieving: { label: 'Retrieving Sources', ring: '#97A9FA', core: '#5478F4', active: true },
  generating: { label: 'Generating Answer', ring: '#5478F4', core: '#97A9FA', active: true },
  verifying: { label: 'Verifying Citations', ring: '#BCE5D7', core: '#10B981', active: true },
  speaking: { label: 'Speaking', ring: '#FFD2BA', core: '#5478F4', active: true },
  error: { label: 'Connection Issue', ring: '#EF4444', core: '#EF4444', active: false },
};

function CssOrbVisual({ cfg, size, animate }) {
  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`Intelligence Orb state: ${cfg.label}`}
    >
      {/* Outer Translucent Ring */}
      <div
        className={`absolute inset-0 rounded-full border-2 border-dashed ${animate ? 'orb-ring-spin' : ''}`}
        style={{ borderColor: `${cfg.ring}88` }}
      />

      {/* Tilted Orbital Ring */}
      <div
        className="absolute inset-2 rounded-full border"
        style={{
          borderColor: `${cfg.core}66`,
          transform: 'rotateX(62deg) rotateY(-18deg)',
        }}
      />

      {/* Glass Core Sphere */}
      <div
        className={`relative rounded-full shadow-lg flex items-center justify-center border border-white/60 ${
          animate ? 'orb-core-active' : ''
        }`}
        style={{
          width: size * 0.58,
          height: size * 0.58,
          background: `radial-gradient(circle at 32% 28%, #FFFFFF 0%, ${cfg.ring} 48%, ${cfg.core} 100%)`,
          boxShadow: `0 12px 26px -8px ${cfg.core}66, inset 0 2px 6px rgba(255,255,255,0.85)`,
        }}
      >
        <span className="w-2.5 h-2.5 rounded-full bg-white/85 blur-[0.5px] -translate-x-2 -translate-y-2" />
      </div>
    </div>
  );
}

/**
 * State-driven dimensional Intelligence Orb.
 * Uses zero-WebGL CSS 3D in Essential/Balanced modes and lazy-loads Three.js SpatialOrb3D in Immersive mode.
 */
export function IntelligenceOrb({ status = 'idle', size = 112, showStatusBadge = true }) {
  const { graphicsQuality } = useTheme();
  const cfg = STATE_CONFIG[status] || STATE_CONFIG.idle;
  const animate = cfg.active && graphicsQuality !== 'essential';
  const useWebGL = graphicsQuality === 'immersive';

  return (
    <div className="flex flex-col items-center justify-center gap-2 select-none">
      {useWebGL ? (
        <Suspense fallback={<CssOrbVisual cfg={cfg} size={size} animate={animate} />}>
          <SpatialOrb3D status={status} size={size} />
        </Suspense>
      ) : (
        <CssOrbVisual cfg={cfg} size={size} animate={animate} />
      )}

      {showStatusBadge && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--lavender-soft)] text-[var(--ink)] border border-[var(--border-neutral)]">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: cfg.core }}
          />
          {cfg.label}
        </span>
      )}
    </div>
  );
}
