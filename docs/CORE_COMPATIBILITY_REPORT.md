# Core Compatibility Report

## Untouched Backend Verification (SHA-256)
- **Method:** Compared SHA-256 hashes of every `.py` file under `ragai/backend/app` before UI transformation (`scratch/protected_hashes_liquid_max.json`) against current files on disk.
- **Result:** `BASELINE_COUNT=32 CURRENT_COUNT=32 DIFF_COUNT=0` — **zero backend files modified**.
- **Backend Test Suite:** `ragai/backend/.venv/Scripts/python.exe -m pytest -v` (`HF_HUB_OFFLINE=1`):
  - `tests/test_api_and_rag.py::test_health_and_auth_lifecycle` — PASSED
  - `tests/test_api_and_rag.py::test_document_ingestion_rag_evaluation_and_user_isolation` — PASSED
  - `tests/test_api_and_rag.py::test_quiz_flashcards_notebooks_and_analytics` — PASSED
  - `tests/test_api_and_rag.py::test_groq_model_fallback_and_failure_recovery` — PASSED
  - Total: **4 passed, 6 warnings in 21.30s**.

## API Contract & Feature Parity Confirmed Live
- **Authentication (`/api/auth/*`):** Registration, JWT login, `/auth/me`, and profile persistence verified in Edge Chromium Playwright & pytest.
- **Documents & Paste Notes (`/api/documents/upload`, `/api/documents/search`):** Live Markdown upload indexed into ready passages (`docReady: true`) and searchable from `LiquidSearch`.
- **Hybrid RAG Chat (`/api/chat/*`):** Multi-agent trace (`SupervisorAgent`, `RetrievalAgent`, `VerificationAgent`), live `openai/gpt-oss-20b` streaming, KaTeX rendering, and `EvidenceToolbar` `[Source 1]` inspection verified.
- **Quiz Lab, Flashcards & Mind Maps:** Custom quantity controls (`10` questions in `QuizStudioPage`, `4` cards generated live in `FlashcardsPage`) verified unchanged.
