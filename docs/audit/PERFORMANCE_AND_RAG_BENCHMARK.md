# PDFGPT — Performance, Load & RAG Evaluation Report

## 1. Benchmark Environment

- **Hardware / Runtime:** `12` logical CPU cores, `win32`, Python `3.12.10`, `1` Uvicorn worker (`--log-level warning`), `HF_HUB_OFFLINE=1`
- **Vector Stack:** `BAAI/bge-small-en-v1.5` (384-d) + FAISS (`IndexFlatIP`) + ChromaDB + `BM25Okapi` (RRF `k=60`)
- **Dataset:** Isolated temp directory (`sqlite:///load.db`), 10 concurrent simulated user accounts (`sample_docs/` workshop corpus)
- **Workload Mix (`load_matrix.csv`):** 30% `/api/chat/stream` (simulated fallback `GROQ_API_KEY=""`), 15% `/api/documents/search`, 15% `/api/quizzes`, 10% `/api/flashcards`, 10% `/api/notebooks`, 10% `/api/analytics/overview`, 5% `/api/documents`, 5% `/api/health`. *(Live Groq inference measured separately in §3.)*

---

## 2. Multi-User Concurrency & Spike Recovery Results

> Measured **after** the SQLite `QueuePool(pool_size=40, max_overflow=80)` remediation (`audit_load_results.json`).

| Concurrency | Duration (s) | Requests | Peak Active | RPS | Error % | Avg (ms) | P50 (ms) | P95 (ms) | P99 (ms) | API P95 (ms) | AI Stream P95 (ms) | Process RSS (MB) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **1** | 5.05 | 47 | 1 | 9.30 | 0.0% | 19.75 | 16.01 | 37.95 | 57.61 | 21.20 | 53.28 | 717.4 |
| **5** | 5.07 | 228 | 5 | 44.97 | 0.0% | 26.42 | 21.15 | 68.64 | 86.47 | 24.79 | 85.04 | 719.5 |
| **10** | 5.16 | 429 | 10 | 83.08 | 0.0% | 38.95 | 23.34 | 126.69 | 238.20 | 34.38 | 224.53 | 722.3 |
| **25** | 5.47 | 724 | 25 | **132.33** | 0.0% | 103.88 | 35.04 | 319.65 | 1383.96 | 76.66 | 1092.61 | 734.0 |
| **50** | 6.08 | 689 | 50 | 113.36 | 0.0% | 313.06 | 60.42 | 1685.10 | 5135.09 | 158.17 | 3206.37 | 751.2 |
| **100** | 6.55 | 360 | 100 | 54.95 | **0.0%** | 1521.40 | 1133.53 | 4467.78 | 6027.51 | 402.74 | 4468.09 | 769.1 |
| **Recovery (5)** | 4.10 | 136 | 5 | 33.18 | **0.0%** | 67.24 | 61.18 | 140.30 | 152.88 | 94.85 | 149.66 | 769.6 |

### Memory Profile (Parent + Child Win32 WorkingSet Sum)
- **Server Startup Baseline (before model load):** `123.9 MB`
- **Post-Indexing Baseline (`BAAI/bge-small-en-v1.5` + PyTorch + FAISS + ChromaDB):** `715.4 MB`
- **Final RSS after `concurrency=100` & Spike Recovery:** `769.6 MB` (+54.2 MB total delta across 2,613 requests, stabilizing cleanly without unbounded leak)

### Before vs. After Pool Remediation Comparison
- **Pre-fix (`QueuePool` default size 5 + overflow 10):** `74.34%` request timeouts (`84/113`) at `concurrency=100`, followed by `2` HTTP `500`s (`QueuePool TimeoutError`) in spike recovery.
- **Post-fix (`pool_size=40, max_overflow=80`):** **`0.0%` errors** across `360/360` requests at `concurrency=100` and **`0.0%` errors** across `136/136` recovery requests.

---

## 3. Live Groq Inference Probe

Executed cleanly against live `:8000` with configured Groq API credentials (3 RAG-grounded `/api/chat/stream` queries over `01_RAG_Architecture_Workshop.md`):
- **Completed:** `3 / 3` (`0` errors)
- **Mean TTFT (Time to First Token):** `2248.6 ms` (individual: `2187.2 ms`, `2926.0 ms`, `1632.5 ms`)
- **Mean Total Stream Latency:** `2813.7 ms` (max: `3565.6 ms`)

---

## 4. Hybrid RAG Retrieval Quality & Guardrails

Verified post-fix against live `:8000` once all 3 corpus documents reached `"ready"` status:
- **Evaluation Set:** `10` ground-truth domain questions across `01_RAG_Architecture_Workshop.md`, `02_Algorithms_and_Trees_Notes.md`, and `03_Model_Benchmarks.csv`
- **Precision@1:** **`1.0` (`10 / 10`)**
- **Recall@5:** **`1.0` (`10 / 10`)**
- **MRR:** **`1.0`**
- **Retrieval Latency:** Mean `17.95 ms`, P95 `62.45 ms`
- **Strict `Notes-Only` Abstention:** Out-of-domain trivia (`"1922 Nobel Prize winner in Literature recipe for sourdough bread"`) cleanly abstained with `insufficient_evidence` (`abstained: True`).
- **Prompt Injection Defense:** Embedded system override attempt cleanly intercepted (`inj_blocked: True`).
