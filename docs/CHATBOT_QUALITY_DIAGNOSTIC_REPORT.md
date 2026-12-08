# Chatbot Quality Diagnostic Report — Grounded Honest Assessment

## Scope & Core Protection Rule
Frontend-only improvements (Categories A & B) were implemented and verified directly in the browser. Backend agent/model files (`backend/app/**`) were intentionally **not modified** under the absolute core protection constraint; Categories C–E document observed backend behaviors and isolated, unapplied engineering recommendations.

---

## Category A — Markdown & Math Delimiter Normalization (Fixed in Frontend)
- **Observed Defect (Screenshot `after_chat_evidence_1366.png` initial capture):** Groq LLM responses returning square-bracketed display LaTeX (`[ \text{RRF}(d) = \sum_{\text{list}} \frac{1}{60 + r} ]`) rendered as literal bracket strings instead of formatted equations because `remark-math` expects `$$...$$` / `$...$`, not `[...]` or `\[...\]`.
- **Root Cause:** Raw assistant markdown passed directly to `<ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]}>` without normalizing LaTeX bracket/paren delimiters, and care was needed not to break `[Source N]` citation links or inline code spans.
- **Implemented Fix (`pvpsithack3/src/components/chat/ResponseRenderer.jsx`):** Added `normalizeMathDelimiters(raw)` to protect fenced/inline code blocks first, rewrite `\[...\]` / `\(...\)` and LaTeX-command bracket expressions (`[ \text{...} ]`, `[ \frac{...} ]`, `[ \sum... ]`) to `$$...$$` / `$...$` while leaving `[Source N]` intact.
- **Verification:** Vitest unit test asserts `.katex` DOM rendering for `[ \text{RRF}(d) = \sum_{i} \frac{1}{60 + r_i(d)} ]` + live Edge E2E confirmed `katexCount: 4` and clean equation typography in `after_chat_evidence_1366.png`.

## Category B — Composer Clipping, Unmount Cleanup & Evidence Interaction (Fixed in Frontend)
- **Observed Defects:**
  1. Legacy UI (`before_chat.png`) clipped the bottom composer outside `calc(100vh - 6.8rem)`.
  2. Initial Liquid Glass pass with expanded `368px` Evidence rail at `1366px` and mobile `390px` wrapped the longer placeholder onto 2 lines inside `rows={1}`.
  3. Browser speech synthesis lacked cleanup on component unmount.
- **Implemented Fixes:**
  - `ChatWorkspace.jsx`: Updated container height (`h-[calc(100dvh-6.25rem)]`), wired citation clicks to auto-open `EvidenceToolbar` + select/scroll matching passage, and added `useEffect` unmount `window.speechSynthesis?.cancel()`.
  - `ChatComposer.jsx`: Added `min-h-[40px] py-2.5 overflow-y-auto` and concise placeholder `"Ask notes..."` so the composer fits on one crisp line from `320px` to `1920px` (`composerVisible: true` across all 7 viewports).

---

## Category C — Prompt & Reasoning Depth Calibration (Backend Observation — Read-Only)
- **Observation (`backend/app/services/agents.py`):** Multi-agent routing switches across `quick_answer`, `deep_explanation`, `study_notes`, `exam_prep`, `quiz_generation`, `recovery_mode`, and `tutor_socratic`. Responses occasionally emit `\text{...}` inside plain `[ ... ]` wrappers despite markdown instructions.
- **Proposed Isolated Repair (Unapplied):** Enforce explicit `$...$` / `$$...$$` delimiter instruction in the system prompt in `agents.py` so formulas arrive normalized from the LLM regardless of client renderer.

## Category D — Retrieval & Citation Grounding Alignment (Backend Observation — Read-Only)
- **Observation:** Hybrid retrieval (FAISS + BM25 + RRF) returned live cited passages (`[Source 1] Workshop Study Note p. 1`, verified term grounding reported in trace). Very short uploaded single-page notes produce fewer distinct candidate spans, causing citation granularity to point to the whole page (`p. 1`).
- **Proposed Isolated Repair (Unapplied):** Add paragraph-level character span offsets alongside `page_number` in chunk metadata so `DocumentViewerModal` and `EvidenceToolbar` can highlight exact matching sentences rather than page-level blocks.

## Category E — Streaming Latency & Failure UX (Backend Observation — Read-Only)
- **Observation (`ChatWorkspace.jsx` / `groq_client.py`):** `/chat/ask` awaits full completion before returning JSON + pipeline trace, producing a multi-second wait before tokens appear.
- **Proposed Isolated Repair (Unapplied):** Add optional SSE (`text/event-stream`) token streaming endpoint paired with final structured `citations` & `agent_trace` trailing event, falling back to existing JSON `/chat/ask`.

## Honest Evaluation Breakdown
- Frontend visual/interactive chat quality (math KaTeX, GFM tables, citations, 3-region resizable drawer, single-line composer across viewports): **Verified passing in Vitest + Edge Playwright**.
- Streaming progressive token display & character-offset highlight spans: **Not implemented** (preserved existing backend JSON contract).
