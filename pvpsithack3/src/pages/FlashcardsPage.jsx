import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Edit3,
  Layers,
  Plus,
  RotateCw,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { apiRequest } from '../api/client';

function createReviewSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `fc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
import { useTheme } from '../context/ThemeContext';
import { EmptyState } from '../components/common/SkeletonLoader';
import { SpatialQuantityControl } from '../components/spatial/SpatialPrimitives';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput, GlassSelect, LiquidGlassSurface } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

export function FlashcardsPage() {
  const { graphicsQuality } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [cards, setCards] = useState([]);
  const [decks, setDecks] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [selectedDeck, setSelectedDeck] = useState('');
  const [dueOnly, setDueOnly] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [flippedCardId, setFlippedCardId] = useState(null);

  const [genDocs, setGenDocs] = useState([]);
  const [genDeckName, setGenDeckName] = useState('Workshop Revision');
  const [genCount, setGenCount] = useState(8);
  const [generating, setGenerating] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [actionError, setActionError] = useState('');

  const cardsLengthRef = useRef(0);
  cardsLengthRef.current = cards.length;
  const reviewSessionIdRef = useRef(createReviewSessionId());
  const reviewedInSessionRef = useRef(new Set());
  const inFlightReviewsRef = useRef(new Set());
  const flippedCardIdRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    flippedCardIdRef.current = flippedCardId;
  }, [flippedCardId]);

  const loadFlashcards = useCallback(async ({ preservePosition = false } = {}) => {
    const qs = new URLSearchParams();
    if (selectedDeck) qs.set('deck_name', selectedDeck);
    if (dueOnly) qs.set('due_only', 'true');
    const [fRes, dRes] = await Promise.all([
      apiRequest(`/flashcards?${qs.toString()}`),
      apiRequest('/documents?status=ready'),
    ]);
    setCards(fRes.items || []);
    setDecks(fRes.decks || []);
    setDocuments(dRes.items || []);
    if (!preservePosition) {
      setCurrentIndex(0);
      setFlippedCardId(null);
    }
  }, [selectedDeck, dueOnly]);

  useEffect(() => {
    loadFlashcards().catch((err) => {
      if (isMountedRef.current) setActionError(err?.message || 'Failed to load flashcards.');
    });
  }, [loadFlashcards]);

  useEffect(() => {
    const onBookmarksChanged = (evt) => {
      const removedCardId = evt?.detail?.unbookmarkedFlashcardId;
      if (removedCardId) {
        setCards((prev) => prev.map((c) => (c.id === removedCardId ? { ...c, is_bookmarked: false } : c)));
      }
    };
    window.addEventListener('pdfgpt:bookmarks-changed', onBookmarksChanged);
    return () => window.removeEventListener('pdfgpt:bookmarks-changed', onBookmarksChanged);
  }, []);

  const safeIndex = cards.length ? Math.min(currentIndex, cards.length - 1) : 0;
  const activeCard = cards[safeIndex] || null;
  const isCardFlipped = Boolean(activeCard && flippedCardId === activeCard.id);

  const recordCardReviewCompletion = useCallback(async (card) => {
    if (!card?.id) return;
    const sessionId = reviewSessionIdRef.current;
    if (reviewedInSessionRef.current.has(card.id) || inFlightReviewsRef.current.has(card.id)) {
      return;
    }

    inFlightReviewsRef.current.add(card.id);
    const retryDelays = [0, 450, 1100];
    let saved = false;
    try {
      for (let i = 0; i < retryDelays.length; i += 1) {
        if (retryDelays[i] > 0) {
          await new Promise((r) => setTimeout(r, retryDelays[i]));
        }
        try {
          const res = await apiRequest(`/flashcards/${card.id}/session-complete`, {
            method: 'POST',
            body: JSON.stringify({ review_session_id: sessionId }),
            retries: 0,
          });
          if (reviewSessionIdRef.current === sessionId) {
            reviewedInSessionRef.current.add(card.id);
          }
          if (isMountedRef.current && res?.reviewed_at) {
            setCards((prev) =>
              prev.map((c) => (c.id === card.id ? { ...c, last_reviewed_at: res.reviewed_at } : c))
            );
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('pdfgpt:flashcard-reviewed', { detail: res }));
          }
          saved = true;
          break;
        } catch (err) {
          const isTransient = Boolean(!err?.status || err.status >= 500 || err?.isNetworkError);
          if (!isTransient || i === retryDelays.length - 1) {
            break;
          }
        }
      }
      if (!saved && isMountedRef.current) {
        // Leave card unmarked in session so a future flip can retry without claiming completion
        reviewedInSessionRef.current.delete(card.id);
      }
    } finally {
      inFlightReviewsRef.current.delete(card.id);
    }
  }, []);

  const toggleFlip = useCallback(() => {
    if (!activeCard) return;
    const currentlyFlipped = flippedCardIdRef.current === activeCard.id;
    const willRevealAnswer = !currentlyFlipped;
    flippedCardIdRef.current = willRevealAnswer ? activeCard.id : null;
    setFlippedCardId(flippedCardIdRef.current);
    if (willRevealAnswer) {
      void recordCardReviewCompletion(activeCard);
    }
  }, [activeCard, recordCardReviewCompletion]);
  const disableFlipAnim = graphicsQuality === 'essential' || Boolean(prefersReducedMotion);
  const isFirstCard = safeIndex <= 0;
  const isLastCard = safeIndex >= cards.length - 1;
  const progressPct = cards.length > 0 ? Math.round(((safeIndex + 1) / cards.length) * 100) : 0;

  const indexRef = useRef(0);
  indexRef.current = safeIndex;

  const handlePrevious = useCallback(() => {
    if (indexRef.current <= 0) return;
    const nextIdx = indexRef.current - 1;
    indexRef.current = nextIdx;
    setDirection(-1);
    setFlippedCardId(null);
    setCurrentIndex(nextIdx);
  }, []);

  const handleNext = useCallback(() => {
    const maxIdx = Math.max(0, cardsLengthRef.current - 1);
    if (indexRef.current >= maxIdx) return;
    const nextIdx = indexRef.current + 1;
    indexRef.current = nextIdx;
    setDirection(1);
    setFlippedCardId(null);
    setCurrentIndex(nextIdx);
  }, []);

  // Keyboard shortcuts: Left Arrow (Previous), Right Arrow (Next), Space (Flip)
  // Guarded so editable inputs and unrelated interactive controls are never hijacked.
  useEffect(() => {
    const onKey = (e) => {
      if (!activeCard || editing || e.metaKey || e.ctrlKey || e.altKey) return;
      const activeEl = document.activeElement;
      const tag = activeEl?.tagName || '';
      if (
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) ||
        activeEl?.isContentEditable ||
        activeEl?.getAttribute('role') === 'slider'
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (tag === 'A') return;
        e.preventDefault();
        handlePrevious();
        return;
      }
      if (e.key === 'ArrowRight') {
        if (tag === 'A') return;
        e.preventDefault();
        handleNext();
        return;
      }
      if (e.code === 'Space') {
        if (tag === 'A' || (tag === 'BUTTON' && activeEl?.getAttribute('aria-label') !== 'Flip flashcard')) {
          return;
        }
        e.preventDefault();
        toggleFlip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeCard, editing, handlePrevious, handleNext, toggleFlip]);

  const handleGenerate = async () => {
    setGenerating(true);
    setActionError('');
    try {
      await apiRequest('/flashcards/generate', {
        method: 'POST',
        body: JSON.stringify({
          document_ids: genDocs,
          count: Number(genCount),
          deck_name: genDeckName || 'Workshop Revision',
        }),
      });
      reviewSessionIdRef.current = createReviewSessionId();
      reviewedInSessionRef.current.clear();
      await loadFlashcards();
    } catch (err) {
      setActionError(err?.message || 'Failed to generate flashcards.');
    } finally {
      setGenerating(false);
    }
  };

  const handleBookmark = async () => {
    if (!activeCard) return;
    setActionError('');
    try {
      const updated = await apiRequest(`/flashcards/${activeCard.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_bookmarked: !activeCard.is_bookmarked }),
      });
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      window.dispatchEvent(new CustomEvent('pdfgpt:bookmarks-changed', { detail: { card: updated } }));
    } catch (err) {
      setActionError(err?.message || 'Failed to update flashcard bookmark.');
    }
  };

  const handleSaveEdit = async () => {
    if (!activeCard) return;
    setActionError('');
    try {
      const updated = await apiRequest(`/flashcards/${activeCard.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ front: editFront, back: editBack }),
      });
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditing(false);
    } catch (err) {
      setActionError(err?.message || 'Failed to save flashcard edits.');
    }
  };

  const handleShuffle = () => {
    reviewSessionIdRef.current = createReviewSessionId();
    reviewedInSessionRef.current.clear();
    flippedCardIdRef.current = null;
    setCards((prev) => [...prev].sort(() => Math.random() - 0.5));
    setDirection(1);
    setCurrentIndex(0);
    setFlippedCardId(null);
  };

  const handleDelete = async (id) => {
    setActionError('');
    try {
      await apiRequest(`/flashcards/${id}`, { method: 'DELETE' });
      await loadFlashcards();
      window.dispatchEvent(new CustomEvent('pdfgpt:flashcard-reviewed'));
    } catch (err) {
      setActionError(err?.message || 'Failed to delete flashcard.');
    }
  };

  const slideVariants = {
    enter: (dir) =>
      disableFlipAnim
        ? { opacity: 1, x: 0 }
        : { opacity: 0, x: dir >= 0 ? 44 : -44, scale: 0.985 },
    center: { opacity: 1, x: 0, scale: 1 },
    exit: (dir) =>
      disableFlipAnim
        ? { opacity: 1, x: 0 }
        : { opacity: 0, x: dir >= 0 ? -44 : 44, scale: 0.985 },
  };

  const slideTransition = disableFlipAnim
    ? { duration: 0.01 }
    : {
        x: { type: 'spring', stiffness: 420, damping: 34, mass: 0.72 },
        opacity: { duration: 0.16, ease: 'easeOut' },
        scale: { duration: 0.18, ease: 'easeOut' },
      };

  return (
    <div className="space-y-6">
      <StudioHero
        badge="Active Recall"
        title="Flashcards Studio"
        description="Interactive 3D recall cards. Navigate with Previous/Next or arrow keys, and click or press Space to flip."
        illustration="flashcards"
        compact={cards.length > 0}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <GlassSelect
              value={selectedDeck}
              onChange={(e) => setSelectedDeck(e.target.value)}
            >
              <option value="">All Decks</option>
              {decks.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </GlassSelect>
            <button
              type="button"
              onClick={() => setDueOnly((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                dueOnly
                  ? 'bg-[#E8D8CA]/75 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)]'
                  : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
              }`}
            >
              {dueOnly ? 'Due Only' : 'All Cards'}
            </button>
            <button
              type="button"
              onClick={handleShuffle}
              className="px-3 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 hover:border-[#D95732] cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#D95732]" /> Shuffle
            </button>
          </div>
        }
      />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* 3D Flip Study Stage */}
        <div className="lg:col-span-2 space-y-4">
          {actionError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{actionError}</span>
              <button type="button" onClick={() => setActionError('')} className="underline cursor-pointer">Dismiss</button>
            </div>
          )}
          {!activeCard ? (
            <EmptyState
              icon={Layers}
              title="No flashcards in this view"
              description="Upload a document and generate flashcards from your notes using the panel on the right."
            />
          ) : (
            <div className="space-y-3.5">
              {/* Compact Deck Metadata & Progress Indicator Above Flashcard */}
              <div className="space-y-2 px-1">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
                  <span className="tabular-nums truncate">
                    Card <strong className="text-[var(--ink)]">{safeIndex + 1}</strong> of{' '}
                    <strong className="text-[var(--ink)]">{cards.length}</strong> • Deck:{' '}
                    <strong className="text-[var(--ink)]">{activeCard.deck_name}</strong>
                    {activeCard.topic ? ` • ${activeCard.topic}` : ''}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleBookmark}
                      aria-label="Bookmark flashcard"
                      aria-pressed={Boolean(activeCard.is_bookmarked)}
                      className={`cursor-pointer ${activeCard.is_bookmarked ? 'text-amber-500' : 'text-[var(--ink-secondary)] hover:text-amber-500'}`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditFront(activeCard.front);
                        setEditBack(activeCard.back);
                        setEditing((e) => !e);
                      }}
                      aria-label="Edit flashcard"
                      className="text-[var(--ink-secondary)] hover:text-[#D95732] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(activeCard.id)}
                      aria-label="Delete flashcard"
                      className="text-[var(--ink-secondary)] hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Compact Animated Progress Track */}
                <div
                  role="progressbar"
                  aria-label="Deck study progress"
                  aria-valuemin={1}
                  aria-valuemax={cards.length}
                  aria-valuenow={safeIndex + 1}
                  className="h-1.5 w-full rounded-full bg-[#E8D8CA]/75 dark:bg-[#2A2620] overflow-hidden"
                >
                  <motion.div
                    className="h-full rounded-full bg-[#D95732]"
                    initial={false}
                    animate={{ width: `${progressPct}%` }}
                    transition={
                      disableFlipAnim
                        ? { duration: 0.01 }
                        : { type: 'spring', stiffness: 260, damping: 28 }
                    }
                  />
                </div>
              </div>

              {editing ? (
                <div className="depth-level-2 rounded-[var(--radius-panel)] p-6 space-y-3 bg-[var(--surface)]">
                  <label className="text-xs font-semibold text-[var(--ink)] block">Front (Question)</label>
                  <textarea value={editFront} onChange={(e) => setEditFront(e.target.value)} rows={2} className="w-full p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-sm text-[var(--ink)]" />
                  <label className="text-xs font-semibold text-[var(--ink)] block">Back (Answer)</label>
                  <textarea value={editBack} onChange={(e) => setEditBack(e.target.value)} rows={3} className="w-full p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] text-sm text-[var(--ink)]" />
                  <button type="button" onClick={handleSaveEdit} className="px-4 py-2 rounded-xl spatial-primary-btn text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Check className="w-3.5 h-3.5" /> Save Card
                  </button>
                </div>
              ) : (
                <div className="relative overflow-hidden rounded-[24px]">
                  <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                    <motion.div
                      key={activeCard.id}
                      custom={direction}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={slideTransition}
                    >
                      {disableFlipAnim ? (
                        /* Non-animated alternative for Essential mode / reduced-motion */
                        <button
                          type="button"
                          aria-label="Flip flashcard"
                          onClick={toggleFlip}
                          className="w-full min-h-[18rem] max-h-[24rem] rounded-[24px] p-6 sm:p-8 flex flex-col justify-between gap-4 text-left bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-[var(--shadow-liquid-3)] cursor-pointer overflow-hidden"
                        >
                          <div className="flex items-center justify-between w-full text-xs shrink-0">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#E8D8CA]/80 dark:bg-[#2D2923] text-[#D95732] font-semibold uppercase">
                              {isCardFlipped ? 'Answer' : activeCard.difficulty || 'medium'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
                              <RotateCw className="w-3.5 h-3.5" /> Click or Space to flip
                            </span>
                          </div>
                          <div className={`w-full overflow-y-auto my-auto text-center text-[var(--ink)] ${isCardFlipped ? 'font-editorial text-xl sm:text-2xl font-semibold leading-relaxed' : 'font-display font-semibold text-lg sm:text-xl leading-snug'}`}>
                            {isCardFlipped ? activeCard.back : activeCard.front}
                          </div>
                          <div className="text-center w-full text-[11px] text-[var(--ink-secondary)] shrink-0">
                            {isCardFlipped
                              ? activeCard.source_page
                                ? `Source Page ${activeCard.source_page}`
                                : 'Workshop Notes'
                              : activeCard.topic || activeCard.deck_name}
                          </div>
                        </button>
                      ) : (
                        /* Genuine CSS 3D Flashcard Flip with opaque faces and backface-visibility: hidden */
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label="Flip flashcard"
                          onClick={toggleFlip}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              toggleFlip();
                            }
                          }}
                          className="flashcard-perspective h-72 sm:h-80 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[#D95732] rounded-[24px]"
                        >
                          <div
                            className={`flashcard-inner flashcard-transition h-full ${
                              isCardFlipped ? 'is-flipped' : ''
                            }`}
                          >
                            {/* Crisp Editorial Card Front Face */}
                            <div className="flashcard-face liquid-glass-surface liquid-variant-frosted rounded-[24px] p-6 sm:p-8 flex flex-col justify-between gap-3">
                              <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)] shrink-0">
                                <span className="px-2.5 py-0.5 rounded-full bg-[#E8D8CA]/80 dark:bg-[#2D2923] text-[#D95732] font-semibold uppercase">
                                  {activeCard.difficulty || 'medium'}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <RotateCw className="w-3.5 h-3.5" /> Click or Space to flip
                                </span>
                              </div>
                              <div className="overflow-y-auto my-auto px-1 text-center text-lg sm:text-xl font-display font-semibold text-[var(--ink)] leading-snug">
                                {activeCard.front}
                              </div>
                              <div className="text-center text-[11px] text-[var(--ink-secondary)] shrink-0">
                                {activeCard.topic || activeCard.deck_name || 'Workshop Notes'}
                              </div>
                            </div>

                            {/* Crisp Editorial Card Back Face */}
                            <div className="flashcard-face flashcard-back rounded-[24px] p-6 sm:p-8 flex flex-col justify-between gap-3 bg-[#FAF5EF] dark:bg-[#211F1B] border-2 border-[#D95732] shadow-[var(--shadow-liquid-3)]">
                              <div className="flex items-center justify-between text-xs shrink-0">
                                <span className="px-2.5 py-0.5 rounded-full bg-[#3E7B5E]/15 text-[#3E7B5E] dark:text-emerald-300 font-semibold uppercase">
                                  Answer
                                </span>
                                <span className="text-[var(--ink-secondary)]">Click or Space to flip</span>
                              </div>
                              <div className="overflow-y-auto my-auto px-1 text-center font-editorial text-xl sm:text-2xl font-semibold text-[var(--ink)] leading-relaxed">
                                {activeCard.back}
                              </div>
                              <div className="text-center text-[11px] text-[var(--ink-secondary)] tabular-nums shrink-0">
                                {activeCard.source_page ? `Source Page ${activeCard.source_page}` : 'Workshop Notes'}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
              )}

              {/* Clean Sequential Card Navigation Controls */}
              <nav aria-label="Flashcard navigation" className="grid grid-cols-3 items-center gap-3 pt-1">
                <motion.button
                  type="button"
                  whileTap={!isFirstCard && !disableFlipAnim ? { scale: 0.96 } : undefined}
                  disabled={isFirstCard}
                  onClick={handlePrevious}
                  aria-label="Previous flashcard"
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-xs sm:text-sm font-semibold text-[var(--ink)] hover:border-[#D95732] hover:text-[#D95732] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[var(--border-neutral)] disabled:hover:text-[var(--ink)] shadow-xs"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Previous</span>
                </motion.button>

                <div
                  aria-live="polite"
                  className="text-center font-mono text-xs sm:text-sm font-bold tabular-nums text-[var(--ink)] py-2 px-3 rounded-xl bg-[#E8D8CA]/55 dark:bg-[#2A2620] border border-[var(--border-neutral)]"
                >
                  {safeIndex + 1} / {cards.length}
                </div>

                <motion.button
                  type="button"
                  whileTap={!isLastCard && !disableFlipAnim ? { scale: 0.96 } : undefined}
                  disabled={isLastCard}
                  onClick={handleNext}
                  aria-label="Next flashcard"
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--surface-card)] border border-[var(--border-neutral)] text-xs sm:text-sm font-semibold text-[var(--ink)] hover:border-[#D95732] hover:text-[#D95732] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[var(--border-neutral)] disabled:hover:text-[var(--ink)] shadow-xs"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </motion.button>
              </nav>
            </div>
          )}
        </div>

        {/* AI Generator Panel */}
        <LiquidGlassSurface variant="frosted" className="rounded-[26px] p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-[var(--ink)]">Generate Deck from Notes</h2>
          <div>
            <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Deck Name</label>
            <GlassInput value={genDeckName} onChange={(e) => setGenDeckName(e.target.value)} />
          </div>
          <SpatialQuantityControl
            id="flashcards-gen-count"
            label="Card Count"
            value={genCount}
            onChange={setGenCount}
            min={1}
            max={25}
            presets={[4, 8, 12, 20]}
          />
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            <div className="text-xs font-semibold text-[var(--ink)]">Source Documents</div>
            {documents.map((d) => (
              <label key={d.id} className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={genDocs.includes(d.id)}
                  onChange={() =>
                    setGenDocs((p) => (p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id]))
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
            onClick={handleGenerate}
            icon={Plus}
            className="w-full"
          >
            {generating ? 'Generating...' : 'Generate Flashcards'}
          </LiquidWaveButton>
        </LiquidGlassSurface>
      </div>
    </div>
  );
}
