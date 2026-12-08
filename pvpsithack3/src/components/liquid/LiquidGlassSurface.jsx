import React, { useRef, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';

const VARIANT_CLASSES = {
  clear: 'liquid-variant-clear',
  frosted: 'liquid-variant-frosted',
  amber: 'liquid-variant-amber',
  recessed: 'liquid-glass-recessed',
  floating: 'liquid-variant-floating',
  dark: 'liquid-glass-dark',
  featured: 'liquid-variant-featured',
};

/**
 * 5-Layer Optical LiquidGlassSurface Component:
 * Supports Clear, Frosted, Amber, Recessed, Floating, Dark, and Featured variants.
 * Pointer reflections and tilt run via requestAnimationFrame CSS custom properties with zero React rerenders.
 */
export function LiquidGlassSurface({
  level = 2,
  variant = null,
  tilt = false,
  refract = true,
  rippleOnClick = false,
  darkGlass = false,
  className = '',
  children,
  onClick,
  ...props
}) {
  const { graphicsQuality } = useTheme();
  const ref = useRef(null);
  const rafRef = useRef(null);
  const [ripples, setRipples] = useState([]);

  const interactiveMotion =
    graphicsQuality !== 'essential' &&
    typeof window !== 'undefined' &&
    window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

  const handlePointerMove = (e) => {
    if (!ref.current || !interactiveMotion) return;
    const el = ref.current;
    const rect = el.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const my = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    const px = mx / 100 - 0.5;
    const py = my / 100 - 0.5;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--glass-mx', `${mx.toFixed(1)}%`);
      el.style.setProperty('--glass-my', `${my.toFixed(1)}%`);
      if (tilt) {
        el.style.setProperty('--tilt-rx', `${(-py * 6).toFixed(2)}deg`);
        el.style.setProperty('--tilt-ry', `${(px * 6).toFixed(2)}deg`);
      }
    });
  };

  const handlePointerLeave = () => {
    if (!ref.current) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    ref.current.style.setProperty('--glass-mx', '22%');
    ref.current.style.setProperty('--glass-my', '15%');
    ref.current.style.setProperty('--tilt-rx', '0deg');
    ref.current.style.setProperty('--tilt-ry', '0deg');
  };

  const handleClick = (e) => {
    if (rippleOnClick && ref.current && graphicsQuality !== 'essential') {
      const rect = ref.current.getBoundingClientRect();
      const x = (e.clientX || rect.left + rect.width / 2) - rect.left;
      const y = (e.clientY || rect.top + rect.height / 2) - rect.top;
      const id = Date.now() + Math.random();
      setRipples((p) => [...p.slice(-2), { id, x, y }]);
      setTimeout(() => setRipples((p) => p.filter((r) => r.id !== id)), 520);
    }
    onClick?.(e);
  };

  const resolvedVariant = darkGlass ? 'dark' : variant || (level >= 3 ? 'frosted' : 'clear');
  const variantCls = VARIANT_CLASSES[resolvedVariant] || 'liquid-glass-surface';
  const depthCls =
    level === 1
      ? 'liquid-depth-1'
      : level === 3
      ? 'liquid-depth-3'
      : level === 4
      ? 'liquid-depth-4'
      : 'liquid-depth-2';

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      data-glass-variant={resolvedVariant}
      className={`relative overflow-hidden ${variantCls} ${depthCls} ${
        tilt && interactiveMotion ? 'liquid-tilt-card' : ''
      } ${refract && graphicsQuality !== 'essential' ? 'liquid-refract-edge' : ''} ${className}`}
      {...props}
    >
      {/* Layer D: Pointer-Tracked Internal Specular Reflection */}
      <span className="liquid-specular-sheen pointer-events-none" aria-hidden="true" />

      {/* Local Liquid Ripple Feedback */}
      {ripples.map((r) => (
        <span
          key={r.id}
          className="liquid-ripple-circle pointer-events-none"
          style={{ left: r.x, top: r.y }}
          aria-hidden="true"
        />
      ))}

      {/* Layer E: Sharp Distortion-Free Functional Content */}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/**
 * Recessed Optical Glass Input
 */
export function GlassInput({ className = '', icon: Icon = null, ...props }) {
  return (
    <div className="relative">
      {Icon && (
        <Icon className="w-4 h-4 text-[var(--taupe)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
      )}
      <input
        className={`w-full ${
          Icon ? 'pl-10' : 'pl-3.5'
        } pr-3.5 py-2.5 rounded-xl liquid-glass-recessed text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:border-[#D95732] focus:ring-2 focus:ring-[#D95732]/20 transition-all ${className}`}
        {...props}
      />
    </div>
  );
}

/**
 * Recessed Optical Glass Select
 */
export function GlassSelect({ className = '', children, ...props }) {
  return (
    <select
      className={`px-3.5 py-2.5 rounded-xl liquid-glass-recessed text-xs sm:text-sm font-medium text-[var(--ink)] focus:outline-none focus:border-[#D95732] focus:ring-2 focus:ring-[#D95732]/20 transition-all cursor-pointer ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

/**
 * Liquid Glass Quantity Stepper (preserves exact numeric inputs & backend limits)
 */
export function GlassNumberInput({
  id,
  label,
  value,
  onChange,
  min = 1,
  max = 25,
  step = 1,
  unit = '',
  presets = [],
}) {
  const numericVal = Math.max(min, Math.min(max, Number(value) || min));

  return (
    <div className="liquid-glass-recessed rounded-2xl p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-[var(--ink)]">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange(Math.max(min, numericVal - step))}
            disabled={numericVal <= min}
            aria-label={`Decrease ${label}`}
            className="w-7 h-7 rounded-lg bg-[var(--surface-card)] border border-[var(--border-neutral)] text-sm font-bold text-[var(--ink)] hover:border-[#D95732] active:translate-y-[1px] disabled:opacity-40 cursor-pointer flex items-center justify-center transition-all"
          >
            -
          </button>
          <input
            id={id}
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-14 text-center py-1 rounded-lg bg-[var(--surface-card)] border border-[var(--border-neutral)] text-sm font-semibold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[#D95732]"
          />
          <button
            type="button"
            onClick={() => onChange(Math.min(max, numericVal + step))}
            disabled={numericVal >= max}
            aria-label={`Increase ${label}`}
            className="w-7 h-7 rounded-lg bg-[var(--surface-card)] border border-[var(--border-neutral)] text-sm font-bold text-[var(--ink)] hover:border-[#D95732] active:translate-y-[1px] disabled:opacity-40 cursor-pointer flex items-center justify-center transition-all"
          >
            +
          </button>
        </div>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={numericVal}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label} slider`}
        className="w-full accent-[#D95732] h-1.5 cursor-pointer"
      />

      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => {
            const active = numericVal === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onChange(p)}
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold tabular-nums border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#D95732]/15 border-[#D95732] text-[#B84929] dark:text-[#F1E5DA] shadow-xs'
                    : 'bg-[var(--surface-card)] border-[var(--border-neutral)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {p}
                {unit}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Dimensional Optical Progress Bar
 */
export function LiquidProgressBar({ value = 0, label, stepText }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="space-y-1.5">
      {(label || stepText !== undefined) && (
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-medium text-[var(--ink-secondary)] truncate">{label}</span>
          <span className="font-semibold text-[var(--ink)] tabular-nums shrink-0">
            {stepText ?? `${Math.round(clamped)}%`}
          </span>
        </div>
      )}
      <div
        className="liquid-progress-groove"
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="liquid-progress-fill" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

/**
 * Liquid Glass Modal / Dialog Wrapper
 */
export function GlassDialog({ open, onClose, title, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171714]/55 backdrop-blur-xs animate-[popIn_180ms_cubic-bezier(0.22,1,0.36,1)]"
      onClick={() => onClose?.()}
    >
      <div
        className={`w-full ${maxWidth} bg-[var(--surface-card)] border border-[var(--border-neutral)] liquid-depth-4 rounded-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="px-6 py-4 bg-[#FAF5EF] dark:bg-[#2A2620] border-b border-[var(--border-neutral)] flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[var(--ink)]">{title}</h3>
            <button
              type="button"
              onClick={() => onClose?.()}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg liquid-glass-recessed text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              Close
            </button>
          </div>
        )}
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
