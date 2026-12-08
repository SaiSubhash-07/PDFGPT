# PDFGPT — Complete Production Deployment Guide

Architecture:
- **Source Control:** GitHub
- **Frontend:** Vercel (`pvpsithack3/` — React 19 + Vite)
- **Backend:** Render (`backend/` — Python `3.12.10` + FastAPI + Gunicorn/Uvicorn + SQLite + FAISS + ChromaDB + BM25)
- **LLM Inference:** Groq Cloud (`openai/gpt-oss-120b` / `openai/gpt-oss-20b` / failover)
- **Embeddings:** Hugging Face `BAAI/bge-small-en-v1.5` (384-d)

---

## 1. Repository & GitHub Upload Commands

> [!CAUTION]
> Before initializing Git, confirm you are inside **`C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai`** (an unrelated `.git` directory exists in the parent home directory `C:\Users\Anu Pinnamaneni`). Initializing inside `pdfchatbotai/` ensures only PDFGPT project files are tracked and pushed.

```powershell
cd "C:\Users\Anu Pinnamaneni\Downloads\pdfchatbotai"

# Initialize a dedicated repository inside the project folder
git init
git branch -M main

# Stage project files (.gitignore excludes backend/.env, backend/data/, node_modules/, .venv/, dist/)
git add .

# Mandatory safety check: verify NO secrets (.env) or student data (backend/data/*.db) are staged
git status

git commit -m "chore: prepare PDFGPT for production deployment (Render + Vercel)"
git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/pdfgpt.git
git push -u origin main
```

---

## 2. Render Backend Deployment Settings

You can deploy via the root Blueprint file [`render.yaml`](../render.yaml) (`New + -> Blueprint`) or configure a **Web Service** manually with these exact values:

| Setting | Exact Value |
| --- | --- |
| **Root Directory** | `backend` |
| **Runtime** | `Python 3` (`3.12.10` via `backend/.python-version` or `PYTHON_VERSION=3.12.10`) |
| **Build Command** | `pip install --upgrade pip && pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt` |
| **Start Command** | `gunicorn -c gunicorn_conf.py app.main:app` |
| **Health Check Path** | `/api/health` |
| **Worker Count** | `WEB_CONCURRENCY=1` *(enforced by `gunicorn_conf.py`)* |
| **Persistent Disk** | Mount path `/var/data` (`5 GB` minimum recommended) |

### Render Instance Sizing & Persistent Disk Warning

> [!WARNING]
> **Render Free web services do NOT support persistent disks.** If you deploy on the Free tier, SQLite (`workshopnotes.db`), uploaded PDFs, FAISS indexes, ChromaDB collections, and user accounts are **wiped on every redeploy, spin-down, or container restart**. Use a paid Render tier with a persistent disk mounted at `/var/data`.

- **Recommended Plan:** **Render Standard (`2 GB RAM`, `1 vCPU`)**.
- **Why `512 MB` Starter is insufficient:** Measured backend process RSS reaches `123.9 MB` at boot -> **`715.4 MB`** immediately after loading `BAAI/bge-small-en-v1.5` + PyTorch + FAISS + ChromaDB -> **`769.6 MB`** under 100-concurrency bursts. A `512 MB` container will OOM crash on first document indexing or RAG query.

### Backend Environment Variables (Render)

| Variable | Required? | Example / Production Value | Notes |
| --- | --- | --- | --- |
| `PYTHON_VERSION` | Recommended | `3.12.10` | Matches tested runtime |
| `APP_ENV` | Yes | `production` | Enables production safety warnings |
| `WEB_CONCURRENCY` | Yes | `1` | Prevents duplicate `~750 MB` RAM & FAISS file lock races |
| `DATA_DIR` | Yes | `/var/data` | Auto-derives `workshopnotes.db`, `uploads`, `faiss`, `chroma`, `backups` onto persistent disk |
| `HF_HOME` | Recommended | `/var/data/hf_cache` | Caches Hugging Face `BAAI/bge-small-en-v1.5` across restarts |
| `CORS_ORIGINS` | Yes | `https://your-app.vercel.app` | Comma-separated explicit trusted origins (trailing `/` stripped automatically) |
| `APP_PUBLIC_ORIGIN` | Yes | `https://your-app.vercel.app` | Base origin used in password-reset email links |
| `JWT_SECRET_KEY` | Yes | *(64+ char random secret)* | Must remain constant across restarts or user sessions invalidate |
| `GROQ_API_KEY` | Yes | `gsk_...` | Groq Cloud inference secret (never expose to frontend) |
| `GROQ_PRIMARY_MODEL` | Optional | `openai/gpt-oss-120b` | Primary model displayed on Settings |
| `GROQ_FAST_MODEL` | Optional | `openai/gpt-oss-20b` | Fast model for quick answers/routing |
| `EMBEDDING_MODEL` | Optional | `BAAI/bge-small-en-v1.5` | 384-d CPU semantic embedding model |
| `RERANKER_ENABLED` | Optional | `false` | Leave `false` unless allocating extra RAM & latency budget |
| `RATE_LIMIT_DEFAULT` | Optional | `240/minute` | SlowAPI global rate limit (`X-Forwarded-For` enabled in `gunicorn_conf.py`) |
| `RATE_LIMIT_AUTH` | Optional | `25/minute` | SlowAPI login/register/forgot-password rate limit |
| `SMTP_HOST` | Optional | `smtp.resend.com` / `smtp.gmail.com` | Required for live Forgot Password email delivery |
| `SMTP_PORT` | Optional | `587` | `587` (`starttls`) or `465` (`ssl`) |
| `SMTP_USER` | Optional | `<smtp-username>` | SMTP login user |
| `SMTP_PASS` | Optional | `<app-password-or-api-key>` | SMTP password / provider API key |
| `SMTP_FROM` | Optional | `PDFGPT <noreply@yourdomain.com>` | Verified sender address |
| `SMTP_SECURITY` | Optional | `starttls` | `starttls`, `ssl`, or `none` |

---

## 3. Vercel Frontend Deployment Settings

[`pvpsithack3/vercel.json`](../pvpsithack3/vercel.json) pre-configures SPA routing (`/(.*) -> /index.html`), build command, output directory, and security headers. Configure the Vercel project as follows:

| Setting | Exact Value |
| --- | --- |
| **Root Directory** | `pvpsithack3` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Install Command** | `npm ci` (or `npm install`) |

### Frontend Environment Variables (Vercel)

| Variable | Required? | Example Value |
| --- | --- | --- |
| `VITE_API_BASE_URL` | **Yes** | `https://your-pdfgpt-backend.onrender.com/api` |

> [!IMPORTANT]
> After updating `VITE_API_BASE_URL` in Vercel, trigger a **Redeploy** so Vite bakes the updated URL into the static bundle. Never add `GROQ_API_KEY`, `JWT_SECRET_KEY`, or `SMTP_PASS` to Vercel `VITE_*` variables.

---

## 4. Persistent Storage Backup & Restore (`/var/data`)

PDFGPT stores user accounts, notebooks, quizzes, flashcards, and chunks in `/var/data/workshopnotes.db` (SQLite WAL mode) and stores raw uploaded files + FAISS + ChromaDB under `/var/data/{uploads,faiss,chroma}`.

### Trigger Online SQLite Snapshot via API
Authenticated users/admins can trigger a WAL-consistent `sqlite3.Connection.backup()` snapshot into `/var/data/backups/`:
```bash
curl -X POST https://your-pdfgpt-backend.onrender.com/api/system/backup \
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>"
```

### Full Render Shell Backup & Restore
From the Render service **Shell** tab:
```bash
# Create an atomic backup archive of SQLite DB + uploads + vector stores
sqlite3 /var/data/workshopnotes.db ".backup '/var/data/backups/manual_$(date +%Y%m%d_%H%M%S).db'"
tar -czf /tmp/pdfgpt_var_data_$(date +%Y%m%d).tar.gz -C /var/data workshopnotes.db uploads faiss chroma

# Restore safely (stop web traffic or replace before restart)
tar -xzf /tmp/pdfgpt_var_data_YYYYMMDD.tar.gz -C /var/data
```

---

## 5. Secure Forgot-Password SMTP Configuration

Password reset (`/api/auth/forgot-password` and `/api/auth/reset-password`) uses cryptographically random 32-byte URL-safe tokens hashed with SHA-256 (`password_reset_tokens.token_hash`), 30-minute expiry, single-use enforcement (`used_at`), generic non-enumerating responses, and `token_version` (`tv` JWT claim) invalidation of all existing login tokens upon reset.

To enable outbound email delivery in production:
1. Provision an authenticated transactional SMTP provider (e.g., **Resend**, **Postmark**, **SendGrid**, or **Brevo**).
2. Set `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURITY=starttls`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in **Render -> Environment**.
3. Set `APP_PUBLIC_ORIGIN` in Render to your exact HTTPS Vercel URL (`https://your-app.vercel.app`) so reset links resolve to `https://your-app.vercel.app/?reset_token=...`.

**Current credential status:** `.env` in this local workspace has **no** `SMTP_*` credentials configured; external email delivery will remain inactive until you populate those variables on Render.

---

## 6. Scalability Profile & Bottlenecks

Benchmark measurements recorded on isolated 12-logical-core host (`1` Uvicorn worker, `BAAI/bge-small-en-v1.5`, simulated chat fallback so app limits are isolated from Groq external rate limits; details in [audit/PERFORMANCE_AND_RAG_BENCHMARK.md](audit/PERFORMANCE_AND_RAG_BENCHMARK.md)):

- **Peak App Throughput (`concurrency=25`):** **`132.33 RPS`**, `0.0%` errors, P50 `35.04 ms`, P95 `319.65 ms`, API P95 `76.66 ms`.
- **Burst Tolerance (`concurrency=100`):** **`54.95 RPS`**, **`360/360` HTTP `200` (`0.0%` errors)**, P95 `4467.78 ms`, followed by `136/136` (`0.0%` errors) spike recovery.
- **Measured Live Groq Latency:** Mean TTFT `2248.6 ms`, mean total completion `2813.7 ms` (governed by Groq Cloud API RPM/TPM quotas and response length).
- **Bottlenecks & Mitigation:**
  1. **Memory (~715–770 MB):** `sentence-transformers` + PyTorch CPU + FAISS + ChromaDB require `>= 2 GB RAM` (Render Standard).
  2. **FAISS Per-Process Lock (`FAISSVectorStore`):** Keep `WEB_CONCURRENCY=1` while using file-backed FAISS + SQLite.
  3. **PDF Ingestion & Embedding CPU:** Batch-uploading large multi-PDF sets runs synchronously inside background tasks; keep `MAX_UPLOAD_MB=25` and scale to a background worker queue + PostgreSQL/pgvector when exceeding single-node concurrency.
  4. **OCR (`pytesseract`):** Native Python buildpack on Render does not install the `tesseract-ocr` OS binary by default; scanned-image OCR requires either `Dockerfile` deployment (already configured with `tesseract-ocr` in `backend/Dockerfile`) or text-based PDFs.

---

## 7. Deployment Troubleshooting & Rollback

### Common Issues & Fixes
- **CORS blocked in browser:** Verify `CORS_ORIGINS` on Render matches the browser URL origin (`https://your-app.vercel.app`, case-sensitive, comma-separated, no wildcard needed). Check `GET https://<render-url>/api/health`.
- **Frontend calls `/api/...` on Vercel domain (`404`):** `VITE_API_BASE_URL` was missing when Vercel built `dist`. Set `VITE_API_BASE_URL=https://<render-url>/api` in Vercel and redeploy.
- **502 / Out-of-Memory on Render Starter (512 MB):** Upgrade Render service plan to **Standard (`2 GB`)** so `BAAI/bge-small-en-v1.5` fits comfortably in RAM.
- **Slow first request (~20–30s) after restart:** Hugging Face model download + cold weight load; setting `HF_HOME=/var/data/hf_cache` eliminates hub re-downloads across deploys.
- **Sessions lost after Render deploy:** Ensure `JWT_SECRET_KEY` is explicitly configured in Render Environment (not left unset).

### Rollback Instructions
- **Vercel Frontend Rollback:** Open **Vercel Dashboard -> Deployments**, select the last known healthy deployment, click **... -> Instant Rollback** (takes effect in seconds).
- **Render Backend Rollback:** Open **Render Dashboard -> Events / Deploys**, select the prior passing commit deploy and click **Rollback to this deploy** (note: additive schema migrations `v1`–`v3` are backward-compatible; restore `/var/data/workshopnotes.db` from `/var/data/backups/` only if reverting across a destructive schema change).

### Remaining Blockers (Require User Action / Credentials)
1. **GitHub remote creation & push** (no GitHub credentials stored in workspace).
2. **Render paid account + `5 GB` `/var/data` disk provisioning** (`Standard 2 GB` instance required for ~770 MB RAM + persistent storage).
3. **Vercel project import** with `Root Directory = pvpsithack3` and `VITE_API_BASE_URL` pointing to the deployed Render URL.
4. **Production SMTP credentials (`SMTP_*`)** for live Forgot Password email delivery.
5. **Existing local `backend/data/workshopnotes.db` migration:** If you have existing local student records in `backend/data/`, copy `workshopnotes.db` + `uploads/` + `faiss/` + `chroma/` onto Render `/var/data/` via Render Shell/SSH after creating the disk.
