import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FilePlus2,
  FolderOpen,
  Loader2,
  PanelLeftClose,
  PanelRightClose,
  Printer,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { API_BASE, apiRequest, getAuthToken, streamSummarySSE } from '../api/client';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { EmptyState } from '../components/common/SkeletonLoader';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput, GlassSelect, LiquidGlassSurface } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

export function NotebooksPage() {
  const [notebooks, setNotebooks] = useState([]);
  const [activeNb, setActiveNb] = useState(null);
  const [notes, setNotes] = useState([]);
  const [activeNote, setActiveNote] = useState(null);
  const [documents, setDocuments] = useState([]);

  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [search, setSearch] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  const [newNbTitle, setNewNbTitle] = useState('');
  const [newNbSubject, setNewNbSubject] = useState('AI & Machine Learning');
  const [newNbFolder, setNewNbFolder] = useState('Workshop Notes');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteType, setNoteType] = useState('note');
  const [saving, setSaving] = useState(false);

  const [summaryDocs, setSummaryDocs] = useState([]);
  const [summaryType, setSummaryType] = useState('revision_notes');
  const [topicFocus, setTopicFocus] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genStage, setGenStage] = useState('');
  const [banner, setBanner] = useState(null);

  const activeNbIdRef = useRef(null);
  const notesReqSeqRef = useRef(0);
  const notesAbortRef = useRef(null);
  const genAbortRef = useRef(null);

  useEffect(() => {
    activeNbIdRef.current = activeNb?.id || null;
  }, [activeNb?.id]);

  useEffect(() => {
    return () => {
      notesAbortRef.current?.abort();
      genAbortRef.current?.abort();
    };
  }, []);

  const loadNotebooks = useCallback(async () => {
    try {
      const [nbRes, docRes] = await Promise.all([
        apiRequest(`/notebooks?search=${encodeURIComponent(search)}`),
        apiRequest('/documents?status=ready'),
      ]);
      const items = nbRes.items || [];
      setNotebooks(items);
      setDocuments(docRes.items || []);
      setActiveNb((prev) => {
        if (!items.length) return null;
        if (prev?.id) {
          return items.find((item) => item.id === prev.id) || items[0];
        }
        return items[0];
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setBanner({ type: 'error', text: err.message || 'Failed to load notebooks and documents.' });
      }
    }
  }, [search]);

  useEffect(() => {
    void loadNotebooks();
  }, [loadNotebooks]);

  const loadNotes = useCallback(async (nbId) => {
    notesAbortRef.current?.abort();
    if (!nbId) {
      setNotes([]);
      return;
    }
    const controller = new AbortController();
    notesAbortRef.current = controller;
    const seq = ++notesReqSeqRef.current;

    try {
      const res = await apiRequest(`/notebooks/${nbId}/notes`, { signal: controller.signal });
      if (seq !== notesReqSeqRef.current || activeNbIdRef.current !== nbId) return;
      const items = res.items || [];
      setNotes(items);
      if (items.length) {
        const first = items[0];
        setActiveNote(first);
        setNoteTitle(first.title);
        setNoteContent(first.content);
        setNoteType(first.note_type);
      } else {
        setActiveNote(null);
        setNoteTitle('');
        setNoteContent('');
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && seq === notesReqSeqRef.current) {
        setBanner({ type: 'error', text: err.message || 'Failed to load notebook notes.' });
      }
    } finally {
      if (notesAbortRef.current === controller) {
        notesAbortRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    if (activeNb?.id) void loadNotes(activeNb.id);
  }, [activeNb?.id, loadNotes]);

  const handleCreateNotebook = async (e) => {
    e.preventDefault();
    if (!newNbTitle.trim()) return;
    setBanner(null);
    try {
      const created = await apiRequest('/notebooks', {
        method: 'POST',
        body: JSON.stringify({
          title: newNbTitle.trim(),
          subject: newNbSubject.trim() || 'General',
          folder: newNbFolder.trim() || 'Workshop Notes',
        }),
      });
      setNewNbTitle('');
      setActiveNb(created);
      await loadNotebooks();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to create notebook.' });
    }
  };

  const handleSaveNote = async () => {
    if (!activeNb || !noteTitle.trim() || !noteContent.trim()) return;
    setSaving(true);
    setBanner(null);
    try {
      if (activeNote) {
        const updated = await apiRequest(`/notes/${activeNote.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ title: noteTitle, content: noteContent, note_type: noteType }),
        });
        setActiveNote(updated);
      } else {
        const created = await apiRequest(`/notebooks/${activeNb.id}/notes`, {
          method: 'POST',
          body: JSON.stringify({ title: noteTitle, content: noteContent, note_type: noteType }),
        });
        setActiveNote(created);
      }
      await loadNotes(activeNb.id);
      setBanner({ type: 'success', text: 'Note saved to notebook.' });
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to save note.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async (id) => {
    try {
      await apiRequest(`/notes/${id}`, { method: 'DELETE' });
      setActiveNote(null);
      setNoteTitle('');
      setNoteContent('');
      if (activeNb) await loadNotes(activeNb.id);
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to delete note.' });
    }
  };

  const applyGeneratedResult = useCallback((res, targetNbId) => {
    notesAbortRef.current?.abort();
    notesReqSeqRef.current += 1;

    if (res.saved_note) {
      const saved = res.saved_note;
      if (!targetNbId || activeNbIdRef.current === saved.notebook_id) {
        setNotes((prev) => [saved, ...prev.filter((n) => n.id !== saved.id)]);
        setActiveNote(saved);
        setNoteTitle(saved.title);
        setNoteContent(saved.content);
        setNoteType(saved.note_type);
        setPreviewMode(true);
      }
      setNotebooks((prev) =>
        prev.map((nb) =>
          nb.id === saved.notebook_id ? { ...nb, note_count: (nb.note_count || 0) + 1 } : nb
        )
      );
    } else {
      setActiveNote(null);
      setNoteTitle(res.title || 'Generated Study Notes');
      setNoteContent(res.content || '');
      setNoteType(summaryType);
      setPreviewMode(true);
    }

    if (res.is_fallback) {
      setBanner({
        type: 'warning',
        text:
          res.notice ||
          'AI synthesis fallback active. Verified extractive notes with page citations have been generated.',
      });
    } else {
      setBanner({
        type: 'success',
        text: res.saved_note
          ? `Study guide "${res.saved_note.title}" saved and ready in Markdown preview.`
          : 'Study guide generated and opened in Markdown preview.',
      });
    }
  }, [summaryType]);

  const handleCancelGeneration = () => {
    genAbortRef.current?.abort();
  };

  const handleGenerateSummary = async () => {
    if (generating || documents.length === 0) return;

    const targetNbId = activeNb?.id || null;
    const controller = new AbortController();
    genAbortRef.current = controller;

    setGenerating(true);
    setBanner(null);
    setGenStage('Retrieving source documents');

    const payload = {
      document_ids: summaryDocs,
      summary_type: summaryType,
      topic_focus: topicFocus,
      save_to_notebook_id: targetNbId,
    };

    try {
      let streamResult = null;
      let streamErr = null;
      let streamUsed = false;

      try {
        await streamSummarySSE(
          payload,
          {
            stage: (evt) => {
              streamUsed = true;
              if (evt?.label) setGenStage(evt.label);
            },
            result: (evt) => {
              streamUsed = true;
              streamResult = evt;
            },
            error: (evt) => {
              streamUsed = true;
              const err = new Error(evt?.detail || 'Study guide generation failed.');
              err.status = evt?.status || 500;
              streamErr = err;
            },
          },
          controller.signal,
          { timeoutMs: 180000 }
        );
      } catch (err) {
        if (err?.name === 'AbortError' || err?.category === 'ABORTED') throw err;
        if (!streamUsed && (err?.status === 404 || err?.status === 405)) {
          setGenStage('Generating study material');
          streamResult = await apiRequest('/summaries/generate', {
            method: 'POST',
            body: JSON.stringify(payload),
            signal: controller.signal,
            timeoutMs: 180000,
          });
        } else {
          throw err;
        }
      }

      if (streamErr) throw streamErr;
      if (!streamResult || !String(streamResult.content || '').trim()) {
        throw new Error('Backend returned empty study guide content. Please retry.');
      }

      applyGeneratedResult(streamResult, targetNbId);
    } catch (err) {
      if (err?.name === 'AbortError' || err?.category === 'ABORTED') {
        setBanner({ type: 'warning', text: 'Study guide generation cancelled.' });
      } else {
        setBanner({ type: 'error', text: err?.message || 'Failed to generate study guide.' });
      }
    } finally {
      setGenerating(false);
      setGenStage('');
      if (genAbortRef.current === controller) {
        genAbortRef.current = null;
      }
    }
  };

  const handleExport = async (format) => {
    if (!activeNb) return;
    const res = await fetch(`${API_BASE}/notebooks/${activeNb.id}/export?format=${format}`, {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    });
    const text = await res.text();
    if (format === 'html') {
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(text);
        win.document.close();
        win.print();
      }
      return;
    }
    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNb.title.replace(/\s+/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <StudioHero
        badge="Structured Notebook System"
        title="Study Notes Studio"
        description="Liquid-glass folders & flat distraction-free reading surface with safe LaTeX equations and Markdown/PDF exports."
        illustration="notes"
        compact={Boolean(activeNb)}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLeft((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5 text-[#D95732]" /> {showLeft ? 'Hide Folders' : 'Show Folders'}
            </button>
            <button
              type="button"
              onClick={() => setShowRight((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PanelRightClose className="w-3.5 h-3.5 text-[#D95732]" /> {showRight ? 'Hide Summary Tool' : 'Show Summary Tool'}
            </button>
          </div>
        }
      />

      {banner && (
        <div
          role="status"
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'error'
              ? 'bg-rose-500/12 border-rose-500/40 text-rose-700 dark:text-rose-300'
              : banner.type === 'warning'
              ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732]/45 text-[var(--ink)]'
              : 'bg-[#3E7B5E]/15 border-[#3E7B5E]/35 text-[var(--ink)]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#3E7B5E] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#D95732] shrink-0" />
            )}
            <span>{banner.text}</span>
          </span>
          <button type="button" onClick={() => setBanner(null)} className="underline shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[70vh]">
        {showLeft && (
          <LiquidGlassSurface level={1} className="lg:col-span-3 rounded-[26px] p-4 flex flex-col gap-4">
            <GlassInput
              icon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notebooks..."
            />

            <form onSubmit={handleCreateNotebook} className="space-y-2 p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)]">
              <div className="text-xs font-semibold text-[var(--ink)]">New Notebook</div>
              <input
                value={newNbTitle}
                onChange={(e) => setNewNbTitle(e.target.value)}
                placeholder="Notebook title"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-neutral)] text-xs text-[var(--ink)]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={newNbSubject}
                  onChange={(e) => setNewNbSubject(e.target.value)}
                  placeholder="Subject"
                  className="px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-neutral)] text-[11px] text-[var(--ink)]"
                />
                <input
                  value={newNbFolder}
                  onChange={(e) => setNewNbFolder(e.target.value)}
                  placeholder="Folder"
                  className="px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-neutral)] text-[11px] text-[var(--ink)]"
                />
              </div>
              <button type="submit" className="w-full py-1.5 rounded-lg spatial-primary-btn text-xs font-semibold cursor-pointer">
                Create Notebook
              </button>
            </form>

            <div className="space-y-1.5 overflow-y-auto max-h-48">
              {notebooks.map((nb) => (
                <button
                  key={nb.id}
                  type="button"
                  onClick={() => setActiveNb(nb)}
                  className={`w-full text-left p-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                    activeNb?.id === nb.id
                      ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)] font-semibold'
                      : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink)] hover:border-[#D95732]/60'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <FolderOpen className="w-3.5 h-3.5 text-[#D95732] shrink-0" />
                    <span className="truncate">{nb.title}</span>
                  </div>
                  <div className="text-[10px] text-[var(--ink-secondary)] mt-0.5 tabular-nums">
                    {nb.folder} • {nb.note_count} note(s)
                  </div>
                </button>
              ))}
            </div>

            {activeNb && (
              <div className="pt-2 border-t border-[var(--border-neutral)] space-y-2 flex-1 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">Notes</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNote(null);
                      setNoteTitle('Untitled Study Note');
                      setNoteContent('');
                    }}
                    className="text-xs font-semibold text-[#D95732] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" /> New Note
                  </button>
                </div>
                {notes.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => {
                      setActiveNote(n);
                      setNoteTitle(n.title);
                      setNoteContent(n.content);
                      setNoteType(n.note_type);
                    }}
                    className={`p-2 rounded-xl text-xs cursor-pointer flex items-center justify-between gap-2 ${
                      activeNote?.id === n.id
                        ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border border-[#D95732]/30 text-[var(--ink)] font-semibold'
                        : 'hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620] text-[var(--ink)]'
                    }`}
                  >
                    <span className="truncate">{n.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteNote(n.id);
                      }}
                      className="text-[var(--ink-secondary)] hover:text-rose-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </LiquidGlassSurface>
        )}

        {/* Flat, Clean Notebook Reading & Editing Surface */}
        <LiquidGlassSurface level={2} className={`${showLeft && showRight ? 'lg:col-span-6' : showLeft || showRight ? 'lg:col-span-9' : 'lg:col-span-12'} rounded-[26px] p-5 flex flex-col gap-3`}>
          {!activeNb ? (
            <EmptyState
              icon={BookOpen}
              title="Select or Create a Notebook"
              description="Create subject-organized notebooks to collect AI explanations, highlights, and revision guides."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-neutral)] pb-3">
                <input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note Title..."
                  className="flex-1 min-w-[200px] bg-transparent font-display font-bold text-lg text-[var(--ink)] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewMode((p) => !p)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-xs font-medium text-[var(--ink)] cursor-pointer"
                  >
                    {previewMode ? 'Edit' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveNote}
                    className="px-3 py-1.5 rounded-xl spatial-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Note'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('markdown')}
                    className="p-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-[var(--ink)] cursor-pointer"
                    title="Export Markdown"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('html')}
                    className="p-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-[var(--ink)] cursor-pointer"
                    title="Print / Export PDF"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {previewMode ? (
                <div className="flex-1 overflow-y-auto p-2">
                  <MarkdownRenderer content={noteContent || '_Nothing written yet._'} />
                </div>
              ) : (
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write Markdown notes, formulas ($E = mc^2$), highlights, or generate AI study guides from the right panel..."
                  className="flex-1 w-full bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] rounded-xl p-4 text-[15px] text-[var(--ink)] leading-relaxed focus:outline-none focus:border-[#D95732] resize-none min-h-[380px]"
                />
              )}
            </>
          )}
        </LiquidGlassSurface>

        {showRight && (
          <LiquidGlassSurface level={1} className="lg:col-span-3 rounded-[26px] p-4 space-y-4">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-[var(--ink)]">
              <Sparkles className="w-4 h-4 text-[#D95732]" /> Study Guide Generator
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Convert uploaded notes into structured revision guides saved directly in this notebook.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--ink)] block">Output Type</label>
              <GlassSelect
                value={summaryType}
                onChange={(e) => setSummaryType(e.target.value)}
                className="w-full text-xs"
              >
                <option value="revision_notes">Concise Revision Notes</option>
                <option value="study_guide">Detailed Study Guide</option>
                <option value="key_formulas">Key Concepts & Formulas</option>
              </GlassSelect>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--ink)] block">Topic Focus (optional)</label>
              <GlassInput
                value={topicFocus}
                onChange={(e) => setTopicFocus(e.target.value)}
                placeholder="e.g., Backpropagation, RAG..."
              />
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              <div className="text-xs font-semibold text-[var(--ink)]">Source Documents</div>
              {documents.map((d) => (
                <label key={d.id} className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={summaryDocs.includes(d.id)}
                    onChange={() =>
                      setSummaryDocs((p) => (p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id]))
                    }
                    className="accent-[#D95732]"
                  />
                  <span className="truncate">{d.title}</span>
                </label>
              ))}
            </div>

            {generating && genStage && (
              <div className="p-2.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[#D95732]/30 text-xs text-[var(--ink)] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D95732] shrink-0" />
                  <span className="truncate font-medium">{genStage}...</span>
                </span>
                <button
                  type="button"
                  onClick={handleCancelGeneration}
                  className="p-1 rounded-lg hover:bg-[#E8D8CA]/60 text-[var(--ink-secondary)] hover:text-[#D95732] cursor-pointer shrink-0"
                  title="Cancel generation"
                  aria-label="Cancel generation"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <LiquidWaveButton
              type="button"
              disabled={generating || documents.length === 0}
              onClick={handleGenerateSummary}
              icon={generating ? Loader2 : Sparkles}
              className="w-full"
            >
              {generating ? 'Generating Guide...' : 'Generate Notes'}
            </LiquidWaveButton>
          </LiquidGlassSurface>
        )}
      </div>
    </div>
  );
}
