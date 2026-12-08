# PDFGPT — Frontend, Browser & Regression Verification

## 1. Automated Test & Build Results (Latest Post-Edit Runs)

| Check | Scope | Result | Notes |
| --- | --- | --- | --- |
| **Backend `pytest`** | `tests/test_api_and_rag.py` | **5 / 5 PASSED** (`9.45s`) | Includes auth lifecycle, isolated RAG retrieval, SM-2 quizzes/flashcards, Groq 401 fail-fast & fallback, forgot/reset password with token-version invalidation, non-duplicate repeat flashcard decks, 6-thread SQLite concurrency, and `Notes-Only` out-of-domain abstention. |
| **Frontend `vitest`** | `src/test/App.test.jsx` | **8 / 8 PASSED** (`2.73s`) | Warm Editorial branding (`Beyond Pages. Beyond Possibilities.`), Auth forms/validation, Quiz generation, Flashcards navigation & zero review POST calls, Settings-only model display. |
| **Frontend Linter (`oxlint`)** | `54` source files | **0 warnings, 0 errors** (`16ms`) | 96 lint rules enabled. |
| **Production Build (`vite build`)** | Full React 19 bundle | **PASSED** (`866ms`) | `3843` modules transformed into `dist/`. |
| **Dependency Security (`npm audit`)** | `pvpsithack3/package-lock.json` | **0 critical**, `2` high, `4` low | High findings are dev-only (`vite` / `source-map-js`); low findings are pinned in `katex`/`remark-math` plugin chain. |

---

## 2. Live Browser E2E Audit (Headless Edge Chromium via Playwright)

Executed against live frontend (`127.0.0.1:5173`) and live backend (`127.0.0.1:8000`) with fresh isolated user session:

### Runtime Integrity
- **Console Errors:** `0`
- **Uncaught Page Errors:** `0`
- **Unexpected HTTP `>=400` Responses:** `0`
- **JWT URL Query Exposure Check:** **Passed** (`0` requests containing `token=` query parameter)
- **WebGL-Disabled Graceful Fallback:** **Passed** (`noGlErrors: []`, fallback content rendered cleanly)
- **`prefers-reduced-motion` Support:** Verified active and handled cleanly

### Functional UI Flows Verified
- **Auth & Password Reset UX:** Show/hide password toggle, invalid email alert, and Forgot Password submission confirmation (`"If an account exists for that email address, password reset instructions have been sent."`) verified cleanly.
- **Model Disclosure Guard:** `overviewModelLeaked: false` on Overview & App Shell footer; `settingsHasModelLabel: true` (`openai/gpt-oss-120b`) confirmed on `/settings`.
- **Live Chat + KaTeX + Evidence Panel:** Groq response verified (`RetrievalAgent` / `openai/gpt-oss-20b` / `verified`), `5` KaTeX math blocks rendered, `[Source 1]` citation interactive, Evidence drawer expanded (`368px`) and collapsed (`54px`) cleanly.
- **Flashcards Refinement:**
  - `Again`/`Hard`/`Good`/`Easy` and `Interval`/`Ease` removed (`hasRemovedMeta: false`).
  - `Previous` disabled on `1 / 4`; `Next` disabled on `4 / 4`.
  - Flipping card `#1`, advancing to card `#2`, then checking flip class confirmed automatic reset to question side (`isFlippedAfterNext: false`).
  - `ArrowLeft` shortcut returned cleanly to `1 / 4`.
  - **`reviewPostCalls: 0`** during deck traversal.

### Responsive Viewports, Browser Zoom & JS Heap Probe
- **Responsive Viewports (`overflowPx = scrollWidth - innerWidth`):**
  - `320x720`: **`0px`** overflow
  - `390x844`: **`0px`** overflow
  - `768x1024`: **`0px`** overflow
  - `1024x768`: **`0px`** overflow
  - `1366x768`: **`0px`** overflow
  - `1440x900`: **`0px`** overflow
  - `1920x1080`: **`0px`** overflow
- **CSS Zoom Checks (`1280x800`):**
  - `100%`: `0px` overflow
  - `125%`: `0px` overflow
  - `150%` (CSS `documentElement.style.zoom='150%'` without native viewport breakpoint shrink): `88px` horizontal overflow (`scrollWidth: 1368` vs `innerWidth: 1280`). Native browser zoom triggers the `768px` responsive layout (`0px` overflow measured above).
- **20-Step Route Navigation JS Heap Probe:** Started at `67.0 MB`, ended at `89.1 MB` (`+22.1 MB` delta across 5 loops of `/`, `/chat`, `/flashcards`, `/mind-maps`, with zero crashes or unresponsive tabs).
