import React, { createContext, useContext, useEffect, useState } from 'react';
import { LiquidThemeTransition } from '../components/liquid/LiquidThemeTransition';

const ThemeContext = createContext(null);

export const GRAPHICS_MODES = ['essential', 'balanced', 'cinematic'];

function normalizeQuality(raw) {
  if (raw === 'immersive') return 'cinematic';
  if (GRAPHICS_MODES.includes(raw)) return raw;
  return 'balanced';
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('wn_theme') || 'light');
  const [sweepState, setSweepState] = useState({ active: false, targetTheme: 'dark' });

  const [graphicsQuality, setGraphicsQualityRaw] = useState(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return 'essential';
    const saved = localStorage.getItem('wn_graphics_quality');
    if (saved) return normalizeQuality(saved);
    if (localStorage.getItem('wn_perf_mode') === 'true') return 'essential';
    return 'balanced';
  });

  const setGraphicsQuality = (mode) => setGraphicsQualityRaw(normalizeQuality(mode));

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.remove('light');
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    localStorage.setItem('wn_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-quality', graphicsQuality);
    localStorage.setItem('wn_graphics_quality', graphicsQuality);
    localStorage.setItem('wn_perf_mode', String(graphicsQuality === 'essential'));
  }, [graphicsQuality]);

  /**
   * Warm Editorial dark/light sweep originating near toggle coordinates.
   * Uses a non-blocking GPU radial sweep overlay so compositing and pointer events never lock.
   */
  const toggleTheme = (originEvent) => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    const x = originEvent?.clientX ?? (typeof window !== 'undefined' ? window.innerWidth - 80 : 600);
    const y = originEvent?.clientY ?? 36;
    document.documentElement.style.setProperty('--sweep-x', `${x}px`);
    document.documentElement.style.setProperty('--sweep-y', `${y}px`);

    const root = document.documentElement;
    root.classList.remove(nextTheme === 'dark' ? 'light' : 'dark');
    root.classList.add(nextTheme);
    setTheme(nextTheme);

    if (graphicsQuality === 'essential') return;

    setSweepState({ active: true, targetTheme: nextTheme });
    setTimeout(() => {
      setSweepState((s) => ({ ...s, active: false }));
    }, 460);
  };

  const performanceMode = graphicsQuality === 'essential';
  const setPerformanceMode = (flag) => setGraphicsQuality(flag ? 'essential' : 'balanced');
  const togglePerformanceMode = () =>
    setGraphicsQuality((q) => (q === 'essential' ? 'balanced' : 'essential'));

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        graphicsQuality,
        setGraphicsQuality,
        performanceMode,
        setPerformanceMode,
        togglePerformanceMode,
      }}
    >
      {children}
      <LiquidThemeTransition active={sweepState.active} targetTheme={sweepState.targetTheme} />
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
