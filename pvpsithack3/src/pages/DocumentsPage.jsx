import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { apiRequest, createSequentialPoller, subscribeNetworkRecovery } from '../api/client';
import { EmptyState, SkeletonCard } from '../components/common/SkeletonLoader';
import { DocumentViewerModal } from '../components/viewer/DocumentViewerModal';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput, GlassSelect, LiquidGlassSurface } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

const EXT_ACCENT = {
  '.pdf': '#D95732',
  '.md': '#B84929',
  '.txt': '#171714',
  '.docx': '#D95732',
  '.pptx': '#B84929',
  '.csv': '#3E7B5E',
};

export function DocumentsPage() {
  const { docId: paramDocId } = useParams();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [uploadSubject, setUploadSubject] = useState('Machine Learning Workshop');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState(null);
  const [viewerDoc, setViewerDoc] = useState(null);
  const activeLoadControllerRef = useRef(null);
  const requestSeqRef = useRef(0);

  const loadDocuments = useCallback(async ({ signal: externalSignal } = {}) => {
    if (activeLoadControllerRef.current) {
      activeLoadControllerRef.current.abort();
    }
    const localController = new AbortController();
    activeLoadControllerRef.current = localController;
    const reqId = ++requestSeqRef.current;

    const onExternalAbort = () => localController.abort(externalSignal?.reason);
    if (externalSignal) {
      if (externalSignal.aborted) {
        localController.abort(externalSignal.reason);
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (subjectFilter) qs.set('subject', subjectFilter);
      const data = await apiRequest(`/documents?${qs.toString()}`, {
        signal: localController.signal,
      });
      if (reqId !== requestSeqRef.current) return true;
      setDocuments(data.items || []);
      // Clear stale network connection errors once connectivity recovers without clearing upload/doc notices
      setBanner((prev) => (prev?.isConnectionError ? null : prev));
      return true;
    } catch (err) {
      if (err?.name === 'AbortError' || err?.category === 'ABORTED') {
        return true;
      }
      if (reqId === requestSeqRef.current) {
        setBanner({
          type: 'error',
          text: err.message,
          isConnectionError: Boolean(err?.isNetworkError || err?.status === 0 || err?.status >= 500),
        });
      }
      return false;
    } finally {
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      if (activeLoadControllerRef.current === localController) {
        activeLoadControllerRef.current = null;
      }
      setLoading(false);
    }
  }, [search, subjectFilter]);

  useEffect(() => {
    loadDocuments();
    return () => {
      if (activeLoadControllerRef.current) {
        activeLoadControllerRef.current.abort();
      }
    };
  }, [loadDocuments]);

  useEffect(() => {
    const hasPending = documents.some((d) => d.status === 'queued' || d.status === 'processing');
    if (!hasPending) {
      return subscribeNetworkRecovery({
        onRecover: () => {
          void loadDocuments();
        },
      });
    }
    const poller = createSequentialPoller({
      task: (signal) => loadDocuments({ signal }),
      intervalMs: 2500,
      maxBackoffMs: 15000,
      runImmediately: false,
    });
    return () => poller.stop();
  }, [documents, loadDocuments]);

  useEffect(() => {
    if (paramDocId) {
      const pageNum = Number(searchParams.get('page') || 1);
      setViewerDoc({ id: paramDocId, page: pageNum });
    }
  }, [paramDocId, searchParams]);

  const handleFilesUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const maxBytes = 25 * 1024 * 1024;
    const emptyFile = files.find((f) => Number(f.size) === 0);
    if (emptyFile) {
      setBanner({
        type: 'error',
        text: `Selected file '${emptyFile.name}' is empty or unreadable on this device. Save a local copy and retry.`,
        isConnectionError: false,
      });
      return;
    }
    const oversizedFile = files.find((f) => Number(f.size) > maxBytes);
    if (oversizedFile) {
      setBanner({
        type: 'error',
        text: `'${oversizedFile.name}' exceeds the 25 MB upload limit.`,
        isConnectionError: false,
      });
      return;
    }

    setUploading(true);
    setBanner(null);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('files', f));
      formData.append('subject', uploadSubject || 'General Workshop');

      const res = await apiRequest('/documents/upload', {
        method: 'POST',
        body: formData,
        timeoutMs: 180000,
      });

      const dupCount = res.duplicates?.length || 0;
      const upCount = res.uploaded?.length || 0;
      if (dupCount && !upCount) {
        setBanner({ type: 'warning', text: `Skipped ${dupCount} duplicate file(s) already indexed.` });
      } else {
        setBanner({
          type: 'success',
          text: `Queued ${upCount} document(s) for indexing.${dupCount ? ` (${dupCount} duplicate skipped)` : ''}`,
        });
      }
      await loadDocuments();
    } catch (err) {
      const isConnErr = Boolean(err?.isNetworkError || err?.status === 0 || err?.status === 504);
      if (isConnErr) {
        // Reconcile server state instead of blindly retrying a non-idempotent POST upload
        await loadDocuments().catch(() => {});
      }
      setBanner({ type: 'error', text: err.message, isConnectionError: isConnErr });
    } finally {
      setUploading(false);
    }
  };

  const handleRetry = async (id) => {
    try {
      setBanner(null);
      await apiRequest(`/documents/${id}/retry`, { method: 'POST' });
      await loadDocuments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Retry failed.' });
    }
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete '${title}' and remove its embeddings from the FAISS vector index?`)) return;
    try {
      await apiRequest(`/documents/${id}`, { method: 'DELETE' });
      await loadDocuments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Delete failed.' });
    }
  };

  const subjects = [...new Set(documents.map((d) => d.subject).filter(Boolean))];

  return (
    <div className="space-y-6">
      <StudioHero
        badge="Knowledge Indexing Engine"
        title="Document Library"
        description="Upload PDF, DOCX, PPTX, Markdown, or TXT/CSV handouts with single-pass FAISS + BM25 hybrid indexing and page-level citations."
        illustration="documents"
        compact={documents.length > 0}
      />

      {/* Optical Glass Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFilesUpload(e.dataTransfer.files);
        }}
        className={`bg-[var(--surface-card)] shadow-[var(--shadow-liquid-2)] border-2 border-dashed rounded-2xl p-5 sm:p-6 transition-all ${
          dragActive ? 'border-[#D95732] bg-[#E8D8CA]/45 scale-[1.005]' : 'border-[var(--border-neutral)]'
        }`}
      >
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-base text-[var(--ink)]">
              Drag & drop workshop handouts here
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Supports multiple files up to 25 MB each (.pdf, .docx, .pptx, .md, .txt, .csv, .png, .jpg)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <GlassInput
              type="text"
              value={uploadSubject}
              onChange={(e) => setUploadSubject(e.target.value)}
              placeholder="Subject / Workshop tag"
              className="md:w-60"
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
              onChange={(e) => {
                handleFilesUpload(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
            <LiquidWaveButton
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              icon={uploading ? Loader2 : UploadCloud}
            >
              {uploading ? 'Uploading...' : 'Upload'}
            </LiquidWaveButton>
          </div>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between ${
            banner.type === 'error'
              ? 'bg-rose-500/12 border-rose-500/40 text-rose-700 dark:text-rose-300'
              : banner.type === 'warning'
              ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732]/45 text-[var(--ink)]'
              : 'bg-[#3E7B5E]/15 border-[#3E7B5E]/35 text-[var(--ink)]'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline ml-3 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Subject Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px] max-w-sm">
          <GlassInput
            icon={Search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter documents..."
          />
        </div>
        <GlassSelect value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
          <option value="">All Subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </GlassSelect>
      </div>

      {/* Glass Document Cards Grid */}
      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Your knowledge library is empty"
          description="Upload workshop notes, lecture PDFs, or Markdown files above to build your private vector indexes."
        />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {documents.map((doc) => {
            const job = doc.job;
            const isWorking = doc.status === 'queued' || doc.status === 'processing';
            const badgeColor = EXT_ACCENT[doc.file_ext] || '#D95732';
            return (
              <LiquidGlassSurface key={doc.id} variant="clear" tilt rippleOnClick className="p-5 rounded-2xl flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-[11px] font-mono font-bold text-white shrink-0 shadow-xs"
                        style={{ backgroundColor: badgeColor }}
                      >
                        {doc.file_ext.replace('.', '').toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-sm text-[var(--ink)] truncate" title={doc.title}>
                          {doc.title}
                        </h3>
                        <div className="text-[11px] text-[var(--ink-secondary)] truncate">{doc.subject}</div>
                      </div>
                    </div>

                    {doc.status === 'ready' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#3E7B5E]/15 text-[#3E7B5E] dark:text-emerald-300 text-[11px] font-semibold shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Ready
                      </span>
                    ) : doc.status === 'failed' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[11px] font-semibold shrink-0">
                        <AlertCircle className="w-3 h-3" /> Failed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8D8CA] dark:bg-[#2D2923] text-[#B84929] dark:text-[#E8D8CA] text-[11px] font-semibold shrink-0 tabular-nums">
                        <Loader2 className="w-3 h-3 animate-spin" /> {job?.progress_pct || 10}%
                      </span>
                    )}
                  </div>

                  {isWorking && job && (
                    <div className="space-y-1 pt-1">
                      <div className="liquid-progress-groove">
                        <div className="liquid-progress-fill" style={{ width: `${job.progress_pct}%` }} />
                      </div>
                      <p className="text-[11px] text-[#D95732]">{job.message}</p>
                    </div>
                  )}

                  {doc.error_message && (
                    <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 p-2 rounded-lg border border-rose-500/20">
                      {doc.error_message}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className="p-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)]">
                      <div className="text-xs font-bold tabular-nums text-[var(--ink)]">{doc.page_count}</div>
                      <div className="text-[10px] text-[var(--ink-secondary)]">Pages</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)]">
                      <div className="text-xs font-bold tabular-nums text-[var(--ink)]">{doc.word_count}</div>
                      <div className="text-[10px] text-[var(--ink-secondary)]">Words</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)]">
                      <div className="text-xs font-bold tabular-nums text-[var(--ink)]">{doc.chunk_count}</div>
                      <div className="text-[10px] text-[var(--ink-secondary)]">Chunks</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-neutral)]">
                  <button
                    type="button"
                    disabled={doc.status !== 'ready'}
                    onClick={() => setViewerDoc({ id: doc.id, page: 1 })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] cursor-pointer disabled:opacity-40"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#D95732]" /> Open Source Viewer
                  </button>
                  {doc.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => handleRetry(doc.id)}
                      className="p-2 rounded-xl bg-[#E8D8CA] dark:bg-[#2D2923] text-[#B84929] dark:text-[#E8D8CA] cursor-pointer"
                      title="Retry Ingestion"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.id, doc.title)}
                    className="p-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[var(--ink-secondary)] hover:text-rose-600 cursor-pointer"
                    title="Delete Document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </LiquidGlassSurface>
            );
          })}
        </div>
      )}

      {viewerDoc && (
        <DocumentViewerModal
          documentId={viewerDoc.id}
          initialPage={viewerDoc.page}
          highlightSnippet={viewerDoc.snippet}
          onClose={() => setViewerDoc(null)}
        />
      )}
    </div>
  );
}
