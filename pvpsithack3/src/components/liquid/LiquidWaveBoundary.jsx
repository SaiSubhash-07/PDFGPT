import React, { useId } from 'react';

/**
 * Animated irregular flowing liquid SVG wave boundary inspired by CodeXr Glassy Liquid Footer.
 */
export function LiquidWaveBoundary({ className = '', flip = false, warmTint = false }) {
  const uid = useId().replace(/:/g, '');
  return (
    <div
      className={`pointer-events-none select-none overflow-hidden leading-none ${
        flip ? 'rotate-180' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="w-full h-14 sm:h-20 block"
      >
        <defs>
          <linearGradient id={`wave-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={warmTint ? 'rgba(255, 184, 107, 0.36)' : 'rgba(216, 195, 168, 0.42)'} />
            <stop offset="50%" stopColor="rgba(255, 121, 24, 0.24)" />
            <stop offset="100%" stopColor="rgba(255, 249, 239, 0.52)" />
          </linearGradient>
        </defs>
        <path
          className="liquid-wave-path-a"
          fill={`url(#wave-grad-${uid})`}
          d="M0,56 C180,104 340,12 560,54 C760,92 980,18 1200,56 C1320,76 1390,62 1440,48 L1440,120 L0,120 Z"
        />
        <path
          className="liquid-wave-path-b"
          fill="currentColor"
          d="M0,74 C240,22 440,108 720,66 C980,26 1180,98 1440,58 L1440,120 L0,120 Z"
        />
      </svg>
    </div>
  );
}
