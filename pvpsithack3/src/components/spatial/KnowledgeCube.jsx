import React, { useEffect, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';

const FACES = [
  { label: 'PDF', bg: '#F3C65D', text: '#161525', transform: 'rotateY(0deg) translateZ(72px)' },
  { label: 'AI', bg: '#97A9FA', text: '#161525', transform: 'rotateY(90deg) translateZ(72px)' },
  { label: 'Q&A', bg: '#FFFFFF', text: '#161525', transform: 'rotateY(180deg) translateZ(72px)' },
  { label: 'Learn', bg: '#DA8EF2', text: '#161525', transform: 'rotateY(-90deg) translateZ(72px)' },
  { label: 'Notes', bg: '#FFD2BA', text: '#161525', transform: 'rotateX(90deg) translateZ(72px)' },
  { label: 'Review', bg: '#BCE5D7', text: '#161525', transform: 'rotateX(-90deg) translateZ(72px)' },
];

/**
 * Pure CSS 3D Rotating Knowledge Cube with refined Clay/Glass materials and contact shadow.
 * Pauses automatically when tab is hidden or graphicsQuality === 'essential'.
 */
export function KnowledgeCube({ size = 144, compact = false }) {
  const { graphicsQuality } = useTheme();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const half = size / 2;
  const paused = hidden || graphicsQuality === 'essential';

  return (
    <div className="relative flex flex-col items-center justify-center select-none" aria-hidden="true">
      <div
        className="relative"
        style={{
          width: size,
          height: size,
          perspective: compact ? '650px' : '900px',
        }}
      >
        <div
          className={`w-full h-full relative knowledge-cube-spin ${paused ? 'paused-motion' : ''}`}
          style={{
            transformStyle: 'preserve-3d',
            ...(paused ? { transform: 'rotateX(-22deg) rotateY(28deg)' } : {}),
          }}
        >
          {FACES.map((face) => {
            const tx = face.transform.replace('72px', `${half}px`);
            return (
              <div
                key={face.label}
                className="absolute inset-0 rounded-[22px] border border-[#161525]/12 flex flex-col items-center justify-center shadow-[inset_0_2px_6px_rgba(255,255,255,0.65)]"
                style={{
                  backgroundColor: face.bg,
                  color: face.text,
                  transform: tx,
                  backfaceVisibility: 'visible',
                }}
              >
                <span className={`font-display font-bold ${compact ? 'text-base' : 'text-xl'} tracking-tight`}>
                  {face.label}
                </span>
                <span className="w-6 h-1 rounded-full bg-[#161525]/15 mt-1.5" />
              </div>
            );
          })}
        </div>
      </div>

      {/* Contact Shadow */}
      <div
        className="mt-7 rounded-full blur-md bg-[#161525]/18 dark:bg-black/45"
        style={{ width: size * 0.85, height: compact ? 12 : 16 }}
      />
    </div>
  );
}
