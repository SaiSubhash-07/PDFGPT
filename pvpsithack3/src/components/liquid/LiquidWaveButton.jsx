import React, { useId, useState } from 'react';

/*
 * From Uiverse.io by SmookyDev - https://uiverse.io/SmookyDev/sharp-stingray-58
 * MIT License, Copyright (c) SmookyDev (SMOOKY DEV)
 * Enhanced with Glassy Liquid rim highlight, physical press displacement wrapper,
 * localized ripple, and unique SVG gradient IDs.
 */
const WAVE_PATHS = [
  'M0,18 C45,4 90,32 135,18 C180,4 225,30 270,16 L270,56 L0,56 Z',
  'M0,22 C50,36 95,8 145,22 C195,36 235,10 270,22 L270,56 L0,56 Z',
  'M0,26 C40,10 85,38 135,24 C185,10 225,34 270,20 L270,56 L0,56 Z',
  'M0,30 C55,14 105,40 155,26 C205,12 240,36 270,26 L270,56 L0,56 Z',
  'M0,34 C48,44 96,16 144,30 C192,44 236,20 270,32 L270,56 L0,56 Z',
  'M0,38 C60,24 115,46 168,34 C215,24 246,42 270,34 L270,56 L0,56 Z',
  'M0,42 C52,32 108,50 162,38 C210,28 242,46 270,40 L270,56 L0,56 Z',
];

export function LiquidWaveButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
  icon: Icon = null,
  size = 'md',
  ...props
}) {
  const uid = useId().replace(/:/g, '');
  const [ripples, setRipples] = useState([]);

  const handleClick = (e) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const id = Date.now() + Math.random();
    setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 550);
    onClick?.(e);
  };

  const sizeCls =
    size === 'sm'
      ? 'px-3.5 py-2 text-xs'
      : size === 'lg'
      ? 'px-6 py-3.5 text-sm sm:text-base'
      : 'px-4.5 py-2.5 text-xs sm:text-sm';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={`uiverse-stingray-btn group relative overflow-hidden inline-flex items-center justify-center gap-2 font-semibold tracking-tight text-white rounded-xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeCls} ${className}`}
      {...props}
    >
      {/* 7 SVG Wave Layers in Warm Terracotta / Cream Editorial Palette */}
      <svg
        viewBox="0 0 270 56"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none uiverse-waves-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`stingray-red-orange-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#B84929" />
            <stop offset="55%" stopColor="#D95732" />
            <stop offset="100%" stopColor="#E46C45" />
          </linearGradient>
          <linearGradient id={`stingray-yellow-pink-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E8D8CA" />
            <stop offset="50%" stopColor="#D95732" />
            <stop offset="100%" stopColor="#B84929" />
          </linearGradient>
        </defs>
        <rect width="270" height="56" fill={`url(#stingray-red-orange-${uid})`} />
        {WAVE_PATHS.map((d, idx) => (
          <path
            key={idx}
            d={d}
            className={`uiverse-wave-layer uiverse-wave-${idx + 1}`}
            fill={idx % 2 === 0 ? `url(#stingray-yellow-pink-${uid})` : `url(#stingray-red-orange-${uid})`}
            fillOpacity={0.18 + idx * 0.08}
          />
        ))}
      </svg>

      {/* Crisp Editorial Rim & Directional Sheen */}
      <span
        className="absolute inset-0 rounded-xl border border-white/25 pointer-events-none"
        aria-hidden="true"
      />
      <span className="uiverse-btn-sheen pointer-events-none" aria-hidden="true" />

      {/* Pointer Ripples */}
      {ripples.map((r) => (
        <span
          key={r.id}
          className="liquid-ripple-circle pointer-events-none"
          style={{ left: r.x, top: r.y }}
          aria-hidden="true"
        />
      ))}

      {/* Sliding Readable Text Layer */}
      <span className="relative z-10 inline-flex items-center gap-2 uiverse-slide-label drop-shadow-[0_1px_2px_rgba(16,35,68,0.38)]">
        {Icon && <Icon className="w-4 h-4 shrink-0" />}
        <span>{children}</span>
      </span>
    </button>
  );
}
