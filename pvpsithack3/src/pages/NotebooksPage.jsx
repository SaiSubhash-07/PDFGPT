import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  FilePlus2,
  FolderOpen,
  PanelLeftClose,
  PanelRightClose,
  Printer,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { API_BASE, apiRequest, getAuthToken } from '../api/client';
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

  const loadNotebooks = useCallback(async () => {
    const [nbRes, docRes] = await Promise.all([
      apiRequest(`/notebooks?search=${encodeURIComponent(search)}`),
      apiRequest('/documents?status=ready'),
    ]);
    setNotebooks(nbRes.items || []);
    setDocuments(docRes.items || []);
    if (!activeNb && nbRes.items?.length) {
      setActiveNb(nbRes.items[0]);
    }
  }, [search, activeNb]);

  useEffect(() => {
    loadNotebooks().catch(() => {});
  }, [loadNotebooks]);

  const loadNotes = useCallback(async (nbId) => {
    if (!nbId) {
      setNotes([]);
      return;
    }
    const res = await apiRequest(`/notebooks/${nbId}/notes`);
    setNotes(res.items || []);
    if (res.items?.length) {
      const first = res.items[0];
      setActiveNote(first);
      setNoteTitle(first.title);
      setNoteContent(first.content);
      setNoteType(first.note_type);
    } else {
      setActiveNote(null);
      setNoteTitle('');
      setNoteContent('');
    }
  }, []);

  useEffect(() => {
    if (activeNb?.id) loadNotes(activeNb.id);
  }, [activeNb?.id, loadNotes]);

  const handleCreateNotebook = async (e) => {
    e.preventDefault();
    if (!newNbTitle.trim()) return;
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
  };

  const handleSaveNote = async () => {
    if (!activeNb || !noteTitle.trim() || !noteContent.trim()) return;
    setSaving(true);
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
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async (id) => {
    await apiRequest(`/notes/${id}`, { method: 'DELETE' });
    setActiveNote(null);
    setNoteTitle('');
    setNoteContent('');
    if (activeNb) loadNotes(activeNb.id);
  };

  const handleGenerateSummary = async () => {
    setGenerating(true);
    try {
      const res = await apiRequest('/summaries/generate', {
        method: 'POST',
        body: JSON.stringify({
          document_ids: summaryDocs,
          summary_type: summaryType,
          topic_focus: topicFocus,
          save_to_notebook_id: activeNb?.id || null,
        }),
      });
      if (res.saved_note) {
        setActiveNote(res.saved_note);
        setNoteTitle(res.saved_note.title);
        setNoteContent(res.saved_note.content);
        setNoteType(res.saved_note.note_type);
        if (activeNb) loadNotes(activeNb.id);
      } else {
        setNoteTitle(res.title);
        setNoteContent(res.content);
        setNoteType(summaryType);
      }
    } finally {
      setGenerating(false);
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

            <LiquidWaveButton
              type="button"
              disabled={generating || documents.length === 0}
              onClick={handleGenerateSummary}
              icon={Sparkles}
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
