# Spatial & Liquid Glass Design System — Liquid Glass MAX 2.0

## Visual Reference Alignment
- **Target Aesthetic:** CodeXr *Glassy Liquid Footer* optical liquid glass & dark-sweep motion (`WhatsApp Video 2026-12-08 at 8.37.44 AM(1).mp4` was not present on disk in Downloads/Desktop/Videos/workspace; alignment followed Section 2/8/9/10 specifications and CodeXr public UI references).
- **Attribution:** SmookyDev (`sharp-stingray-58`) 7-layer SVG wave button pattern preserved under MIT license in `pvpsithack3/src/components/liquid/LiquidWaveButton.jsx`.
- **Unslop Discipline:** Generic flat AI-card chrome removed while intentionally retaining optical refraction, specular depth, and a scoped Three.js sculptural hero (`GlassSculpture3D`).

## Color Grading Tokens (`pvpsithack3/src/index.css`)
- **Light Mode (Warm Pearl Optical):**
  - Canvas backdrop: `#F5F1EB` (`rgb(245, 241, 235)`)
  - Elevated glass fill: `#FFF9EF` translucent layers
  - Champagne border accent: `#D8C3A8`
  - Warm taupe secondary accent: `#A48E78`
  - Primary amber / signature orange / burnt orange: `#FFB86B` -> `#FF7918` -> `#C84A0A`
  - Deep navy dark glass hero accent: `#102344`
- **Dark Mode (Cinematic Obsidian):**
  - Canvas backdrop: `#111113` (`rgb(17, 17, 19)`)
  - Graphite recessed glass surface: `#20252D`

## Typography (`pvpsithack3/index.html`)
- **Display headings (`h1`, `.font-display`):** `"Space Grotesk", Manrope, system-ui, sans-serif`
- **Body copy:** `Manrope, system-ui, -apple-system, BlinkMacSystemFont, sans-serif`
- **Technical / citation / tabular indices:** `"JetBrains Mono", monospace` with `tabular-nums`

## 7-Layer Optical Glass Architecture
1. **Layer 1 (`LiquidEnvironment`):** Subtle animated ambient pearl/amber caustic blobs behind the app shell (disabled cleanly in `Essential` and `prefers-reduced-motion`).
2. **Layer 2 (`liquid-glass-surface` / `liquid-glass-recessed` / `liquid-glass-dark`):** Live `backdrop-filter: blur(22px) saturate(1.65)` (computed on `#root` cards).
3. **Layer 3 (`OpticalGlassSvgDefs` + `.liquid-refract-edge::before`):** Decorative border/aura SVG displacement (`#liquid-refract` using `feTurbulence` + `feDisplacementMap`), strictly kept off interactive form controls and body text so typography stays razor-sharp.
4. **Layer 4 (`.liquid-specular-sheen`):** Pointer-tracked radial reflection updated via `requestAnimationFrame` CSS custom properties (`--glass-mx`, `--glass-my`) with zero React state re-renders.
5. **Layer 5:** Edge specular inner stroke + depth elevation (`liquid-depth-1`..`4`).
6. **Layer 6 (`LiquidWaveBoundary` / `LiquidWaveButton`):** Animated SVG wave horizon dividers and SmookyDev 7-path (`path.uiverse-wave-layer`) hover fluid fill buttons.
7. **Layer 7:** Sharp distortion-free functional content container (`relative z-10 h-full`).

## Graphics Quality Tiers (`ThemeContext.jsx`)
- `GRAPHICS_MODES = ['essential', 'balanced', 'cinematic']`
- `essential`: disables ambient animation, SVG edge displacement filters, pointer tilt, and Three.js animations; automatically uses CSS/SVG hero fallbacks.
- `balanced` / `cinematic`: enables pointer specular sheen, refraction edge filters, liquid wave transitions, and lazy Three.js WebGL `GlassSculpture3D`.
