import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import {
  GlassNumberInput,
  LiquidGlassSurface,
  LiquidProgressBar,
} from '../liquid/LiquidGlassSurface';

export function DepthSurface({ level = 1, className = '', children, ...props }) {
  return (
    <LiquidGlassSurface level={level} className={`rounded-[var(--radius-card)] ${className}`} {...props}>
      {children}
    </LiquidGlassSurface>
  );
}

export function SpatialCard({ tilt = true, level = 2, className = '', children, onClick, ...props }) {
  return (
    <LiquidGlassSurface
      level={level}
      tilt={tilt}
      onClick={onClick}
      className={`rounded-[var(--radius-card)] ${className}`}
      {...props}
    >
      {children}
    </LiquidGlassSurface>
  );
}

export function SpatialButton({ variant = 'primary', className = '', children, ...props }) {
  const variantClass =
    variant === 'primary'
      ? 'bg-[#D95732] hover:bg-[#B84929] text-white shadow-[0_10px_24px_-6px_rgba(217,87,50,0.35)]'
      : variant === 'ink'
      ? 'bg-[#171714] dark:bg-[#F1E5DA] text-[#F1E5DA] dark:text-[#171714] hover:opacity-90'
      : 'bg-[var(--surface-card)] border border-[var(--border-neutral)] text-[var(--ink)] hover:border-[#D95732]';

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function LayeredPanel({ className = '', children }) {
  return (
    <LiquidGlassSurface level={2} className={`rounded-[var(--radius-panel)] p-5 sm:p-6 ${className}`}>
      {children}
    </LiquidGlassSurface>
  );
}

export function ProgressRing({ value = 0, size = 108, strokeWidth = 10, label = 'Mastery' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 drop-shadow-sm">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-neutral)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#D95732"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 450ms var(--ease-liquid)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display font-bold text-xl leading-none tabular-nums text-[var(--ink)]">
          {Math.round(clamped)}
          <span className="text-xs font-semibold text-[var(--ink-secondary)] ml-0.5">%</span>
        </span>
        {label && <span className="text-[11px] text-[var(--ink-secondary)] mt-1">{label}</span>}
      </div>
    </div>
  );
}

export function FloatingDocument({ label = 'PDF', accent = '#D95732', count = 0 }) {
  return (
    <div className="relative w-20 h-24 select-none shrink-0" aria-hidden="true">
      <div
        className="absolute inset-x-2 top-3 bottom-0 rounded-xl border border-[var(--border-neutral)] bg-[#FAF5EF] dark:bg-[#2A2620] opacity-85"
        style={{ transform: 'rotate(-6deg) translateX(-4px)' }}
      />
      <div
        className="absolute inset-x-1 top-1.5 bottom-0.5 rounded-xl border border-[#D95732]/35 bg-[#E8D8CA]/65 dark:bg-[#2D2923]"
        style={{ transform: 'rotate(4deg) translateX(3px)' }}
      />
      <div className="relative w-full h-full rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-sm p-2.5 flex flex-col justify-between">
        <span
          className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-bold text-white w-fit"
          style={{ backgroundColor: accent }}
        >
          {label}
        </span>
        <div className="space-y-1">
          <div className="h-1.5 rounded-full bg-[var(--ink)]/20 w-full" />
          <div className="h-1.5 rounded-full bg-[var(--ink)]/15 w-4/5" />
          <div className="h-1.5 rounded-full bg-[#D95732]/65 w-3/5" />
        </div>
        {count > 0 && (
          <div className="text-[10px] font-semibold tabular-nums text-[var(--ink-secondary)]">
            {count} files
          </div>
        )}
      </div>
    </div>
  );
}

export function LearningMilestone({ step, title, subtitle, status = 'upcoming', children }) {
  const badgeStyle =
    status === 'completed'
      ? 'bg-[#3E7B5E] text-white border-[#3E7B5E]'
      : status === 'current'
      ? 'bg-[#D95732] text-white border-[#D95732] shadow-sm'
      : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]';

  return (
    <LiquidGlassSurface
      level={status === 'current' ? 3 : 2}
      className={`rounded-[var(--radius-card)] p-4 sm:p-5 ${
        status === 'current' ? 'border-[#D95732]/50' : ''
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center font-display font-bold text-sm tabular-nums shrink-0 ${badgeStyle}`}>
          {step}
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <div className="font-display font-semibold text-base text-[var(--ink)]">{title}</div>
            {subtitle && <div className="text-xs text-[var(--ink-secondary)] mt-0.5">{subtitle}</div>}
          </div>
          {children}
        </div>
      </div>
    </LiquidGlassSurface>
  );
}

export function MotionPreferences() {
  const { graphicsQuality, setGraphicsQuality } = useTheme();
  const options = [
    { id: 'essential', label: 'Essential', desc: 'Calm paper clarity, zero motion effects' },
    { id: 'balanced', label: 'Balanced', desc: 'Smooth editorial transitions & CSS 3D cards' },
    { id: 'cinematic', label: 'Cinematic MAX', desc: 'Full WebGL terracotta 3D sculptures & effects' },
  ];

  return (
    <div className="grid sm:grid-cols-3 gap-2.5">
      {options.map((opt) => {
        const active = graphicsQuality === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setGraphicsQuality(opt.id)}
            className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
              active
                ? 'bg-[#E8D8CA]/75 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)] shadow-sm'
                : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <div className="text-xs font-bold">{opt.label}</div>
            <div className="text-[11px] opacity-85 mt-0.5">{opt.desc}</div>
          </button>
        );
      })}
    </div>
  );
}

export const SpatialProgressBar = LiquidProgressBar;
export const SpatialQuantityControl = GlassNumberInput;
