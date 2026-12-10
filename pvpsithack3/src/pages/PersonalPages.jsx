import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Database, Eye, History, Layers, Save, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { EmptyState } from '../components/common/SkeletonLoader';
import { DocumentViewerModal } from '../components/viewer/DocumentViewerModal';
import { DepthSurface, MotionPreferences } from '../components/spatial/SpatialPrimitives';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput, GlassSelect } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

export function BookmarksPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [flashcardItems, setFlashcardItems] = useState([]);
  const [viewer, setViewer] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const load = useCallback(async () => {
    setErrorMsg('');
    try {
      const [docRes, fcRes] = await Promise.all([
        apiRequest('/bookmarks'),
        apiRequest('/flashcards?bookmarked_only=true'),
      ]);
      setItems(docRes.items || []);
      setFlashcardItems(fcRes.items || []);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to load saved bookmarks.');
    }
  }, []);

  useEffect(() => {
    void load();
    const onChanged = () => void load();
    window.addEventListener('pdfgpt:bookmarks-changed', onChanged);
    return () => window.removeEventListener('pdfgpt:bookmarks-changed', onChanged);
  }, [load]);

  const handleDeleteDocumentBookmark = async (id) => {
    setErrorMsg('');
    try {
      await apiRequest(`/bookmarks/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((b) => b.id !== id));
      window.dispatchEvent(new CustomEvent('pdfgpt:bookmarks-changed', { detail: { removedBookmarkId: id } }));
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to delete document bookmark.');
    }
  };

  const handleDeleteFlashcardBookmark = async (cardId) => {
    setErrorMsg('');
    try {
      await apiRequest(`/flashcards/${cardId}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_bookmarked: false }),
      });
      setFlashcardItems((prev) => prev.filter((c) => c.id !== cardId));
      window.dispatchEvent(
        new CustomEvent('pdfgpt:bookmarks-changed', { detail: { unbookmarkedFlashcardId: cardId } })
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to remove flashcard bookmark.');
    }
  };

  return (
    <div className="space-y-5">
      <StudioHero
        badge="Saved Page Excerpts & Flashcards"
        title="Saved Bookmarks"
        description="Jump directly back to important document pages, highlighted excerpts, and bookmarked flashcards."
        illustration="documents"
        compact
      />
      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="underline cursor-pointer">Dismiss</button>
        </div>
      )}
      {items.length === 0 && flashcardItems.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No bookmarks yet"
          description="Open any document in the viewer or click Bookmark on any flashcard to save key items here."
        />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((b) => (
            <DepthSurface key={b.id} level={2} className="p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="text-xs text-[#D95732] font-semibold tabular-nums">
                  {b.document_title} • Page {b.page_number}
                </div>
                <div className="font-semibold text-sm text-[var(--ink)]">{b.title}</div>
                {b.excerpt && <p className="text-xs text-[var(--ink-secondary)] line-clamp-3">{b.excerpt}</p>}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-neutral)]">
                <button
                  type="button"
                  onClick={() => setViewer({ id: b.document_id, page: b.page_number, snippet: b.excerpt })}
                  className="px-3 py-1.5 rounded-xl bg-[#E8D8CA]/75 dark:bg-[#2D2923] text-[#D95732] border border-[#D95732]/30 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Open Page
                </button>
                <button
                  type="button"
                  aria-label="Remove document bookmark"
                  onClick={() => handleDeleteDocumentBookmark(b.id)}
                  className="text-[var(--ink-secondary)] hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </DepthSurface>
          ))}
          {flashcardItems.map((fc) => (
            <DepthSurface key={`fc-${fc.id}`} level={2} className="p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="text-xs text-[#D95732] font-semibold tabular-nums">
                  Flashcard • {fc.deck_name}{fc.source_page ? ` • Page ${fc.source_page}` : ''}
                </div>
                <div className="font-semibold text-sm text-[var(--ink)]">{fc.front}</div>
                {fc.back && <p className="text-xs text-[var(--ink-secondary)] line-clamp-3">{fc.back}</p>}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-neutral)]">
                <button
                  type="button"
                  onClick={() => navigate('/flashcards')}
                  className="px-3 py-1.5 rounded-xl bg-[#E8D8CA]/75 dark:bg-[#2D2923] text-[#D95732] border border-[#D95732]/30 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" /> Open Flashcards
                </button>
                <button
                  type="button"
                  aria-label="Remove flashcard bookmark"
                  onClick={() => handleDeleteFlashcardBookmark(fc.id)}
                  className="text-[var(--ink-secondary)] hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </DepthSurface>
          ))}
        </div>
      )}
      {viewer && (
        <DocumentViewerModal
          documentId={viewer.id}
          initialPage={viewer.page}
          highlightSnippet={viewer.snippet}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
}

export function HistoryPage() {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    apiRequest('/history')
      .then((res) => setEvents(res.items || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <StudioHero
        badge="Activity Stream"
        title="Workspace Activity History"
        description="Chronological log of uploaded documents, AI conversations, and quiz attempts."
        illustration="notes"
        compact
      />
      {events.length === 0 ? (
        <EmptyState icon={History} title="No activity logged yet" description="Your uploads, chats, and quizzes will appear here." />
      ) : (
        <DepthSurface level={2} className="divide-y divide-[var(--border-neutral)]">
          {events.map((ev, i) => (
            <div key={`${ev.id}-${i}`} className="p-4 flex items-center justify-between gap-4">
              <div>
                <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-[#D95732]/15 text-[#D95732] font-semibold mr-2">
                  {ev.type}
                </span>
                <span className="text-sm font-semibold text-[var(--ink)]">{ev.title}</span>
                <div className="text-xs text-[var(--ink-secondary)] mt-1">{ev.detail}</div>
              </div>
              <span className="text-[11px] text-[var(--ink-secondary)] tabular-nums shrink-0">
                {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : ''}
              </span>
            </div>
          ))}
        </DepthSurface>
      )}
    </div>
  );
}

export function SettingsPage() {
  const { user, updateProfile, logout, health } = useAuth();
  const { theme, setTheme } = useTheme();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [level, setLevel] = useState(user?.knowledge_level || 'intermediate');
  const [dailyMins, setDailyMins] = useState(user?.daily_study_minutes || 45);
  const [savedMsg, setSavedMsg] = useState('');
  const [backupMsg, setBackupMsg] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    await updateProfile({
      full_name: fullName,
      knowledge_level: level,
      daily_study_minutes: Number(dailyMins),
    });
    setSavedMsg('Profile preferences updated.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const handleBackup = async () => {
    const res = await apiRequest('/system/backup', { method: 'POST' });
    setBackupMsg(res.created ? `Snapshot saved: ${res.backup_file}` : res.backup_file);
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Permanently delete your account, all uploaded documents, conversations, and analytics?')) return;
    await apiRequest('/auth/me', { method: 'DELETE' });
    logout();
  };

  return (
    <div className="max-w-3xl space-y-6">
      <StudioHero
        badge="Preferences & System Health"
        title="Workspace & Optical Glass"
        description="Manage your learning profile, Warm Ivory Pearl / Charcoal Graphite theme, motion quality tier, and SQLite snapshots."
        illustration="notes"
        compact
      />

      <form onSubmit={handleSave} className="liquid-glass-surface liquid-variant-frosted rounded-2xl p-6 space-y-4">
        <h2 className="font-display font-bold text-base text-[var(--ink)]">Learning Profile</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Full Name</label>
            <GlassInput value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Tutor Knowledge Level</label>
            <GlassSelect value={level} onChange={(e) => setLevel(e.target.value)} className="w-full">
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </GlassSelect>
          </div>
          <div>
            <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Daily Study Goal (minutes)</label>
            <GlassInput type="number" min={10} max={600} value={dailyMins} onChange={(e) => setDailyMins(e.target.value)} className="tabular-nums" />
          </div>
        </div>
        {savedMsg && <div className="text-xs font-semibold text-emerald-600">{savedMsg}</div>}
        <LiquidWaveButton type="submit" size="sm" icon={Save}>
          Save Profile
        </LiquidWaveButton>
      </form>

      <DepthSurface level={2} className="p-6 space-y-4">
        <h2 className="font-display font-bold text-base text-[var(--ink)]">Appearance & Graphics Quality</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--ink)]">Color Theme</div>
            <div className="text-xs text-[var(--ink-secondary)]">Switch between Warm Ivory Optical Glass (#F4EFE7) and Graphite Charcoal (#111113).</div>
          </div>
          <GlassSelect value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="light">Warm Ivory Glass (Default)</option>
            <option value="dark">Deep Liquid Charcoal</option>
          </GlassSelect>
        </div>

        <div className="pt-3 border-t border-[var(--border-neutral)] space-y-2">
          <div className="text-sm font-semibold text-[var(--ink)]">Graphics Quality Mode</div>
          <MotionPreferences />
        </div>
      </DepthSurface>

      <DepthSurface level={2} className="p-6 space-y-3">
        <h2 className="font-display font-semibold text-base text-[var(--ink)]">System Diagnostics & Backup</h2>
        <div className="text-xs text-[var(--ink-secondary)] space-y-1">
          <div>Backend Status: <strong className="text-emerald-600">{health?.status || 'checking...'}</strong></div>
          <div>Groq Cloud API: <strong className="text-[var(--ink)]">{health?.groq_configured ? `Connected (${health.groq_primary_model})` : 'Not configured (Extractive RAG fallback active)'}</strong></div>
          <div>Embeddings & Vector Stores: <strong className="text-[var(--ink)]">{health?.embedding_model} • {health?.vector_engines?.length ? health.vector_engines.map((e) => (e === 'chromadb' ? 'ChromaDB' : e.toUpperCase())).join(' + ') : 'FAISS'} + BM25</strong></div>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <button type="button" onClick={handleBackup} className="px-3.5 py-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer">
            <Database className="w-3.5 h-3.5" /> Create SQLite Backup
          </button>
          <button type="button" onClick={handleDeleteAccount} className="px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 cursor-pointer">
            <Trash2 className="w-3.5 h-3.5" /> Delete My Account
          </button>
        </div>
        {backupMsg && <div className="text-xs text-emerald-600">{backupMsg}</div>}
      </DepthSurface>
    </div>
  );
}
