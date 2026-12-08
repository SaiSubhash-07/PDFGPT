# PDFGPT — Beyond Pages. Beyond Possibilities. (`pdfchatbotai`)

Full-stack source-grounded RAG study & research workspace pairing a **FastAPI + Hybrid RAG (FAISS + ChromaDB + BM25 + RRF + Groq)** backend with a **React 19 + Tailwind CSS v4 + Three.js / React Three Fiber** **Warm Editorial Minimalism** frontend (`Playfair Display`, `Cormorant Garamond`, `DM Sans` / `Inter`).

---

## Project Structure

```text
pdfchatbotai/
├── backend/                     # FastAPI API, SQLite DB, FAISS/ChromaDB/BM25 RAG & Groq client
│   ├── app/
│   │   ├── api/                 # auth, health, documents, chat, quizzes, flashcards, notebooks, analytics, knowledge_graph
│   │   ├── core/                # config.py, logging_config.py, security.py (JWT + bcrypt)
│   │   ├── db/                  # database.py, migrations.py, models.py
│   │   ├── rag/                 # parser.py, chunker.py, embeddings.py, vector_store.py, retriever.py
│   │   └── services/            # agents.py, groq_client.py, ingestion_service.py, knowledge_graph_service.py, visualization_service.py
│   ├── data/                    # Local SQLite database, uploads, FAISS/Chroma stores & backups
│   ├── tests/                   # pytest integration tests (test_api_and_rag.py)
│   ├── .env                     # Environment config (GROQ_API_KEY, JWT_SECRET_KEY, etc.)
│   ├── pytest.ini
│   └── requirements.txt
├── pvpsithack3/                 # React + Vite frontend ("PDFGPT — Beyond Pages. Beyond Possibilities.")
│   ├── src/
│   │   ├── api/                 # REST & SSE streaming client (client.js)
│   │   ├── components/
│   │   │   ├── chat/            # ChatWorkspace, ChatComposer, EvidenceToolbar, ResponseRenderer (KaTeX + citations)
│   │   │   ├── editorial/       # EditorialMotifs (OrganicTerracottaBlob, HandDrawnLoopArrow, PdfGptMascot, StudioWindowFrame)
│   │   │   ├── liquid/          # LiquidAppShell, GlassNavigation, StudioToolbar, LiquidSearch, LiquidGlassSurface, LiquidWaveButton, StudioHero
│   │   │   ├── three/           # GlassSculpture3D, CinematicRefractionShader, KnowledgeUniverse3D, VisualModel3D, SpatialOrb3D
│   │   │   ├── viewer/          # DocumentViewerModal (PDF/extracted viewer + contextual AI)
│   │   │   ├── layout/          # CommandPalette (Ctrl+K)
│   │   │   ├── spatial/         # DepthSurface, SpatialCard, ProgressRing, LearningMilestone, MotionPreferences
│   │   │   └── common/          # MarkdownRenderer, SkeletonLoader
│   │   ├── context/             # AuthContext, ThemeContext (Light/Dark sweep + essential/balanced/cinematic tiers)
│   │   ├── pages/               # AuthPage, OverviewPage, ChatPage, DocumentsPage, NotebooksPage, QuizStudioPage, FlashcardsPage, StudyPlannerPage, KnowledgeUniversePage, VisualLearningLabPage, AnalyticsPage, PersonalPages
│   │   └── test/                # Vitest unit suite (App.test.jsx)
│   ├── dist/                    # Vite production bundle
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── docs/                        # Verification & design documentation
├── sample_docs/                 # Sample workshop documents used by backend tests & demos
└── .gitignore
```

---

## Prerequisites

- **Python** `3.12+` (virtual environment located at `backend/.venv`)
- **Node.js** `20+` and `npm`
- **Groq API Key** configured in `backend/.env` as `GROQ_API_KEY=...` (optional for local extractive/hybrid fallback; required for Groq LLM generation)

---

## Running Locally (Windows PowerShell)

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

```powershell
cd "C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai\backend"
$env:HF_HUB_OFFLINE = "1"
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

First-time setup (if `.venv` needs creation from scratch):

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Verify backend health at `http://127.0.0.1:8000/api/health`.

### 2. Start the Vite Frontend (`http://127.0.0.1:5173`)

```powershell
cd "C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai\pvpsithack3"
npm install        # only needed on a fresh clone
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## Key Features

- **Hybrid RAG & Grounded Citations:** Ingests `.pdf`, `.docx`, `.pptx`, `.md`, `.txt`, `.csv`, and images (`tesseract` OCR), indexing chunks across **FAISS**, **ChromaDB**, and **BM25** merged with **Reciprocal Rank Fusion (RRF)** (`BAAI/bge-small-en-v1.5` embeddings).
- **3-Region AI Chat & Tutor (`/chat`, `/tutor`):** Left conversation & document-scope rail, center streaming thread with safe `KaTeX` equations (`ResponseRenderer`), and collapsible `54px <-> 368px` `EvidenceToolbar` linking `[Source N]` badges straight to `DocumentViewerModal`.
- **Learning Studios:** Overview dashboard, Quiz Lab & timed Exam Prep (`QuizStudioPage`), SM-2 3D Flashcards (`FlashcardsPage`), Study Notes (`NotebooksPage`), Workshop Recovery roadmaps (`StudyPlannerPage`), 3D Knowledge Universe (`KnowledgeUniverse3D`), 3D Concept Lab & Mind Maps (`VisualLearningLabPage`), Analytics & RAG Evaluation Lab (`AnalyticsPage`), and Bookmarks/History/Settings (`PersonalPages`).
- **Warm Editorial UI & Graphics Tiers:** Warm Ivory (`#F1E5DA`), Cream (`#E8D8CA`), Terracotta (`#D95732` / `#B84929`), and Ink Black (`#171714`) design system with Light and Obsidian Dark (`#171614`) View-Transition sweep, switchable **Essential**, **Balanced**, and **Cinematic** modes (`ThemeContext`), `prefers-reduced-motion` support, and automatic WebGL fallback.

---

## Testing & Verification

### Backend Tests (`pytest`)

```powershell
cd "C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai\backend"
$env:HF_HUB_OFFLINE = "1"
.\.venv\Scripts\pytest.exe -v
```

### Frontend Lint, Unit Tests & Production Build

```powershell
cd "C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai\pvpsithack3"
npx oxlint
npx vitest run
npm run build
```

---

## Documentation & Production Deployment

- **[Production Deployment Guide (GitHub + Render + Vercel)](docs/DEPLOYMENT.md)**
- [docs/audit/AUDIT_SUMMARY.md](docs/audit/AUDIT_SUMMARY.md)
- [docs/audit/PERFORMANCE_AND_RAG_BENCHMARK.md](docs/audit/PERFORMANCE_AND_RAG_BENCHMARK.md)
- [docs/audit/FRONTEND_AND_TEST_VERIFICATION.md](docs/audit/FRONTEND_AND_TEST_VERIFICATION.md)
- [docs/UI_TRANSFORMATION_REPORT.md](docs/UI_TRANSFORMATION_REPORT.md)
- [docs/BROWSER_TEST_REPORT.md](docs/BROWSER_TEST_REPORT.md)
- [docs/CORE_COMPATIBILITY_REPORT.md](docs/CORE_COMPATIBILITY_REPORT.md)
- [docs/PERFORMANCE_REPORT.md](docs/PERFORMANCE_REPORT.md)
- [docs/SPATIAL_DESIGN_SYSTEM.md](docs/SPATIAL_DESIGN_SYSTEM.md)
- [docs/CHATBOT_QUALITY_DIAGNOSTIC_REPORT.md](docs/CHATBOT_QUALITY_DIAGNOSTIC_REPORT.md)
- [docs/CHANGELOG.md](docs/CHANGELOG.md)
