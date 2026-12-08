# PDFGPT — Final Engineering Audit Summary

> **Scope & Design Preservation:** Audited the full-stack **PDFGPT** platform (`backend/` FastAPI + Python 3.12 + SQLite/FAISS/ChromaDB + Groq, and `pvpsithack3/` React 19 + Vite + Motion + Three.js frontend) while preserving the **Warm Editorial Minimalism** theme (`Beyond Pages. Beyond Possibilities.`) and all Studio modules.

---

## 1. System Inventory & Architecture

| Layer | Verified Modules | Key Responsibilities |
| --- | --- | --- |
| **API & Auth** (`backend/app/api/`) | `auth.py`, `documents.py`, `chat.py`, `flashcards.py`, `quizzes.py`, `notebooks.py`, `analytics.py`, `knowledge_graph.py`, `health.py` | JWT auth + `token_version` invalidation, Forgot/Reset Password, Rate Limiting, SSE AI Chat, Document Upload/Viewer, SM-2 Flashcards, Quizzes, Analytics |
| **Core & Persistence** (`backend/app/core/`, `db/`) | `config.py`, `security.py`, `rate_limit.py`, `database.py`, `models.py`, `migrations.py` | SQLite WAL + `busy_timeout=15000`, `QueuePool(pool_size=40, max_overflow=80)`, SlowAPI limiter, versioned schema migrations (`v1`–`v3`) |
| **RAG & AI Services** (`backend/app/rag/`, `services/`) | `parser.py`, `chunker.py`, `embeddings.py`, `vector_store.py`, `retriever.py`, `groq_client.py`, `agents.py`, `ingestion_service.py`, `knowledge_graph_service.py` | PDF/DOCX/PPTX/CSV/MD parsing, heading-aware parent-child chunking, `BAAI/bge-small-en-v1.5` (384d), FAISS + ChromaDB + BM25 RRF fusion, Groq failover & streaming |
| **Frontend UI** (`pvpsithack3/src/`) | `App.jsx`, `AuthPage.jsx`, `OverviewPage.jsx`, `FlashcardsPage.jsx`, `PersonalPages.jsx`, `LiquidAppShell.jsx`, `DocumentViewerModal.jsx`, `api/client.js`, + 46 UI/Studio components (`54` source files checked by `oxlint`) | Warm Editorial SPA routes (`/`, `/chat`, `/tutor`, `/documents`, `/notebooks`, `/quizzes`, `/exam-prep`, `/flashcards`, `/study-planner`, `/knowledge-universe`, `/visual-lab`, `/mind-maps`, `/analytics`, `/bookmarks`, `/history`, `/settings`) |

---

## 2. Verified Defects Found & Remediated

| ID | Severity | Defect Summary | Verified Fix | Evidence |
| --- | --- | --- | --- | --- |
| **BUG-01** | High | SQLite lacked connection wait timeout under concurrent writes (`database is locked` risk). | Added `timeout: 15.0` in `connect_args` and `PRAGMA busy_timeout=15000;` in `backend/app/db/database.py`. | `test_forgot_reset_password...` 6-thread concurrent writes passed (`200`). |
| **BUG-02** | High | SlowAPI rate limiter was declared in requirements without middleware/route wiring. | Created `backend/app/core/rate_limit.py`, wired `SlowAPIMiddleware` in `backend/app/main.py`, decorated `auth.py` routes (`RATE_LIMIT_AUTH="25/minute"`). | Verified in `pytest` & live `:8000` health/auth suite. |
| **BUG-03** | High | Missing Forgot/Reset Password flow and no JWT revocation upon password reset. | Added `User.token_version` + `PasswordResetToken` (SHA-256 `token_hash`, `expires_at`, `used_at`), migration `v3`, `/api/auth/forgot-password` & `/api/auth/reset-password`, `tv` JWT claim verification in `security.py`, plus Forgot/Reset forms in `AuthPage.jsx`. | `pytest` verified enumeration resistance, hashed storage, single-use reset, pre-reset JWT rejection (`401`), and Playwright tested Forgot UI. |
| **BUG-04** | Medium | Groq client retried all fallback models blindly even on `401`/`403` auth errors or transient `429`/`5xx` spikes. | Updated `backend/app/services/groq_client.py` to fail fast on `401`/`403` and apply bounded retry (`<= 2.0s`, honoring `Retry-After`) once before model failover. | `test_groq_model_fallback_and_failure_recovery` asserted `len(auth_calls) == 1`. |
| **BUG-05** | High | Document viewer URL appended `?token=<JWT>` in query string (server access log & Referer exposure). | Removed `?token=` from `getDocumentFileUrl()` (`src/api/client.js`) and configured `Authorization: Bearer` headers in `DocumentViewerModal.jsx`. | Playwright confirmed `0` network requests containing `token=`. |
| **BUG-06** | Medium | Generating repeat flashcard decks produced identical prompts from top chunks. | Updated `generate_flashcards_for_documents` (`services/agents.py`) to rotate chunks via existing card count offset and filter duplicate `front` prompts. | `pytest` verified `fronts1.isdisjoint(fronts2)`. |
| **BUG-07** | High | Default SQLAlchemy `QueuePool(pool_size=5, max_overflow=10)` exhausted connections during high concurrency SSE streaming (`TimeoutError` HTTP `500`s at 100 burst & 2 HTTP `500`s in spike recovery). | Set `pool_size=40, max_overflow=80, pool_timeout=15` for file-based SQLite in `backend/app/db/database.py`. | Re-run at concurrency `1..100` (`360/360` HTTP `200`, `0.0%` errors) and spike recovery (`136/136` HTTP `200`, `0.0%` errors). |
| **BUG-08** | Medium | `notes_only` chat returned irrelevant passages without abstaining on out-of-domain queries when documents existed in corpus. | Added token-boundary `_has_sufficient_notes_overlap` guard in `backend/app/services/agents.py` before LLM/fallback synthesis. | Verified `insufficient_evidence` abstention in `pytest` (`5/5`) and live `:8000` RAG verification. |

---

## 3. UI Refinements Completed

- **Flashcard Study Navigation (`src/pages/FlashcardsPage.jsx`):** Removed `Again`, `Hard`, `Good`, `Easy` buttons and `Interval` / `Ease` metadata; replaced with compact top progress bar and `← Previous  X / Y  Next →` controls underneath, `ArrowLeft`/`ArrowRight`/`Space` keyboard shortcuts, directional `motion/react` slides, zero `POST /review` calls during deck navigation, and forced flip reset to the front (`flippedCardId`) when changing cards.
- **Model Label Restriction:** Displayed `openai/gpt-oss-120b` strictly on Settings (`src/pages/PersonalPages.jsx`) and replaced Overview/App Shell model disclosure with `Grounded Hybrid RAG`.

---

## 4. Known Production Gaps & Honest Limitations

1. **SMTP Delivery Configuration:** `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` are not populated in `backend/.env`. Forgot-password reset links work cleanly via database-hashed tokens and API logic (tested via monkeypatched SMTP dispatch in `pytest`), but live email sending requires production SMTP credentials.
2. **Test Coverage Tooling:** `pytest-cov`, `coverage`, and `@vitest/coverage-v8` are not installed in the current environments; statement/branch coverage percentages are therefore not reported numerically, though behavioral E2E API, RAG, unit, and Playwright tests passed (`5/5` pytest, `8/8` vitest, `0` Playwright failures).
3. **Single-Worker SQLite Ceiling:** Peak mixed-workload throughput is `132.33 RPS` at concurrency `25` on 1 worker; at `concurrency=100`, latency elevates (`p95 = 4467.78 ms`) due to CPU embedding/vector contention and single-writer SQLite serialization. Production scale-out should migrate `DATABASE_URL` to PostgreSQL and deploy behind a reverse proxy.
4. **Dev Dependency Audit Advisories:** `npm audit` reported `0` critical, `2` high (dev-only Vite / `source-map-js`), and `4` low advisories (`katex` ecosystem).
