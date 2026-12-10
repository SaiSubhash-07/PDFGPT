import React, { useEffect, useState } from 'react';
import { Document as PdfDocument, Page as PdfPage, pdfjs } from 'react-pdf';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Maximize2,
  Minimize2,
  Search,
  Send,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest, getAuthToken, getDocumentFileUrl, streamChatSSE } from '../../api/client';
import { MarkdownRenderer } from '../common/MarkdownRenderer';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function DocumentViewerModal({ documentId, initialPage = 1, highlightSnippet = '', onClose }) {
  const [docInfo, setDocInfo] = useState(null);
  const [pages, setPages] = useState([]);
  const [currentPage, setCurrentPage] = useState(initialPage || 1);
  const [numPages, setNumPages] = useState(1);
  const [zoom, setZoom] = useState(1.0);
  const [fullscreen, setFullscreen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedText, setSelectedText] = useState('');
  const [panelRatio, setPanelRatio] = useState(62);
  const [pdfError, setPdfError] = useState(false);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [aiStreaming, setAiStreaming] = useState(false);
  const [bookmarkMsg, setBookmarkMsg] = useState('');

  useEffect(() => {
    if (!documentId) return;
    setCurrentPage(initialPage || 1);
    setPdfError(false);
    Promise.all([
      apiRequest(`/documents/${documentId}`),
      apiRequest(`/documents/${documentId}/pages`),
    ])
      .then(([meta, pg]) => {
        setDocInfo(meta);
        setPages(pg.pages || []);
        setNumPages(meta.page_count || pg.pages?.length || 1);
      })
      .catch(() => {});
  }, [documentId, initialPage]);

  const askSideAi = async (customPrompt) => {
    const q = (customPrompt || aiPrompt).trim();
    if (!q || aiStreaming) return;
    setAiStreaming(true);
    setAiResponse('');
    try {
      await streamChatSSE(
        {
          message: q,
          mode: 'deep_explanation',
          document_ids: [documentId],
        },
        {
          delta: (d) => setAiResponse((prev) => prev + (d.text || '')),
        }
      );
    } catch (err) {
      setAiResponse(`Error: ${err.message}`);
    } finally {
      setAiStreaming(false);
      if (!customPrompt) setAiPrompt('');
    }
  };

  const handleBookmarkPage = async () => {
    const pageObj = pages.find((p) => p.page_number === currentPage);
    try {
      await apiRequest('/bookmarks', {
        method: 'POST',
        body: JSON.stringify({
          document_id: documentId,
          page_number: currentPage,
          title: `${docInfo?.title || 'Document'} — Page ${currentPage}`,
          excerpt: (selectedText || pageObj?.text || '').slice(0, 350),
        }),
      });
      setBookmarkMsg('Bookmarked!');
      window.dispatchEvent(new CustomEvent('pdfgpt:bookmarks-changed'));
    } catch (err) {
      setBookmarkMsg(err?.message || 'Bookmark failed');
    }
    setTimeout(() => setBookmarkMsg(''), 2000);
  };

  const captureSelection = () => {
    const txt = window.getSelection()?.toString()?.trim() || '';
    if (txt.length > 8) setSelectedText(txt);
  };

  const currentPageObj = pages.find((p) => p.page_number === currentPage) || pages[0];
  const matchingPages = searchTerm.trim()
    ? pages.filter((p) => p.text.toLowerCase().includes(searchTerm.toLowerCase()))
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-[#171714]/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div
        className={`bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] flex flex-col overflow-hidden ${
          fullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-[1440px] h-[92vh] rounded-2xl'
        }`}
      >
        <div className="px-4 py-3 border-b border-[var(--border-neutral)] bg-[#FAF5EF] dark:bg-[#221F1B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink)] truncate max-w-xs sm:max-w-md">
              {docInfo?.title || 'Loading Document...'}
            </h3>
            <span className="text-xs px-2 py-0.5 rounded bg-[#D95732]/15 text-[#D95732] font-semibold uppercase">
              {docInfo?.file_ext}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[var(--surface-muted)] rounded-xl border border-[var(--border-neutral)] px-2 py-1 text-xs tabular-nums">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 hover:text-[var(--electric-blue)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-[var(--ink)]">
                Page {currentPage} / {numPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= numPages}
                onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                className="p-1 hover:text-[var(--electric-blue)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-[var(--surface-muted)] rounded-xl border border-[var(--border-neutral)] px-2 py-1 text-xs tabular-nums">
              <button type="button" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))} className="p-1 cursor-pointer">
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))} className="p-1 cursor-pointer">
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleBookmarkPage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--lavender-soft)] text-xs font-semibold text-[var(--ink)] cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" /> {bookmarkMsg || 'Bookmark'}
            </button>

            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="p-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-[var(--ink)] cursor-pointer"
              title="Toggle Fullscreen"
            >
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-[var(--ink)] hover:text-rose-600 cursor-pointer"
              aria-label="Close Viewer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          <div className="hidden xl:flex w-60 shrink-0 flex-col border-r border-[var(--border-neutral)] bg-[var(--surface-muted)] p-3 overflow-y-auto space-y-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ink-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Find in document..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-neutral)] text-xs text-[var(--ink)]"
              />
            </div>

            {searchTerm.trim() && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[var(--electric-blue)]">Matches ({matchingPages.length})</div>
                {matchingPages.map((mp) => (
                  <button
                    key={mp.page_number}
                    type="button"
                    onClick={() => setCurrentPage(mp.page_number)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs bg-[var(--surface)] hover:bg-[var(--lavender-soft)] text-[var(--ink)]"
                  >
                    Page {mp.page_number}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">Document Outline</div>
              {(docInfo?.outline || []).map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentPage(item.page_number)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    currentPage === item.page_number
                      ? 'bg-[var(--lavender-soft)] text-[var(--ink)] font-semibold'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--surface)]'
                  }`}
                >
                  <span className="truncate">{item.section}</span>
                  <span className="text-[10px] tabular-nums shrink-0">p.{item.page_number}</span>
                </button>
              ))}
            </div>
          </div>

          <div
            className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[var(--canvas)] flex flex-col items-center"
            style={{ flexBasis: `${panelRatio}%` }}
            onMouseUp={captureSelection}
          >
            {highlightSnippet && (
              <div className="w-full max-w-3xl mb-4 p-3 rounded-xl bg-[#E8D8CA]/75 dark:bg-[#2D2923] border border-[#D95732]/40 text-xs text-[var(--ink)]">
                <span className="font-semibold text-[#D95732]">Cited Passage Highlight:</span> {highlightSnippet}
              </div>
            )}

            {docInfo?.file_ext === '.pdf' && !pdfError ? (
              <div className="rounded-xl overflow-hidden shadow-lg border border-[var(--border-neutral)] bg-white">
                <PdfDocument
                  file={{
                    url: getDocumentFileUrl(documentId),
                    httpHeaders: getAuthToken()
                      ? { Authorization: `Bearer ${getAuthToken()}` }
                      : undefined,
                  }}
                  onLoadSuccess={({ numPages: np }) => setNumPages(np)}
                  onLoadError={() => setPdfError(true)}
                  loading={<div className="p-10 text-slate-600 text-sm">Rendering PDF page...</div>}
                >
                  <PdfPage
                    pageNumber={currentPage}
                    scale={zoom}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                  />
                </PdfDocument>
              </div>
            ) : (
              <div
                className="w-full max-w-3xl depth-level-1 rounded-2xl p-6 space-y-4 bg-[var(--surface)]"
                style={{ fontSize: `${Math.round(zoom * 100)}%` }}
              >
                <div className="flex items-center justify-between border-b border-[var(--border-neutral)] pb-2 text-xs text-[var(--ink-secondary)]">
                  <span>{currentPageObj?.section_hint || `Page ${currentPage}`}</span>
                  <span>Extracted View</span>
                </div>
                <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--ink)]">
                  {currentPageObj?.text || 'No text on this page.'}
                </div>
                {currentPageObj?.tables?.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-[var(--border-neutral)]">
                    <div className="text-xs font-semibold text-[var(--electric-blue)]">Extracted Tables</div>
                    {currentPageObj.tables.map((t, i) => (
                      <MarkdownRenderer key={i} content={t} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="hidden lg:flex flex-col justify-center px-1 bg-[var(--surface-muted)] border-x border-[var(--border-neutral)]">
            <input
              type="range"
              min="40"
              max="75"
              value={panelRatio}
              onChange={(e) => setPanelRatio(Number(e.target.value))}
              className="w-16 -rotate-90 accent-[var(--electric-blue)] cursor-ew-resize"
              title="Adjust reading / AI panel width"
            />
          </div>

          <div
            className="flex flex-col bg-[var(--surface)] border-t lg:border-t-0 border-[var(--border-neutral)] min-h-[280px] lg:min-h-0"
            style={{ flexBasis: `${100 - panelRatio}%` }}
          >
            <div className="px-4 py-3 border-b border-[var(--border-neutral)] flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--electric-blue)]" /> Contextual Document AI
              </span>
              <span className="text-[11px] text-[var(--ink-secondary)]">Scoped to this file</span>
            </div>

            {selectedText && (
              <div className="m-3 p-3 rounded-xl bg-[var(--lavender-soft)] border border-[var(--periwinkle)] space-y-2">
                <div className="text-[11px] font-semibold text-[var(--ink)]">Selected Text</div>
                <p className="text-xs text-[var(--ink-secondary)] line-clamp-3">"{selectedText}"</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => askSideAi(`Explain this selected passage clearly: "${selectedText}"`)}
                    className="px-2.5 py-1 rounded-lg spatial-primary-btn text-[11px] font-medium cursor-pointer"
                  >
                    Explain Selection
                  </button>
                  <button
                    type="button"
                    onClick={() => askSideAi(`Generate 2 practice questions from this excerpt: "${selectedText}"`)}
                    className="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-neutral)] text-[var(--ink)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" /> Make Questions
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {!aiResponse && !aiStreaming ? (
                <div className="text-xs text-[var(--ink-secondary)] space-y-2">
                  <p>Highlight text in the viewer or ask a question about Page {currentPage}.</p>
                  <button
                    type="button"
                    onClick={() => askSideAi(`Summarize the key takeaways on page ${currentPage} of this document.`)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] hover:border-[var(--electric-blue)] text-[var(--ink)] text-xs font-medium cursor-pointer"
                  >
                    Summarize Page {currentPage}
                  </button>
                </div>
              ) : (
                <MarkdownRenderer content={aiResponse || 'Thinking...'} />
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askSideAi();
              }}
              className="p-3 border-t border-[var(--border-neutral)] flex gap-2"
            >
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask AI about this document..."
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--electric-blue)]"
              />
              <button
                type="submit"
                disabled={aiStreaming}
                className="px-3 py-2 rounded-xl spatial-primary-btn text-white disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
