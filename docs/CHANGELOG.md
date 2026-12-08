# Changelog — Workshop AI Glassy Liquid MAX

## Added
- `ragai/pvpsithack3/src/components/three/CinematicRefractionShader.jsx`: Isolated GLSL optical caustics and hover ripple shader mounted exclusively in `cinematic` graphics mode with `visibilitychange` pause.
- `ragai/pvpsithack3/src/components/liquid/`: `OpticalGlassSvgDefs.jsx`, `LiquidEnvironment.jsx`, `LiquidGlassSurface.jsx` (7 variants: `clear`, `frosted`, `amber`, `recessed`, `floating`, `dark`, `featured`), `LiquidWaveBoundary.jsx`, `LiquidWaveButton.jsx` (SmookyDev MIT `sharp-stingray-58` 7-wave CTA), `LiquidThemeTransition.jsx`, `StudioHeroIllustration.jsx`, `StudioHero.jsx`, `LiquidSearch.jsx`, `StudioToolbar.jsx`, `GlassNavigation.jsx` (standalone Overview + 5 accordion groups + `70px` collapsed popover), `LiquidAppShell.jsx`.
- `ragai/pvpsithack3/src/components/three/GlassSculpture3D.jsx`: Lazy amber-glass `MeshPhysicalMaterial` module-specific 3D sculptures with `IntersectionObserver` / `visibilitychange` pausing and `WebGLErrorBoundary`.

## Changed
- Visual system (`ragai/pvpsithack3/index.html`, `src/index.css`, `src/context/ThemeContext.jsx`, `src/App.jsx`) upgraded to Glassy Liquid MAX (`Space Grotesk` / `Manrope` / `JetBrains Mono`, warm ivory pearl `#F4EFE7` / obsidian dark `#111113` glass tokens, `ReactDOM.flushSync` inside `document.startViewTransition()`, `backface-visibility: hidden` flashcard flip classes, and `.liquid-variant-dark` high-contrast headings).
- All components & pages upgraded cleanly (`ChatWorkspace`, `ChatComposer`, `EvidenceToolbar`, `ResponseRenderer`, `AuthPage`, `OverviewPage`, `DocumentsPage`, `NotebooksPage`, `QuizStudioPage`, `FlashcardsPage`, `StudyPlannerPage`, `KnowledgeUniversePage`, `VisualLearningLabPage`, `AnalyticsPage`, `PersonalPages`, `KnowledgeUniverse3D`, `VisualModel3D`, `SpatialOrb3D`, `CommandPalette`, `SpatialPrimitives`, `SkeletonLoader`, `DocumentViewerModal`).
- Updated `ragai/pvpsithack3/src/test/App.test.jsx` (`7/7` passing, including 7 `.uiverse-wave-layer` SVG path check) and synchronized `ragai/docs/*` with observed outputs.

## Preserved Without Modification
- `ragai/backend/app/**/*.py` (`32/32` SHA-256 hashes verified unchanged, `DIFF_COUNT=0`), `ragai/backend/tests/`, SQLite database schemas, Groq/FAISS/ChromaDB/BM25/RRF pipeline, and `ragai/sample_docs/`.
