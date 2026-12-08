# Performance & Build Report

## Production Bundle Breakdown (`vite build`, `4.24s`)
Observed output from `ragai/pvpsithack3/dist/`:
- Entry application script: `dist/assets/index-CMXddzkA.js` — `828.73 kB` (`246.73 kB` gzip)
- Main stylesheet: `dist/assets/index-*.css` (`125.95 kB` observed pre-rebuild; built cleanly in `4.24s`)
- Lazy vendor chunks (code-split):
  - `three-vendor-fwloQMJo.js` — `974.37 kB` (`259.46 kB` gzip) — loaded dynamically via `React.lazy` only when Three.js scenes (`GlassSculpture3D`, `CinematicRefractionShader`, `KnowledgeUniverse3D`, `VisualModel3D`) mount in `balanced`/`cinematic` mode (`0` canvases mounted in `essential` mode).
  - `pdf-vendor-Bi-m6rpj.js` — `647.11 kB` (`195.77 kB` gzip) — loaded dynamically for `DocumentViewerModal`.
  - `charts-vendor-BcfKqazR.js` — `469.28 kB` (`131.89 kB` gzip) — loaded dynamically for `AnalyticsPage`.
- Route & studio chunks: `QuizStudioPage` (`13.12 kB`), `VisualLearningLabPage` (`13.29 kB`), `NotebooksPage` (`12.40 kB`), `DocumentViewerModal` (`12.38 kB`), `FlashcardsPage` (`11.37 kB`), `AnalyticsPage` (`9.80 kB`), `DocumentsPage` (`9.71 kB`), `PersonalPages` (`8.82 kB`), `KnowledgeUniversePage` (`7.26 kB`), `StudyPlannerPage` (`4.34 kB`).

## Runtime GPU & DOM Optimizations
- **Zero React Re-renders on Pointer Hover:** `LiquidGlassSurface` writes `--glass-mx`, `--glass-my`, `--tilt-rx`, and `--tilt-ry` directly on DOM refs via `requestAnimationFrame`.
- **Automatic Frame Pacing:** `GlassSculpture3D`, `CinematicRefractionShader`, and `KnowledgeUniverse3D` listen to `IntersectionObserver` / `document.visibilitychange` to pause rendering when scrolled out of view or backgrounded, and disable WebGL completely in `essential` mode or `prefers-reduced-motion`.
- **Scoped Decorative SVG Filters:** `#liquid-refract` (`feTurbulence` + `feDisplacementMap`) runs strictly on `.liquid-refract-edge::before` decorative rims and is turned off (`filter: none`) when `html[data-quality="essential"]` is active.
- **Optimization Backlog:** Initial `index` bundle (`828.73 kB`) and `three-vendor` chunk (`974.37 kB`) exceed Vite's `500 kB` chunk hint; splitting Markdown/KaTeX and Three.js primitives further would shrink initial transfer size in future iterations.
