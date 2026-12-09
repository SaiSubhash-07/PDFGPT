# PDFGPT — Complete Production Deployment Guide

Architecture:
- **Source Control:** GitHub (`https://github.com/SaiSubhash-07/PDFGPT`)
- **Frontend:** Vercel (`pvpsithack3/` — React 19 + Vite, deployed at `https://pdfgpt-ai-eight.vercel.app`)
- **Backend:** Render (`backend/` — Python `3.12.10` + FastAPI + Gunicorn/Uvicorn + SQLite + FAISS + BM25 RRF, deployed at `https://pdfgpt-zcdq.onrender.com`)
- **LLM Inference:** Groq Cloud (`openai/gpt-oss-120b` / `openai/gpt-oss-20b` / failover)
- **Embeddings:**
  - **Lite Profile (`MEMORY_PROFILE=lite`, Render Free `512 MB`):** ONNX Runtime INT8 quantized `Xenova/bge-small-en-v1.5` (`onnx/model_quantized.onnx`, `32.4 MB` on disk, `384-d`) + FAISS + BM25 RRF — measured **`94.6 MB` boot -> `211.4 MB` post-indexing -> `212.4 MB` peak RSS** (no PyTorch, `sentence-transformers`, `chromadb`, or `pandas` loaded).
  - **Full Profile (`MEMORY_PROFILE=full`, Render Standard `2 GB+`):** PyTorch CPU + `sentence-transformers` (`BAAI/bge-small-en-v1.5`) + FAISS + ChromaDB + BM25 RRF (`~715–770 MB` peak RSS).

---

## 1. Repository & GitHub Upload Commands

> [!CAUTION]
> Before running Git commands, confirm you are inside **`C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai`** (an unrelated `.git` directory exists in the parent home directory `C:\Users\Anu Pinnamaneni`). Always check `git remote -v` and `git status` before staging/pushing, and never commit `.env` or `backend/data/*.db`.

```powershell
cd "C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai"

git status
git add .

# Mandatory safety check: verify NO secrets (.env) or student data (backend/data/*.db) are staged
git status

git commit -m "perf(backend): add low-memory ONNX lite profile (<400 MB RSS) for Render Free"
git push origin main
```

---

## 2. Render Backend Deployment Settings

The root Blueprint [`render.yaml`](../render.yaml) is pre-configured for **Render Free (`512 MB RAM`, `0.1 CPU`)** using `MEMORY_PROFILE=lite` and `requirements-lite.txt`.

| Setting | Render Free (`MEMORY_PROFILE=lite`) | Paid Full Upgrade (`MEMORY_PROFILE=full`) |
| --- | --- | --- |
| **Root Directory** | `backend` | `backend` |
| **Runtime** | `Python 3` (`3.12.10` via `backend/.python-version` or `PYTHON_VERSION=3.12.10`) | `Python 3` (`3.12.10`) |
| **Build Command** | `pip install --upgrade pip && pip install -r requirements-lite.txt` | `pip install --upgrade pip && pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt` |
| **Start Command** | `gunicorn -c gunicorn_conf.py app.main:app` | `gunicorn -c gunicorn_conf.py app.main:app` |
| **Health Check Path** | `/api/health` | `/api/health` |
| **Worker Count** | `WEB_CONCURRENCY=1` *(enforced by `gunicorn_conf.py`)* | `WEB_CONCURRENCY=1` |
| **Persistent Disk** | Not supported on Render Free *(ephemeral storage)* | Mount path `/var/data` (`5 GB` minimum recommended) |

### Render Instance Sizing & Persistent Disk Warning

> [!WARNING]
> **Render Free web services do NOT support persistent disks.** On the Free tier, SQLite (`workshopnotes.db`), uploaded PDFs, FAISS indexes, and user accounts reside on container-local storage and are **wiped on every redeploy, spin-down, or container restart**. Upgrade to a paid Render tier (`Starter` or `Standard`) with a persistent disk mounted at `/var/data` when durable storage across restarts is required.

- **Render Free (`512 MB RAM`):** Use `requirements-lite.txt` + `MEMORY_PROFILE=lite` + `LOW_MEMORY_MODE=true`. Verified RSS: **`94.6 MB` boot -> `211.4 MB` after PDF/TXT/CSV indexing -> `212.4 MB` peak** (`< 400 MB` target).
- **Render Standard (`2 GB RAM`) if using Full Profile:** `requirements.txt` (`BAAI/bge-small-en-v1.5` + PyTorch CPU + FAISS + ChromaDB) reaches `~715–770 MB` RSS and will OOM on `512 MB` instances.

### Backend Environment Variables (Render Dashboard)

| Variable | Required? | Production Value (Render Free Lite) | Notes |
| --- | --- | --- | --- |
| `PYTHON_VERSION` | Recommended | `3.12.10` | Matches tested runtime |
| `APP_ENV` | Yes | `production` | Enables production safety warnings |
| `MEMORY_PROFILE` | Yes (for Free 512 MB) | `lite` | Auto-configures ONNX INT8 embeddings, disables ChromaDB, sets batch=4, 1 thread |
| `LOW_MEMORY_MODE` | Yes (for Free 512 MB) | `true` | Forces lite profile guards and post-ingestion `gc.collect()` |
| `EMBEDDING_BACKEND` | Yes (Lite) | `onnx` | Uses `Xenova/bge-small-en-v1.5` (`onnx/model_quantized.onnx`) |
| `ONNX_EMBEDDING_REPO` | Optional | `Xenova/bge-small-en-v1.5` | Pre-quantized 384-d BGE small ONNX repository |
| `ONNX_EMBEDDING_FILE` | Optional | `onnx/model_quantized.onnx` | `32.4 MB` INT8 model inside repo |
| `CHROMA_ENABLED` | Yes (Lite) | `false` | Disables redundant ChromaDB index (FAISS + BM25 RRF stays active) |
| `EMBEDDING_WARMUP_ON_STARTUP` | Optional | `false` | Lazy-loads ONNX session on first ingestion/search for faster boot |
| `INGESTION_CONCURRENCY` | Optional | `1` | Serializes PDF ingestion inside single-worker `512 MB` container |
| `WEB_CONCURRENCY` | Yes | `1` | Single Gunicorn worker (prevents duplicate RAM & FAISS lock races) |
| `OMP_NUM_THREADS` / `MKL_NUM_THREADS` | Optional | `1` | Caps native math/ONNX threads for low RSS on `0.1 CPU` |
| `DATA_DIR` | Optional | `./data` *(or `/var/data` on paid disk)* | Auto-derives `workshopnotes.db`, `uploads`, `faiss`, `backups` |
| `CORS_ORIGINS` | Yes | `https://pdfgpt-ai-eight.vercel.app` | Comma-separated explicit trusted origins (trailing `/` stripped automatically) |
| `APP_PUBLIC_ORIGIN` | Yes | `https://pdfgpt-ai-eight.vercel.app` | Base origin used in password-reset email links |
| `JWT_SECRET_KEY` | Yes | *(64+ char random secret)* | Must remain constant across restarts or user sessions invalidate |
| `GROQ_API_KEY` | Yes | `gsk_...` | Groq Cloud inference secret (never expose to frontend) |
| `GROQ_PRIMARY_MODEL` | Optional | `openai/gpt-oss-120b` | Primary model displayed on Settings |
| `GROQ_FAST_MODEL` | Optional | `openai/gpt-oss-20b` | Fast model for quick answers/routing |
| `RERANKER_ENABLED` | Optional | `false` | Disabled in lite mode to fit comfortably below `400 MB` |
| `RATE_LIMIT_DEFAULT` | Optional | `240/minute` | SlowAPI global rate limit (`X-Forwarded-For` enabled in `gunicorn_conf.py`) |
| `RATE_LIMIT_AUTH` | Optional | `25/minute` | SlowAPI login/register/forgot-password rate limit |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` / `SMTP_SECURITY` | Optional | *(SMTP provider details)* | Required for live Forgot Password email delivery |

---

## 3. Vercel Frontend Deployment Settings

[`pvpsithack3/vercel.json`](../pvpsithack3/vercel.json) pre-configures SPA routing (`/(.*) -> /index.html`), build command, output directory, and security headers. Configure Vercel (`https://pdfgpt-ai-eight.vercel.app`) as follows:

| Setting | Exact Value |
| --- | --- |
| **Root Directory** | `pvpsithack3` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Install Command** | `npm ci` (or `npm install`) |

### Frontend Environment Variables (Vercel)

| Variable | Required? | Exact Production Value |
| --- | --- | --- |
| `VITE_API_BASE_URL` | **Yes** | `https://pdfgpt-zcdq.onrender.com/api` |

> [!IMPORTANT]
> After updating `VITE_API_BASE_URL` in Vercel, trigger a **Redeploy** so Vite bakes the updated URL into the static bundle. Never add `GROQ_API_KEY`, `JWT_SECRET_KEY`, or `SMTP_PASS` to Vercel `VITE_*` variables.

---

## 4. Persistent Storage Backup & Restore (`/var/data` on Paid Render Plans)

PDFGPT stores user accounts, notebooks, quizzes, flashcards, and chunks in `${DATA_DIR}/workshopnotes.db` (SQLite WAL mode) and stores raw uploaded files + FAISS under `${DATA_DIR}/{uploads,faiss}`.

### Trigger Online SQLite Snapshot via API
Authenticated users/admins can trigger a WAL-consistent `sqlite3.Connection.backup()` snapshot into `${DATA_DIR}/backups/`:
```bash
curl -X POST https://pdfgpt-zcdq.onrender.com/api/system/backup \
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>"
```

### Full Render Shell Backup & Restore (Paid Persistent Disk)
From the Render service **Shell** tab:
```bash
# Create an atomic backup archive of SQLite DB + uploads + vector stores
sqlite3 /var/data/workshopnotes.db ".backup '/var/data/backups/manual_$(date +%Y%m%d_%H%M%S).db'"
tar -czf /tmp/pdfgpt_var_data_$(date +%Y%m%d).tar.gz -C /var/data workshopnotes.db uploads faiss

# Restore safely (stop web traffic or replace before restart)
tar -xzf /tmp/pdfgpt_var_data_YYYYMMDD.tar.gz -C /var/data
```

---

## 5. Secure Forgot-Password SMTP Configuration

Password reset (`/api/auth/forgot-password` and `/api/auth/reset-password`) uses cryptographically random 32-byte URL-safe tokens hashed with SHA-256 (`password_reset_tokens.token_hash`), 30-minute expiry, single-use enforcement (`used_at`), generic non-enumerating responses, and `token_version` (`tv` JWT claim) invalidation of all existing login tokens upon reset.

To enable outbound email delivery in production:
1. Provision an authenticated transactional SMTP provider (e.g., **Resend**, **Postmark**, **SendGrid**, or **Brevo**).
2. Set `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURITY=starttls`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in **Render -> Environment**.
3. Set `APP_PUBLIC_ORIGIN` in Render to `https://pdfgpt-ai-eight.vercel.app` so reset links resolve to `https://pdfgpt-ai-eight.vercel.app/?reset_token=...`.

**Current credential status:** `.env` in this local workspace has **no** `SMTP_*` credentials configured; external email delivery will remain inactive until you populate those variables on Render.

---

## 6. Scalability Profile & Bottlenecks

- **Full-Profile Benchmark (1 worker, PyTorch `BAAI/bge-small-en-v1.5`, simulated chat fallback; details in [audit/PERFORMANCE_AND_RAG_BENCHMARK.md](audit/PERFORMANCE_AND_RAG_BENCHMARK.md)):**
  - **Peak App Throughput (`concurrency=25`):** `132.33 RPS`, `0.0%` errors, P50 `35.04 ms`, API P95 `76.66 ms`.
  - **Burst Tolerance (`concurrency=100`):** `54.95 RPS`, `360/360` HTTP `200` (`0.0%` errors), P95 `4467.78 ms`, followed by `136/136` (`0.0%` errors) spike recovery.
  - **Measured Live Groq Latency:** Mean TTFT `2248.6 ms`, mean total completion `2813.7 ms`.
- **Lite-Profile RSS Benchmark (`MEMORY_PROFILE=lite`, ONNX INT8 `Xenova/bge-small-en-v1.5`, 1 Uvicorn worker, real TXT + PDF + CSV indexing + RAG retrieval + quiz/flashcards/chat):**
  - **Boot RSS:** `94.6 MB`
  - **Post-Indexing RSS:** `211.4 MB`
  - **Peak RSS:** **`212.4 MB`** (comfortably under the `< 400 MB` target on Render Free `512 MB`).
- **Bottlenecks & Mitigation:**
  1. **FAISS Per-Process Lock (`FAISSVectorStore`):** Keep `WEB_CONCURRENCY=1` and `INGESTION_CONCURRENCY=1` while using file-backed FAISS + SQLite.
  2. **PDF Ingestion & Embedding CPU (`0.1 CPU` on Render Free):** Batch embeddings (`EMBEDDING_BATCH_SIZE=4`) and limit `pdfplumber` table extraction to first `15` pages in lite mode; large scanned/tabular PDFs ingest more slowly on `0.1 CPU`.
  3. **OCR (`pytesseract`):** Native Python buildpack on Render does not install the `tesseract-ocr` OS binary by default and OCR is disabled in `lite` mode (`OCR_ENABLED=false`).

---

## 7. Deployment Troubleshooting & Rollback

### Common Issues & Fixes
- **Render 512 MB OOM / Ingestion Stuck at `40%`:** Confirm Render Build Command uses `pip install -r requirements-lite.txt` (not `requirements.txt` with PyTorch/ChromaDB) and Render Environment sets `MEMORY_PROFILE=lite`, `LOW_MEMORY_MODE=true`, `EMBEDDING_BACKEND=onnx`, and `CHROMA_ENABLED=false`.
- **CORS blocked in browser:** Verify `CORS_ORIGINS` on Render equals `https://pdfgpt-ai-eight.vercel.app` (case-sensitive, no trailing slash mismatch). Check `GET https://pdfgpt-zcdq.onrender.com/api/health`.
- **Frontend calls `/api/...` on Vercel domain (`404`):** `VITE_API_BASE_URL` was missing when Vercel built `dist`. Set `VITE_API_BASE_URL=https://pdfgpt-zcdq.onrender.com/api` in Vercel and redeploy.
- **Cold-start delay on Render Free:** Render Free spins down idle services after inactivity; first request after idle takes `~20–50s` to wake and download/cache ONNX weights on ephemeral disk.
- **Sessions lost after Render deploy:** Ensure `JWT_SECRET_KEY` is explicitly configured in Render Environment (not left unset).

### Rollback Instructions
- **Vercel Frontend Rollback:** Open **Vercel Dashboard -> Deployments**, select the last known healthy deployment, click **... -> Instant Rollback** (takes effect in seconds).
- **Render Backend Rollback:** Open **Render Dashboard -> Events / Deploys**, select the prior passing commit deploy and click **Rollback to this deploy** (note: additive schema migrations `v1`–`v3` are backward-compatible).

### Remaining Blockers (Require User Action / Credentials)
1. **Git push to `https://github.com/SaiSubhash-07/PDFGPT`** (not pushed automatically per safety rules — push when ready for Render & Vercel auto-deploy).
2. **Verify Render Dashboard Build Command & Env Vars** match `requirements-lite.txt` + `MEMORY_PROFILE=lite` + `CORS_ORIGINS=https://pdfgpt-ai-eight.vercel.app`.
3. **Production SMTP credentials (`SMTP_*`)** if live Forgot Password emails are desired.
4. **Data durability trade-off:** Render Free wipes ephemeral container disk on restarts; upgrade to paid Render + `/var/data` disk if you need permanent cloud persistence across redeploys.
