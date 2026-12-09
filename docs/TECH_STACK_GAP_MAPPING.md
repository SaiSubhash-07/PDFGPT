# PDFGPT — Technology Stack Alignment & Gap Mapping

This document maps the target technology specification against the current verified **PDFGPT** repository (`C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai`), without modifying the working architecture.

| Technology Area | Target Tools | Current PDFGPT Status | Exact Implementation / Gap |
| --- | --- | --- | --- |
| **Frontend Development** | React.js, HTML5, CSS, JavaScript, Tailwind CSS, Vite | **Implemented** | React `19.2.8`, HTML5, Tailwind CSS `4.3.3`, JavaScript (ESM), Vite `8.3.0` (`pvpsithack3/`). |
| **Backend Development** | Python, FastAPI | **Implemented** | Python `3.12.10`, FastAPI `0.115.6` (`backend/app/main.py`). |
| **Database** | SQLite3 | **Implemented** | SQLite with WAL mode, `busy_timeout=15000`, `QueuePool(pool_size=40, max_overflow=80)`, migrations `v1`–`v4` (`backend/app/db/`). |
| **Generative AI Models (LLMs)** | Groq Cloud (Llama / Qwen, etc.) | **Implemented** | Groq Cloud (`openai/gpt-oss-120b` primary, `openai/gpt-oss-20b` fast, `qwen/qwen3.8-27b` fallback) (`backend/app/services/groq_client.py`). |
| **Prompt Engineering** | Zero-shot, Few-shot, Role-based, Contextual, Structured | **Implemented** | Mode-specific system prompts (`RetrievalAgent`, `AITutorAgent`, `SummaryAgent`, `VerificationAgent`, strict `notes_only` grounding, JSON schema outputs) (`backend/app/services/agents.py`). |
| **AI API Integration** | Groq API with backend env secrets | **Implemented** | Loaded via `backend/.env` / Render env (`GROQ_API_KEY`); never exposed in frontend `VITE_*` variables or `dist/`. |
| **LLM Application Framework** | LangChain / LlamaIndex | **Alternative Used** | Custom deterministic multi-agent orchestrator, parent-child chunker, and RRF retriever in `backend/app/services/agents.py` & `rag/` (neither `langchain` nor `llama-index` installed). |
| **RAG Pipeline** | Loading, preprocessing, chunking, embeddings, similarity search, generation | **Implemented** | Streamed upload validation, PyMuPDF + targeted `pdfplumber`, heading-aware parent-child chunking, CPU batched embeddings (`batch_size=8`), durable SQLite ingestion queue, hybrid retrieval + Groq SSE streaming. |
| **Vector Database** | FAISS and/or ChromaDB | **Implemented (Both)** | Dual `UnifiedVectorEngine` pairing FAISS `IndexFlatIP` + persistent ChromaDB (`backend/app/rag/vector_store.py`) + `BM25Okapi` merged via RRF (`k=60`). |
| **Embedding Models** | Hugging Face Sentence Transformers | **Implemented** | `BAAI/bge-small-en-v1.5` (384-d) via `sentence-transformers==6.3.0` (`backend/app/rag/embeddings.py`). |
| **Multimodal AI** | Vision/image OCR, speech-to-text, text-to-speech | **Partial** | OCR via `pytesseract` + `Pillow` (requires `tesseract` OS binary) and browser Web Speech API (`SpeechRecognition` / `speechSynthesis`) in Chat/Voice controls; no HF VLM/Whisper pipeline. |
| **Agentic AI** | LangChain Agents, LangGraph, tool calling | **Alternative Used** | Direct multi-agent supervisor/specialist router (`SupervisorAgent`, `RetrievalAgent`, `ResearchAgent`, `SummaryAgent`, `AITutorAgent`, `VerificationAgent`, `QuizAgent`, `FlashcardAgent`, `KnowledgeGraphAgent`, `RecoveryPlannerAgent`) without `langchain`/`langgraph`. |
| **Dev Environment** | Google Antigravity, VS Code, Google Colab | **In Use** | Developed and verified in Antigravity / local Windows Python `3.12.10` + Node `24.18.0`. |
| **Version Control** | Git and GitHub | **Configured** | Local `.git` initialized inside `pdfchatbotai/`, target remote `https://github.com/SaiSubhash-07/PDFGPT`, hardened `.gitignore`. |
| **Frontend Testing** | Jest and React Testing Library | **Equivalent Used** | `vitest` (`5.1.2`) + `@testing-library/react` (`16.3.3`) (`9/9` passing) + Playwright Chromium E2E (`pvpsithack3/src/test/App.test.jsx`). *(Jest not installed; Vitest uses identical RTL APIs natively with Vite.)* |
| **Backend Testing** | Pytest and FastAPI TestClient | **Implemented** | `pytest==8.3.4` + Starlette/FastAPI `TestClient` (`7/7` passing in `backend/tests/test_api_and_rag.py`). |
| **API Testing & Docs** | Requests, HTTPX, Swagger UI (OpenAPI), Postman | **Implemented** | FastAPI `/docs` & `/openapi.json`, `httpx==0.29.0` benchmarks & tests (`scripts` / `pytest`); no exported Postman collection file. |
| **AI Model Evaluation** | RAGAS and/or DeepEval | **Custom Equivalent** | Custom offline + live RAG benchmark (`Precision@1`, `Recall@5`, `MRR`, abstention, prompt-injection block) & UI RAG Evaluation Lab (`/analytics`); `ragas`/`deepeval` not installed. |
| **Performance Testing** | Locust | **Custom Equivalent** | Async `httpx` multi-user concurrency load suite (`1–100` concurrent users, spike recovery, memory RSS profiling in `docs/audit/load_matrix.csv`); `locust` not installed. |
| **Code Quality Analysis** | ESLint (frontend) and Ruff (backend) | **Partial / Alternative** | Frontend uses `oxlint==1.81.0` (`0` warnings/errors across `54` files); neither `eslint` nor `ruff` is installed. |
| **Logging & Monitoring** | Python Logging, Prometheus, Grafana | **Partial** | Structured Python `logging` + `/api/health` telemetry (`backend/app/core/logging_config.py`); Prometheus metrics endpoint & Grafana dashboards not added. |
| **Error Tracking** | Sentry | **Gap** | Unhandled server exceptions return structured JSON 500s + logs; `sentry-sdk` not integrated. |
| **Containerization** | Docker | **Partial** | `backend/Dockerfile` (`python:3.12-slim` + `tesseract-ocr` + CPU PyTorch + Gunicorn) exists; frontend Vercel-targeted Dockerfile not created. |
| **Container Registry** | Docker Hub | **Not Configured** | No Docker Hub image tags or push workflow created (deployment targets Vercel + Render Python Blueprint). |
| **Multi-Container Mgmt** | Docker Compose | **Gap** | No `docker-compose.yml` file in repository. |
| **Orchestration (Adv.)** | Kubernetes | **Gap** | No Kubernetes manifests / Helm charts (overkill for single-writer SQLite + `/var/data` architecture). |
| **CI/CD** | GitHub Actions | **Gap** | No `.github/workflows/` pipeline yet; Render/Vercel deploy from GitHub main branch directly. |
| **Frontend Deployment** | Vercel | **Configured** | `pvpsithack3/vercel.json` + SPA rewrites + security headers targeting `https://pdfgpt-53nm.vercel.app/`. |
| **Backend Deployment** | Gunicorn + Uvicorn / Render | **Configured** | `backend/gunicorn_conf.py` (`UvicornWorker`, `WEB_CONCURRENCY=1`, `forwarded_allow_ips="*"`) + root `render.yaml` targeting `https://pdfgpt-l0vo.onrender.com`. |
| **Container Monitoring (Adv.)** | cAdvisor, Prometheus, Grafana | **Gap** | Not present; hosted Render/Vercel platform metrics cover runtime health. |
