import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Bot,
  Check,
  Copy,
  Download,
  Edit3,
  FileSearch,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { API_BASE, apiRequest, getAuthToken, streamChatSSE } from '../../api/client';
import { ResponseRenderer } from './ResponseRenderer';
import { EvidenceToolbar, getCitationKey } from './EvidenceToolbar';
import { ChatComposer } from './ChatComposer';
import { StudioHeroIllustration } from '../liquid/StudioHeroIllustration';
import { PdfGptMascot } from '../editorial/EditorialMotifs';

const DocumentViewerModal = lazy(() =>
  import('../viewer/DocumentViewerModal').then((m) => ({ default: m.DocumentViewerModal }))
);

const VOICE_STATE_LABEL = {
  idle: 'Idle',
  listening: 'Listening',
  transcribing: 'Transcribing',
  retrieving: 'Processing',
  generating: 'Processing',
  verifying: 'Processing',
  speaking: 'Speaking',
  error: 'Error',
};

export function ChatWorkspace({ defaultMode = 'quick_answer', pageTitle = 'AI Research & Learning Chat' }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [modes, setModes] = useState([]);
  const [selectedMode, setSelectedMode] = useState(defaultMode);
  const [documents, setDocuments] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(searchParams.get('conv') || null);
  const [messages, setMessages] = useState([]);

  const [convSearch, setConvSearch] = useState('');
  const [leftOpen, setLeftOpen] = useState(true);
  const [mobileConvsOpen, setMobileConvsOpen] = useState(false);

  // Single source of truth for Source Evidence panel visibility and selected passage
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [selectedCitationKey, setSelectedCitationKey] = useState(null);

  const [input, setInput] = useState(searchParams.get('ask') || '');
  const [streaming, setStreaming] = useState(false);
  const [voiceState, setVoiceState] = useState('idle'); // idle | listening | transcribing | retrieving | generating | verifying | speaking | error
  const [voiceNotice, setVoiceNotice] = useState('');
  const [agentStage, setAgentStage] = useState('');
  const [showActivityTrace, setShowActivityTrace] = useState(true);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [viewerTarget, setViewerTarget] = useState(null);

  const abortRef = useRef(null);
  const endRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    setSelectedMode(defaultMode);
  }, [defaultMode]);

  // Clean up any active speech synthesis, recognition, or SSE stream on route unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const loadBootstrap = useCallback(async () => {
    const [mRes, dRes, cRes] = await Promise.all([
      apiRequest('/chat/modes'),
      apiRequest('/documents?status=ready'),
      apiRequest('/conversations'),
    ]);
    setModes(mRes.modes || []);
    setDocuments(dRes.items || []);
    setConversations(cRes.items || []);
  }, []);

  useEffect(() => {
    loadBootstrap().catch(() => {});
  }, [loadBootstrap]);

  const loadMessages = useCallback(async (convId) => {
    if (!convId) {
      setMessages([]);
      return;
    }
    try {
      const data = await apiRequest(`/conversations/${convId}/messages`);
      setMessages(data.messages || []);
      if (data.conversation?.mode) setSelectedMode(data.conversation.mode);
      if (data.conversation?.selected_document_ids) {
        setSelectedDocIds(data.conversation.selected_document_ids);
      }
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    loadMessages(activeConvId);
  }, [activeConvId, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const sendMessage = async (overrideText, options = {}) => {
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;

    if (!overrideText) setInput('');
    setStreaming(true);
    setVoiceNotice('');
    setVoiceState('retrieving');
    setAgentStage('SupervisorAgent: analyzing query...');

    const tempUser = {
      id: `temp-u-${Date.now()}`,
      role: 'user',
      content: text,
      citations: [],
    };
    const tempAssistant = {
      id: `temp-a-${Date.now()}`,
      role: 'assistant',
      content: '',
      citations: [],
      follow_ups: [],
      agent_trace: [],
      streaming: true,
    };

    if (options.truncateFromId) {
      const idx = messages.findIndex((m) => m.id === options.truncateFromId);
      const base = idx >= 0 ? messages.slice(0, idx) : messages;
      setMessages([...base, tempUser, tempAssistant]);
    } else {
      setMessages((prev) => [...prev, tempUser, tempAssistant]);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    let resolvedConvId = activeConvId;

    try {
      await streamChatSSE(
        {
          conversation_id: activeConvId,
          message: text,
          mode: selectedMode,
          document_ids: selectedDocIds.length ? selectedDocIds : null,
          edit_message_id: options.editMessageId || null,
          regenerate_from_message_id: options.regenerateMessageId || null,
        },
        {
          session: (s) => {
            resolvedConvId = s.conversation_id;
            setActiveConvId(s.conversation_id);
          },
          status: (st) => {
            setAgentStage(`${st.agent}: ${st.detail}`);
            if (st.stage === 'retrieval' || st.stage === 'routing') setVoiceState('retrieving');
            else if (st.stage === 'generation') setVoiceState('generating');
            else if (st.stage === 'verification') setVoiceState('verifying');
          },
          citations: (cData) => {
            setMessages((prev) => {
              const next = [...prev];
              next[next.length - 1] = {
                ...next[next.length - 1],
                citations: cData.citations || [],
              };
              return next;
            });
          },
          delta: (d) => {
            setVoiceState('generating');
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              next[next.length - 1] = { ...last, content: (last.content || '') + (d.text || '') };
              return next;
            });
          },
          done: (meta) => {
            setVoiceState('idle');
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              const finalContent = last.content || meta?.answer || '';
              next[next.length - 1] = {
                ...last,
                ...meta,
                content: finalContent || 'No response text was returned by the provider.',
                streaming: false,
              };
              return next;
            });
          },
          saved: () => {
            if (resolvedConvId) loadMessages(resolvedConvId);
            loadBootstrap();
          },
        },
        controller.signal
      );
    } catch (err) {
      if (err.name !== 'AbortError') {
        setVoiceState('error');
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = {
            ...next[next.length - 1],
            content: `Error: ${err.message || 'Connection interrupted before completion.'}`,
            error: true,
            streaming: false,
          };
          return next;
        });
      } else {
        setVoiceState('idle');
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          next[next.length - 1] = {
            ...last,
            content: last.content || '_Generation stopped by user._',
            streaming: false,
          };
          return next;
        });
      }
    } finally {
      setStreaming(false);
      setAgentStage('');
      setEditingMsgId(null);
      abortRef.current = null;
      setTimeout(() => setVoiceState((s) => (s === 'error' ? 'idle' : s)), 2600);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setVoiceState('idle');
    setAgentStage('Stopped by user');
  };

  const handleRegenerate = (assistantMsg, idx) => {
    const prevUser = messages.slice(0, idx).reverse().find((m) => m.role === 'user');
    if (!prevUser) return;
    sendMessage(prevUser.content, {
      truncateFromId: prevUser.id,
      regenerateMessageId: prevUser.id,
    });
  };

  const handleDeleteConv = async (id) => {
    await apiRequest(`/conversations/${id}`, { method: 'DELETE' });
    if (activeConvId === id) {
      setActiveConvId(null);
      setMessages([]);
    }
    loadBootstrap();
  };

  const handleRenameConv = async (conv) => {
    const nextTitle = window.prompt('Rename conversation:', conv.title);
    if (!nextTitle?.trim()) return;
    await apiRequest(`/conversations/${conv.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: nextTitle.trim() }),
    });
    loadBootstrap();
  };

  const handleExportConv = async () => {
    if (!activeConvId) return;
    const res = await fetch(`${API_BASE}/conversations/${activeConvId}/export`, {
      headers: { Authorization: `Bearer ${getAuthToken()}` },
    });
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workshop_ai_chat_${activeConvId.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceState('error');
      setVoiceNotice('Voice recognition requires Chrome, Edge, or a Web Speech-capable browser.');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      setVoiceState('idle');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      setVoiceState('transcribing');
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
      setVoiceState('idle');
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceState('error');
      setVoiceNotice('Microphone input was blocked or unavailable.');
    };
    rec.onend = () => {
      setListening(false);
      setVoiceState((s) => (s === 'listening' ? 'idle' : s));
    };
    recognitionRef.current = rec;
    setVoiceNotice('');
    setListening(true);
    setVoiceState('listening');
    rec.start();
  };

  const speakText = (text) => {
    if (!('speechSynthesis' in window)) {
      setVoiceNotice('Speech synthesis is unavailable in this browser.');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      setVoiceState('idle');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/\[Source \d+\]/g, '').slice(0, 1200));
    setSpeaking(true);
    setVoiceState('speaking');
    utter.onend = () => {
      setSpeaking(false);
      setVoiceState('idle');
    };
    utter.onerror = () => {
      setSpeaking(false);
      setVoiceState('error');
    };
    window.speechSynthesis.speak(utter);
  };

  const toggleDocScope = (id) => {
    setSelectedDocIds((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  // Selecting any citation opens the Evidence toolbar, highlights the passage, and scrolls into view
  const handleCitationSelect = (cit, idx) => {
    const key = getCitationKey(cit, idx);
    setSelectedCitationKey(key);
    setEvidenceOpen(true);
  };

  const latestCitations =
    [...messages].reverse().find((m) => m.role === 'assistant' && m.citations?.length)?.citations || [];

  const filteredConvs = convSearch.trim()
    ? conversations.filter((c) => c.title.toLowerCase().includes(convSearch.toLowerCase()))
    : conversations;

  const renderLeftSidebarBody = (isMobile = false) => (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-3.5 border-b border-[var(--border-neutral)] bg-[#FAF5EF]/90 dark:bg-[#221F1B] flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-display font-bold text-[var(--ink)]">Conversations</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveConvId(null);
              setMessages([]);
              if (isMobile) setMobileConvsOpen(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#D95732] hover:bg-[#B84929] text-white text-xs font-semibold cursor-pointer shadow-xs transition-all"
          >
            <Plus className="w-3.5 h-3.5" /> New Chat
          </button>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileConvsOpen(false)}
              className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              aria-label="Close conversations"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-2.5 border-b border-[var(--border-neutral)] shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--ink-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={convSearch}
            onChange={(e) => setConvSearch(e.target.value)}
            placeholder="Search chats..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs text-[var(--ink)] placeholder:text-[var(--ink-secondary)] focus:outline-none focus:border-[#D95732]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1 min-h-0">
        {filteredConvs.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)] p-3 text-center">No matching conversations.</p>
        ) : (
          filteredConvs.map((c) => (
            <div
              key={c.id}
              onClick={() => {
                setActiveConvId(c.id);
                if (isMobile) setMobileConvsOpen(false);
              }}
              className={`group flex items-center justify-between gap-1 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                activeConvId === c.id
                  ? 'bg-[#E8D8CA]/75 dark:bg-[#2D2923] border border-[#D95732]/40 text-[var(--ink)] font-semibold'
                  : 'hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <span className="truncate flex-1">{c.title}</span>
              <div className="hidden group-hover:flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRenameConv(c);
                  }}
                  className="p-1 hover:text-[#D95732]"
                  aria-label="Rename conversation"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteConv(c.id);
                  }}
                  className="p-1 hover:text-rose-600"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t border-[var(--border-neutral)] max-h-44 overflow-y-auto space-y-1.5 shrink-0">
        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
          <span>Document Scope</span>
          {selectedDocIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedDocIds([])}
              className="text-[#D95732] hover:underline cursor-pointer"
            >
              Use All
            </button>
          )}
        </div>
        {documents.length === 0 ? (
          <p className="text-[11px] text-[var(--ink-secondary)]">No indexed docs yet.</p>
        ) : (
          documents.map((d) => (
            <label key={d.id} className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={selectedDocIds.includes(d.id)}
                onChange={() => toggleDocScope(d.id)}
                className="accent-[#D95732] rounded"
              />
              <span className="truncate">{d.title}</span>
            </label>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100dvh-6.25rem)] min-h-[520px] flex gap-3.5 min-w-0">
      {/* REGION 1: Collapsible Conversation Navigation */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-2)] rounded-2xl overflow-hidden transition-[width] duration-200 ${
          leftOpen ? 'w-64' : 'w-[50px]'
        }`}
      >
        {!leftOpen ? (
          <button
            type="button"
            onClick={() => setLeftOpen(true)}
            aria-label="Expand conversations rail"
            className="w-full h-full flex flex-col items-center pt-4 gap-3 text-[var(--ink)] hover:bg-[#FAF5EF] dark:hover:bg-[#2A2620] cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4 text-[#D95732]" />
            <span className="text-[11px] font-semibold text-[var(--ink-secondary)]" style={{ writingMode: 'vertical-rl' }}>
              Chats
            </span>
          </button>
        ) : (
          renderLeftSidebarBody(false)
        )}
      </aside>

      {mobileConvsOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-[#171714]/55 backdrop-blur-xs" onClick={() => setMobileConvsOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full bg-[var(--surface-card)] border-r border-[var(--border-neutral)] shadow-[var(--shadow-liquid-3)] z-10 rounded-r-2xl">
            {renderLeftSidebarBody(true)}
          </div>
        </div>
      )}

      {/* REGION 2: Center Main Conversation Workspace */}
      <section className="flex-1 flex flex-col bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-2)] rounded-2xl overflow-hidden min-w-0 min-h-0">
        {/* Warm Editorial Conversation Header */}
        <div className="px-3.5 py-2.5 border-b border-[var(--border-neutral)] bg-[#FAF5EF]/90 dark:bg-[#221F1B] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setLeftOpen((o) => !o)}
              className="hidden md:inline-flex p-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-[var(--ink-secondary)] hover:text-[#D95732] cursor-pointer"
              aria-label="Toggle conversations rail"
            >
              {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileConvsOpen(true)}
              className="md:hidden p-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-[var(--ink)] cursor-pointer"
              aria-label="Open conversations drawer"
            >
              <PanelLeftOpen className="w-4 h-4 text-[#D95732]" />
            </button>
            <Bot className="w-5 h-5 text-[#D95732] shrink-0" />
            <h1 className="font-display font-bold text-sm sm:text-base text-[var(--ink)] truncate">{pageTitle}</h1>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--surface-card)] border border-[var(--border-neutral)] text-[11px] font-semibold text-[var(--ink-secondary)]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  voiceState === 'error'
                    ? 'bg-rose-500'
                    : voiceState !== 'idle'
                    ? 'bg-[#D95732] animate-pulse'
                    : 'bg-[#3E7B5E]'
                }`}
              />
              {VOICE_STATE_LABEL[voiceState] || 'Ready'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value)}
              aria-label="Response mode"
              className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] focus:outline-none focus:border-[#D95732] cursor-pointer"
            >
              {modes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowActivityTrace((s) => !s)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                showActivityTrace
                  ? 'bg-[#E8D8CA]/75 dark:bg-[#2D2923] border-[#D95732]/45 text-[var(--ink)]'
                  : 'bg-[var(--surface-card)] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-[#D95732]" /> Trace
            </button>

            {activeConvId && (
              <button
                type="button"
                onClick={handleExportConv}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export
              </button>
            )}

            <button
              type="button"
              onClick={() => setEvidenceOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#D95732]/12 border border-[#D95732]/30 text-xs font-semibold text-[#D95732] hover:bg-[#D95732]/20 cursor-pointer"
            >
              <FileSearch className="w-3.5 h-3.5" /> Evidence ({latestCitations.length})
            </button>
          </div>
        </div>

        {voiceNotice && (
          <div className="px-4 py-2 bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-b border-[var(--border-neutral)] text-xs text-[var(--ink)] flex items-center justify-between shrink-0">
            <span>{voiceNotice}</span>
            <button type="button" onClick={() => setVoiceNotice('')} className="underline font-semibold text-[#D95732] cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Independently Scrolling Centered Message Column */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 min-h-0">
          <div className="max-w-[76ch] mx-auto space-y-6">
            {messages.length === 0 && (
              <div className="py-10 flex flex-col items-center justify-center text-center space-y-4">
                <div className="flex items-center gap-4">
                  <PdfGptMascot className="w-16 h-16 drop-shadow-sm" />
                  <StudioHeroIllustration
                    variant={defaultMode === 'socratic_tutor' ? 'voice' : 'notes'}
                    active={listening || speaking || streaming}
                  />
                </div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[var(--ink)]">
                  Ask Your Notes{' '}
                  <span className="editorial-italic-accent font-normal">Anything</span>
                </h2>
                <p className="text-sm text-[var(--ink-secondary)] max-w-lg">
                  Choose a reasoning mode above, filter documents via the paperclip menu or left rail, and click any citation to inspect the cited page.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {[
                    'Summarize key architecture concepts across my uploaded documents',
                    'Compare algorithms and trade-offs from my workshop notes',
                    'Explain the hardest concept step-by-step for exam preparation',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="px-3.5 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] hover:border-[#D95732] text-xs font-semibold text-[var(--ink)] transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-[#171714] dark:bg-[#2D2923] border border-[#171714]/15 dark:border-[#D95732]/35 text-[#F1E5DA] shadow-sm flex items-start gap-3">
                    <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsgId(msg.id);
                        setInput(msg.content);
                      }}
                      className="text-[#E8D8CA] hover:text-[#D95732] shrink-0 cursor-pointer mt-0.5"
                      title="Edit & Resend"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <article className="w-full space-y-3 py-1">
                    {/* Flat Crisp AI Response Meta Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)] border-b border-[var(--border-neutral)] pb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#D95732]/15 text-[#D95732] font-bold">
                          {msg.agent_used || 'PDFGPT'}
                        </span>
                        {msg.model_used && <span className="font-mono text-[10px]">{msg.model_used}</span>}
                        {msg.verification_status && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                              msg.verification_status === 'verified'
                                ? 'bg-[#3E7B5E]/15 text-[#3E7B5E] dark:text-emerald-300'
                                : msg.verification_status === 'insufficient_evidence'
                                ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200'
                                : 'bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[var(--ink)]'
                            }`}
                          >
                            <ShieldCheck className="w-3 h-3" /> {msg.verification_status.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakText(msg.content)}
                          className="p-1 hover:text-[#D95732] cursor-pointer"
                          title={speaking ? 'Stop Listening' : 'Read Aloud'}
                        >
                          {speaking ? <VolumeX className="w-3.5 h-3.5 text-[#D95732]" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(msg.content);
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="p-1 hover:text-[#D95732] cursor-pointer"
                          title="Copy Response"
                        >
                          {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-[#3E7B5E]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        {!msg.streaming && (
                          <button
                            type="button"
                            onClick={() => handleRegenerate(msg, idx)}
                            className="p-1 hover:text-[#D95732] cursor-pointer"
                            title="Retry / Regenerate"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <ResponseRenderer
                      content={msg.content || (msg.streaming ? 'Synthesizing source-grounded answer...' : '')}
                      citations={msg.citations || []}
                      onCitationClick={handleCitationSelect}
                    />

                    {msg.citations?.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.citations.map((cit, cIdx) => (
                          <button
                            key={getCitationKey(cit, cIdx)}
                            type="button"
                            onClick={() => handleCitationSelect(cit, cIdx)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] hover:border-[#D95732] text-xs text-[var(--ink)] transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#D95732]" />
                            <span className="truncate max-w-[190px]">
                              [Source {cIdx + 1}] {cit.document_title}
                            </span>
                            <span className="text-[#D95732] font-bold font-mono tabular-nums">
                              p.{cit.page_number}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {showActivityTrace && msg.agent_trace?.length > 0 && (
                      <div className="p-3 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[11px] text-[var(--ink-secondary)] space-y-1">
                        <div className="font-bold text-[var(--ink)]">Pipeline Verification</div>
                        {msg.agent_trace.map((t, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="text-[#D95732] font-semibold">{t.agent}:</span>
                            <span>{t.status}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.follow_ups?.length > 0 && !msg.streaming && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.follow_ups.map((fu, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => sendMessage(fu)}
                            className="px-3 py-1 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] hover:border-[#D95732] text-xs font-medium text-[var(--ink)] transition-colors cursor-pointer"
                          >
                            {fu}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                )}
              </div>
            ))}

            {streaming && agentStage && (
              <div className="text-xs font-semibold text-[#D95732] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#D95732] animate-pulse" />
                <span>{agentStage}</span>
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Sticky Continuous Glass Composer */}
        <ChatComposer
          input={input}
          setInput={setInput}
          streaming={streaming}
          listening={listening}
          editingMsgId={editingMsgId}
          onCancelEdit={() => {
            setEditingMsgId(null);
            setInput('');
          }}
          onToggleVoice={toggleVoiceInput}
          onSend={() => {
            if (editingMsgId) {
              sendMessage(input, { truncateFromId: editingMsgId, editMessageId: editingMsgId });
            } else {
              sendMessage();
            }
          }}
          onStop={handleStop}
          documents={documents}
          selectedDocIds={selectedDocIds}
          onToggleDocScope={toggleDocScope}
          onClearDocs={() => setSelectedDocIds([])}
          onOpenUpload={() => navigate('/documents?upload=1')}
        />
      </section>

      {/* REGION 3: Integrated Source Evidence Glass Toolbar */}
      <EvidenceToolbar
        open={evidenceOpen}
        onToggle={setEvidenceOpen}
        citations={latestCitations}
        selectedKey={selectedCitationKey}
        onSelectKey={setSelectedCitationKey}
        onInspectDocument={(cit) =>
          setViewerTarget({
            id: cit.document_id,
            page: cit.page_number,
            snippet: cit.snippet,
          })
        }
      />

      {viewerTarget && (
        <Suspense fallback={null}>
          <DocumentViewerModal
            documentId={viewerTarget.id}
            initialPage={viewerTarget.page}
            highlightSnippet={viewerTarget.snippet}
            onClose={() => setViewerTarget(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
