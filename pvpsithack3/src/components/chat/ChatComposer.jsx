import React, { useRef, useState } from 'react';
import { FileUp, Layers, Mic, MicOff, Paperclip, Send, Square, X } from 'lucide-react';

/**
 * Floating Continuous Optical-Glass ChatComposer.
 * Preserves keyboard submission, attachment/document scoping menu, voice states,
 * edit cancellation banner, and Send -> Stop shape morph without viewport clipping.
 */
export function ChatComposer({
  input,
  setInput,
  streaming,
  listening,
  editingMsgId,
  onCancelEdit,
  onToggleVoice,
  onSend,
  onStop,
  documents = [],
  selectedDocIds = [],
  onToggleDocScope,
  onClearDocs,
  onOpenUpload,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const textareaRef = useRef(null);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!streaming && input.trim()) {
        onSend();
      }
    }
  };

  return (
    <div className="p-3 sm:p-4 border-t border-[var(--border-neutral)] bg-[#FAF5EF]/60 dark:bg-[#221F1B]/75 shrink-0 relative">
      {editingMsgId && (
        <div className="mb-2 px-3 py-1.5 rounded-xl bg-[#E8D8CA]/75 dark:bg-[#2D2923] border border-[#D95732]/40 text-xs text-[var(--ink)] flex items-center justify-between">
          <span>Editing message — submitting will regenerate from this turn.</span>
          <button type="button" onClick={onCancelEdit} className="underline font-semibold text-[#D95732] cursor-pointer">
            Cancel
          </button>
        </div>
      )}

      {/* Editorial Document Scope Popover */}
      {menuOpen && (
        <div className="absolute bottom-full left-3 mb-2 w-72 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-4)] p-3 z-30 space-y-2.5 animate-[popIn_150ms_ease-out]">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--ink)]">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#D95732]" /> Document Scope
            </span>
            <button type="button" onClick={() => setMenuOpen(false)} className="text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="max-h-36 overflow-y-auto space-y-1.5">
            {documents.length === 0 ? (
              <p className="text-[11px] text-[var(--ink-secondary)]">No ready documents indexed yet.</p>
            ) : (
              documents.map((d) => (
                <label key={d.id} className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedDocIds.includes(d.id)}
                    onChange={() => onToggleDocScope(d.id)}
                    className="accent-[#D95732] rounded"
                  />
                  <span className="truncate">{d.title}</span>
                </label>
              ))
            )}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-neutral)] text-[11px]">
            {selectedDocIds.length > 0 ? (
              <button type="button" onClick={onClearDocs} className="text-[#D95732] font-semibold hover:underline cursor-pointer">
                Use all ({documents.length})
              </button>
            ) : (
              <span className="text-[var(--ink-secondary)]">Searching all ready docs</span>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenUpload?.();
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#D95732] hover:underline cursor-pointer"
            >
              <FileUp className="w-3 h-3" /> Upload
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
        className="max-w-[78ch] mx-auto bg-[var(--surface-card)] border border-[var(--border-neutral)] rounded-2xl p-1.5 flex items-end gap-1.5 focus-within:border-[#D95732] focus-within:ring-2 focus-within:ring-[#D95732]/20 transition-all shadow-xs"
      >
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Scope or attach documents"
          title="Scope Documents / Upload"
          className={`p-2.5 rounded-xl transition-colors cursor-pointer shrink-0 ${
            selectedDocIds.length > 0 || menuOpen
              ? 'bg-[#D95732]/15 text-[#D95732]'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620]'
          }`}
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleVoice}
          aria-label="Voice Input"
          title={listening ? 'Stop Listening' : 'Voice Input'}
          className={`p-2.5 rounded-xl transition-all cursor-pointer shrink-0 ${
            listening
              ? 'bg-[#D95732] text-white animate-pulse'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620]'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask notes..."
          className="flex-1 min-w-0 min-h-[40px] px-2.5 py-2.5 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none resize-none max-h-36 overflow-y-auto leading-relaxed"
        />

        {/* Send -> Stop Morph Control */}
        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Square className="w-3.5 h-3.5" /> Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="px-4 py-2.5 rounded-xl bg-[#D95732] hover:bg-[#B84929] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_8px_18px_-4px_rgba(217,87,50,0.35)] active:scale-95 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <Send className="w-3.5 h-3.5" /> Send
          </button>
        )}
      </form>
    </div>
  );
}
