import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { AuthPage } from '../pages/AuthPage';
import { ResponseRenderer } from '../components/chat/ResponseRenderer';
import { EvidenceToolbar } from '../components/chat/EvidenceToolbar';
import { ALL_NAV_ITEMS, GlassNavigation, NAV_GROUPS } from '../components/liquid/GlassNavigation';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';
import { StudioHeroIllustration } from '../components/liquid/StudioHeroIllustration';
import { KnowledgeGraph2DFallback } from '../components/three/KnowledgeUniverse3D';
import { ProgressRing } from '../components/spatial/SpatialPrimitives';
import { OverviewPage } from '../pages/OverviewPage';
import { QuizStudioPage } from '../pages/QuizStudioPage';
import { FlashcardsPage } from '../pages/FlashcardsPage';
import { SettingsPage, BookmarksPage } from '../pages/PersonalPages';
import { DocumentsPage } from '../pages/DocumentsPage';
import { NotebooksPage } from '../pages/NotebooksPage';
import { AnalyticsPage } from '../pages/AnalyticsPage';

beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ status: 'healthy', groq_configured: false }),
    })
  );
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
});

describe('PDFGPT — Warm Editorial Research Studio Frontend', () => {
  it('renders Editorial AuthPage with Beyond Pages heading, subtitle, password visibility toggle, and Create Account', async () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </ThemeProvider>
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Beyond Pages\./i);
    expect(screen.getAllByText(/Beyond Pages\. Beyond Possibilities\./i).length).toBeGreaterThanOrEqual(1);

    const pwdInput = screen.getByLabelText('Password');
    expect(pwdInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /Show password/i }));
    expect(pwdInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));
    expect(screen.getByPlaceholderText('Alex Rivera')).toBeInTheDocument();

    // Switch back to Sign In and verify Forgot Password + Reset confirmation UI
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    fireEvent.click(screen.getByRole('button', { name: /Forgot password\?/i }));
    expect(screen.getByRole('button', { name: /Send Reset Link/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Have a reset token\?/i }));
    expect(screen.getByPlaceholderText('Paste token from reset email')).toBeInTheDocument();
  });

  it('renders SmookyDev 7-wave LiquidWaveButton CTA, StudioHeroIllustration, and ProgressRing', () => {
    const onClick = vi.fn();
    render(
      <ThemeProvider>
        <LiquidWaveButton onClick={onClick}>Generate Quiz</LiquidWaveButton>
        <StudioHeroIllustration variant="flashcards" forceCss />
        <ProgressRing value={84} label="Mastery" />
      </ThemeProvider>
    );
    const btn = screen.getByRole('button', { name: 'Generate Quiz' });
    expect(btn).toHaveClass('uiverse-stingray-btn');
    expect(btn.querySelectorAll('.uiverse-wave-layer')).toHaveLength(7);

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('DECK')).toBeInTheDocument();
    expect(screen.getByText('84')).toBeInTheDocument();
  });

  it('renders ResponseRenderer with GFM table, code copy, clickable citation, and XSS safety', () => {
    const onCitationClick = vi.fn();
    const citations = [
      { id: 'c1', document_id: 'doc-1', document_title: 'RAG Notes', page_number: 2, snippet: 'RRF formula k=60' },
    ];
    const { container } = render(
      <ResponseRenderer
        content={'| Metric | Value |\n| --- | --- |\n| k | 60 |\n\n[ \\text{RRF}(d) = \\sum_{i} \\frac{1}{60 + r_i(d)} ]\n\nHybrid retrieval uses RRF [Source 1]. <script>window.hacked=true</script>'}
        citations={citations}
        onCitationClick={onCitationClick}
      />
    );
    expect(screen.getByText('Metric')).toBeInTheDocument();
    expect(container.querySelector('.katex')).not.toBeNull();
    const btn = screen.getByRole('button', { name: /Source 1/i });
    fireEvent.click(btn);
    expect(onCitationClick).toHaveBeenCalledWith(citations[0], 0);
    expect(window.hacked).toBeUndefined();
  });

  it('toggles Source Evidence toolbar cleanly between collapsed rail and expanded passage inspector', () => {
    const citations = [
      { id: 'c1', document_id: 'doc-1', document_title: 'RAG Notes', page_number: 4, snippet: 'BM25 lexical ranker details' },
    ];
    function Wrapper() {
      const [open, setOpen] = React.useState(false);
      return (
        <EvidenceToolbar
          open={open}
          onToggle={setOpen}
          citations={citations}
          selectedKey="c1"
          onSelectKey={vi.fn()}
          onInspectDocument={vi.fn()}
        />
      );
    }
    render(<Wrapper />);
    fireEvent.click(screen.getByRole('button', { name: /Open Evidence/i }));
    expect(screen.getAllByText(/Source Evidence \(1\)/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/BM25 lexical ranker details/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getAllByRole('button', { name: /Collapse Evidence/i })[0]);
    expect(screen.queryByText(/BM25 lexical ranker details/i)).not.toBeInTheDocument();
  });

  it('renders compact grouped GlassNavigation with standalone Overview, 5 accordion groups, single-open rule, auto-expand, and collapsed popover', async () => {
    localStorage.removeItem('workshopai_nav_expanded_group');
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <GlassNavigation collapsed={false} setCollapsed={vi.fn()} mobileOpen={false} setMobileOpen={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(NAV_GROUPS).toHaveLength(5);
    expect(ALL_NAV_ITEMS).toHaveLength(16);

    const workspaceBtn = screen.getByRole('button', { name: 'Workspace' });
    const learningBtn = screen.getByRole('button', { name: 'Learning Tools' });
    expect(workspaceBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(workspaceBtn);
    expect(workspaceBtn).toHaveAttribute('aria-expanded', 'true');
    expect(localStorage.getItem('workshopai_nav_expanded_group')).toBe('workspace');

    // Single-open accordion: opening Learning Tools closes Workspace automatically
    fireEvent.click(learningBtn);
    expect(learningBtn).toHaveAttribute('aria-expanded', 'true');
    expect(workspaceBtn).toHaveAttribute('aria-expanded', 'false');
    expect(localStorage.getItem('workshopai_nav_expanded_group')).toBe('learning');
    unmount();

    // Auto-expand active group on /visual-lab and persist in localStorage
    const { unmount: unmountLab } = render(
      <MemoryRouter initialEntries={['/visual-lab']}>
        <GlassNavigation collapsed={false} setCollapsed={vi.fn()} mobileOpen={false} setMobileOpen={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: 'Visual Labs' })).toHaveAttribute('aria-expanded', 'true');
    unmountLab();

    // Icon-only collapsed mode opens floating popover submenu
    render(
      <MemoryRouter initialEntries={['/']}>
        <GlassNavigation collapsed={true} setCollapsed={vi.fn()} mobileOpen={false} setMobileOpen={vi.fn()} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Visual Labs' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Visual Labs menu' })).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Mind Maps' })).toBeInTheDocument();
  });

  it('renders clean OverviewPage without embedded AI Assistant and with all telemetry sections', async () => {
    localStorage.setItem('workshopnotes_token', 'test-token');
    global.fetch = vi.fn((url) => {
      const path = String(url);
      let body = { status: 'healthy', groq_configured: true, groq_primary_model: 'openai/gpt-oss-120b' };
      if (path.includes('/auth/me')) {
        body = { id: 'u1', full_name: 'Elena Vance', email: 'elena@example.com', knowledge_level: 'intermediate' };
      } else if (path.includes('/analytics/overview')) {
        body = {
          counts: { ready_documents: 2, total_pages: 14, conversations: 3, quiz_attempts: 2, quizzes: 2, due_flashcards: 4, flashcards: 12, notebooks: 1, topics_tracked: 5 },
          streak_days: 3,
          today_study_minutes: 30,
          daily_goal_minutes: 45,
          goal_completion_pct: 67,
          avg_quiz_score: 74,
          strong_topics: [{ topic: 'Hybrid RAG' }],
          weak_topics: [{ topic: 'Workshop Lab Exercises & Rules', subject: 'Workshop', mastery_score: 45, attempts: 4 }],
          recent_conversations: [{ id: 'c1', title: 'RRF Notes', mode: 'quick_answer' }],
        };
      } else if (path.includes('/documents')) {
        body = {
          items: [{ id: 'd1', title: 'Workshop Lab Rules.pdf', file_ext: '.pdf', page_count: 8, chunk_count: 24, subject: 'Workshop', status: 'ready' }],
        };
      } else if (path.includes('/study-plans')) {
        body = {
          items: [{ title: '7-Day Recovery', daily_minutes: 45, target_days: 7, plan: { days: [{ day: 1, focus_topic: 'Workshop Lab Exercises & Rules', tasks: [{ title: 'Drill', minutes: 20 }], total_minutes: 45 }] } }],
        };
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve(body),
      });
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <OverviewPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /Learning Overview/i })).toBeInTheDocument());
    expect(screen.getByText('Indexed passages')).toBeInTheDocument();
    expect(screen.getByText('Completed sessions')).toBeInTheDocument();
    expect(screen.getByText('Mastered topics')).toBeInTheDocument();
    expect(screen.getByText('Study streak')).toBeInTheDocument();
    expect(screen.getByText('Recent handouts')).toBeInTheDocument();
    expect(screen.getByText('Continue learning')).toBeInTheDocument();
    expect(screen.getByText('Guided recovery')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Learning Studios/i })).toBeInTheDocument();
    // Verify embedded AI Assistant input and model label were removed cleanly
    expect(screen.queryByPlaceholderText(/Ask a question/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Voice Tutor')).not.toBeInTheDocument();
    expect(screen.queryByText(/openai\/gpt-oss-120b/i)).not.toBeInTheDocument();
    localStorage.removeItem('workshopnotes_token');
  });

  it('verifies QuizStudioPage, FlashcardsPage custom quantity presets, 3D card flip, and 2D graph fallback', async () => {
    const onSelect = vi.fn();
    const { unmount: unmountGraph } = render(
      <KnowledgeGraph2DFallback
        nodes={[
          { id: 'n1', label: 'RAG Architecture', node_type: 'document', learning_status: {} },
          { id: 'n2', label: 'Reciprocal Rank Fusion', node_type: 'concept', learning_status: { is_weak: true } },
        ]}
        edges={[{ id: 'e1', source: 'n1', target: 'n2', relationship: 'contains' }]}
        selectedId="n1"
        onSelect={onSelect}
      />
    );
    fireEvent.click(screen.getByText('Reciprocal Rank Fusion').closest('g'));
    expect(onSelect).toHaveBeenCalled();
    unmountGraph();

    localStorage.setItem('workshopnotes_token', 'test-token');
    global.fetch = vi.fn((url) => {
      const path = String(url);
      let body = { items: [] };
      if (path.includes('/documents')) {
        body = { items: [{ id: 'd1', title: 'RAG Notes', status: 'ready' }] };
      } else if (path.includes('/flashcards')) {
        body = {
          items: [
            { id: 'f1', front: 'What is RRF?', back: 'Reciprocal Rank Fusion', difficulty: 'medium', deck_name: 'Workshop', topic: 'RAG', interval_days: 1, ease_factor: 2.5 },
          ],
          decks: ['Workshop'],
        };
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve(body),
      });
    });

    render(
      <ThemeProvider>
        <MemoryRouter>
          <QuizStudioPage />
          <FlashcardsPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    await waitFor(() => expect(screen.getByText('Configure Assessment')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: '10' }));
    expect(screen.getByLabelText('Questions')).toHaveValue(10);
    fireEvent.click(screen.getByRole('button', { name: '25m' }));
    expect(screen.getByLabelText('Duration (min)')).toHaveValue(25);

    await waitFor(() => expect(screen.getByText('What is RRF?')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: '12' }));
    expect(screen.getByLabelText('Card Count')).toHaveValue(12);
    fireEvent.click(screen.getByRole('button', { name: /Flip flashcard/i }));
    expect(screen.getByText('Reciprocal Rank Fusion')).toBeInTheDocument();
    localStorage.removeItem('workshopnotes_token');
  });

  it('verifies refined FlashcardsPage sequential Previous/Next navigation, keyboard shortcuts, flip reset, zero review calls, and Settings-only model label', async () => {
    localStorage.setItem('workshopnotes_token', 'test-token');
    const reviewCalls = [];
    const deck = [
      { id: 'c1', front: 'Question One?', back: 'Answer One!', difficulty: 'easy', deck_name: 'Core', topic: 'Basics', interval_days: 3, ease_factor: 2.5 },
      { id: 'c2', front: 'Question Two?', back: 'Answer Two!', difficulty: 'medium', deck_name: 'Core', topic: 'Search', interval_days: 6, ease_factor: 2.6 },
      { id: 'c3', front: 'Question Three?', back: 'Answer Three!', difficulty: 'hard', deck_name: 'Core', topic: 'Graphs', interval_days: 10, ease_factor: 2.7 },
    ];
    global.fetch = vi.fn((url) => {
      const path = String(url);
      let body = { items: [] };
      if (path.includes('/review')) reviewCalls.push(path);
      if (path.includes('/health')) {
        body = { status: 'healthy', groq_configured: true, groq_primary_model: 'openai/gpt-oss-120b' };
      } else if (path.includes('/auth/me')) {
        body = { id: 'u1', full_name: 'Elena Vance', email: 'elena@example.com', knowledge_level: 'intermediate', daily_study_minutes: 45 };
      } else if (path.includes('/documents')) {
        body = { items: [{ id: 'd1', title: 'RAG Notes', status: 'ready' }] };
      } else if (path.includes('/flashcards')) {
        body = { items: deck, decks: ['Core'] };
      }
      return Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve(body),
      });
    });

    const { unmount } = render(
      <ThemeProvider>
        <MemoryRouter>
          <FlashcardsPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    await waitFor(() => expect(screen.getByText('Question One?')).toBeInTheDocument());
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');

    // Removed SM-2 rating buttons and Interval/Ease scheduling metadata
    expect(screen.queryByRole('button', { name: /Again/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hard$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Good$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Easy$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Interval:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ease:/i)).not.toBeInTheDocument();

    const prevBtn = screen.getByRole('button', { name: 'Previous flashcard' });
    const nextBtn = screen.getByRole('button', { name: 'Next flashcard' });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    // Flip current card via Space keyboard shortcut
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(screen.getByLabelText('Flip flashcard').querySelector('.flashcard-inner')).toHaveClass('is-flipped');

    // Click Next -> resets flip & moves cleanly to card 2
    fireEvent.click(nextBtn);
    await waitFor(() => expect(screen.getByText('2 / 3')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Question Two?')).toBeInTheDocument());
    const cardTwoEl = screen.getByText('Question Two?').closest('[aria-label="Flip flashcard"]');
    expect(cardTwoEl.querySelector('.flashcard-inner')).not.toHaveClass('is-flipped');
    expect(prevBtn).not.toBeDisabled();

    // Rapid Next clicks beyond end stop at 3 / 3 without wrapping
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    await waitFor(() => expect(screen.getByText('3 / 3')).toBeInTheDocument());
    expect(nextBtn).toBeDisabled();
    expect(screen.getByText('Question Three?')).toBeInTheDocument();

    // Keyboard shortcuts: Left Arrow moves back; ignored while editing Deck Name input
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await waitFor(() => expect(screen.getByText('2 / 3')).toBeInTheDocument());
    const deckInput = screen.getByDisplayValue('Workshop Revision');
    deckInput.focus();
    fireEvent.keyDown(deckInput, { key: 'ArrowRight' });
    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    expect(reviewCalls).toHaveLength(0);
    unmount();

    // SettingsPage displays groq_primary_model explicitly
    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <SettingsPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );
    await waitFor(() => expect(screen.getByText(/openai\/gpt-oss-120b/i)).toBeInTheDocument());
    localStorage.removeItem('workshopnotes_token');
  });

  it('apiRequest rejects unexpected HTML, preserves multipart FormData boundary, and surfaces 413/422/503 errors', async () => {
    const { apiRequest } = await import('../api/client');

    // Unexpected HTML 200 (e.g., Vercel SPA fallback instead of backend JSON) rejected clearly
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: () => Promise.resolve('<!doctype html><html></html>'),
    });
    await expect(apiRequest('/documents')).rejects.toThrow(/Unexpected HTML response/i);

    // 422 array detail parsed cleanly
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 422,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ detail: [{ msg: 'Encrypted PDF detected' }] }),
    });
    await expect(apiRequest('/documents/upload', { method: 'POST' })).rejects.toThrow(/Encrypted PDF detected/i);

    // 503 gateway outage mapped cleanly
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: new Headers({ 'content-type': 'text/html' }),
      text: () => Promise.resolve('<h1>Service Unavailable</h1>'),
    });
    await expect(apiRequest('/health')).rejects.toThrow(/503/);

    // FormData upload omits JSON Content-Type so browser keeps multipart boundary
    const fd = new FormData();
    fd.append('subject', 'RAG');
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ uploaded: [], duplicates: [] }),
    });
    await apiRequest('/documents/upload', { method: 'POST', body: fd });
    const [, initArg] = global.fetch.mock.calls[0];
    expect(initArg.headers.has('Content-Type')).toBe(false);
  });

  it('apiRequest omits Content-Type on GET, retries safe GETs without clearing JWT, never blindly retries POST, and clears token only on 401', async () => {
    const { apiRequest, getApiDiagnostics, setAuthToken, getAuthToken } = await import('../api/client');
    setAuthToken('jwt-secret-should-not-clear-on-transient');

    // GET request must NOT attach Content-Type: application/json, and recovers via bounded retry
    global.fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ items: [{ id: 'd1' }] }),
      });

    const docs = await apiRequest('/documents', { retryBaseDelayMs: 5 });
    expect(docs.items).toHaveLength(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[0][1].headers.has('Content-Type')).toBe(false);
    expect(getAuthToken()).toBe('jwt-secret-should-not-clear-on-transient');

    // Non-idempotent POST must NEVER blindly retry on network failure
    global.fetch = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(
      apiRequest('/documents/upload', { method: 'POST', body: new FormData(), retryBaseDelayMs: 5 })
    ).rejects.toMatchObject({ category: 'NETWORK_OR_CORS', status: 0 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(getAuthToken()).toBe('jwt-secret-should-not-clear-on-transient');

    // Confirmed 401 clears token
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ detail: 'Invalid token' }),
    });
    await expect(apiRequest('/auth/me')).rejects.toMatchObject({ status: 401, category: 'AUTH' });
    expect(getAuthToken()).toBe('');

    const diags = getApiDiagnostics();
    expect(diags.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(diags)).not.toContain('jwt-secret-should-not-clear-on-transient');
  });

  it('createSequentialPoller prevents overlapping executions, pauses while hidden, and resumes on visibility recovery', async () => {
    const { createSequentialPoller } = await import('../api/client');

    let inFlight = 0;
    let maxConcurrent = 0;
    let runs = 0;

    const poller = createSequentialPoller({
      intervalMs: 15,
      maxBackoffMs: 60,
      runImmediately: true,
      task: async () => {
        runs += 1;
        inFlight += 1;
        maxConcurrent = Math.max(maxConcurrent, inFlight);
        await new Promise((r) => setTimeout(r, 25));
        inFlight -= 1;
        return true;
      },
    });

    await new Promise((r) => setTimeout(r, 95));
    expect(runs).toBeGreaterThanOrEqual(2);
    expect(maxConcurrent).toBe(1);

    // Pause when tab hidden, resume immediately on visibilitychange -> visible
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const pausedRuns = runs;
    await new Promise((r) => setTimeout(r, 55));
    expect(runs - pausedRuns).toBeLessThanOrEqual(1);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(runs).toBeGreaterThan(pausedRuns));

    poller.stop();
  });

  it('DocumentsPage clears stale connection error banner on recovery while preserving doc error_message', async () => {
    localStorage.setItem('workshopnotes_token', 'tok-docs-recover');
    let failNextDocs = true;
    global.fetch = vi.fn((url) => {
      if (String(url).includes('/auth/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ user: { id: 'u1', full_name: 'Student', email: 's@example.com' } }),
        });
      }
      if (String(url).includes('/documents')) {
        if (failNextDocs) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({
              items: [
                {
                  id: 'd-fail',
                  title: 'Corrupt Handout',
                  subject: 'ML',
                  file_ext: '.pdf',
                  status: 'failed',
                  error_message: 'Encrypted PDF cannot be indexed',
                  page_count: 1,
                  word_count: 0,
                  chunk_count: 0,
                },
              ],
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ status: 'healthy' }),
      });
    });

    // Offline at first fetch -> immediate error banner without waiting 3 backoff attempts
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false });
    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <DocumentsPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(screen.getByText(/appear to be offline/i)).toBeInTheDocument(), { timeout: 4000 });

    // Connection recovers -> online event refreshes cleanly, removes stale connection banner, keeps doc error card
    failNextDocs = false;
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
    window.dispatchEvent(new Event('online'));

    await waitFor(() => expect(screen.getByText('Corrupt Handout')).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText(/appear to be offline/i)).not.toBeInTheDocument());
    expect(screen.getByText('Encrypted PDF cannot be indexed')).toBeInTheDocument();
    localStorage.removeItem('workshopnotes_token');
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
  });

  it('prepareStableUploadFiles clones bytes into stable Blob with original filename, validates 25MB limit and unreadable SAF files, and preserves multipart boundary', async () => {
    const {
      prepareStableUploadFiles,
      buildUploadFormData,
      uploadStableDocuments,
      MAX_UPLOAD_BYTES,
    } = await import('../utils/fileUpload');

    // 1. Clones File bytes into a fresh Blob (different object ref) & preserves name/MIME
    const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
    const originalFile = new File([pdfBytes], 'Samsung_Notes_Lecture.pdf', { type: 'application/pdf' });
    const prepared = await prepareStableUploadFiles([originalFile]);
    expect(prepared).toHaveLength(1);
    expect(prepared[0].blob).toBeInstanceOf(Blob);
    expect(prepared[0].blob).not.toBe(originalFile);
    expect(prepared[0].name).toBe('Samsung_Notes_Lecture.pdf');
    expect(prepared[0].type).toBe('application/pdf');
    expect(prepared[0].size).toBe(pdfBytes.byteLength);

    const fd = buildUploadFormData(prepared, 'Neural Networks');
    const uploadedEntry = fd.get('files');
    expect(uploadedEntry).toBeInstanceOf(Blob);
    expect(uploadedEntry.name).toBe('Samsung_Notes_Lecture.pdf');
    expect(fd.get('subject')).toBe('Neural Networks');

    // 2. Rejects NotReadableError / Android Google Drive SAF handle failures without fetch
    global.fetch = vi.fn();
    const unreadableFile = {
      name: 'drive_handout.pdf',
      size: 2048,
      type: 'application/pdf',
      arrayBuffer: () => Promise.reject(Object.assign(new Error('Permission revoked'), { name: 'NotReadableError' })),
    };
    await expect(uploadStableDocuments({ fileList: [unreadableFile], subject: 'ML' })).rejects.toThrow(
      /save a local copy/i
    );
    expect(global.fetch).not.toHaveBeenCalled();

    // 3. Rejects files exceeding 25 MB limit cleanly without fetch
    const hugeFile = {
      name: 'oversized_deck.pdf',
      size: MAX_UPLOAD_BYTES + 1,
      type: 'application/pdf',
      arrayBuffer: vi.fn(),
    };
    await expect(uploadStableDocuments({ fileList: [hugeFile], subject: 'ML' })).rejects.toThrow(/25 MB/i);
    expect(hugeFile.arrayBuffer).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();

    // 4. Rejects empty / 0-byte files cleanly
    const emptyFile = new File([], 'empty_download.txt', { type: 'text/plain' });
    await expect(uploadStableDocuments({ fileList: [emptyFile], subject: 'ML' })).rejects.toThrow(
      /empty or could not be accessed/i
    );

    // 5. Batches >3 files sequentially and merges uploaded + duplicates without Content-Type header override
    global.fetch = vi.fn().mockImplementation((_url, init) => {
      expect(init.headers.has('Content-Type')).toBe(false);
      expect(init.body).toBeInstanceOf(FormData);
      const count = init.body.getAll('files').length;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () =>
          Promise.resolve({
            uploaded: Array.from({ length: count }, (_, idx) => ({ id: `u-${idx}` })),
            duplicates: [],
          }),
      });
    });
    const batchFiles = ['a.txt', 'b.txt', 'c.txt', 'd.txt'].map(
      (n) => new File(['hello notes'], n, { type: 'text/plain' })
    );
    const merged = await uploadStableDocuments({ fileList: batchFiles, subject: 'Workshop' });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(merged.uploaded).toHaveLength(4);
  });

  it('NotebooksPage surfaces Study Guide errors visibly, streams progress stages, saves note to active notebook, and switches to Markdown preview', async () => {
    localStorage.setItem('workshopnotes_token', 'tok-nb-test');
    let failGeneration = true;

    global.fetch = vi.fn((url, init) => {
      const u = String(url);
      if (u.includes('/auth/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ user: { id: 'u1', full_name: 'Student', email: 's@example.com' } }),
        });
      }
      if (u.includes('/health')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ status: 'healthy' }),
        });
      }
      if (u.includes('/notebooks?') || u.endsWith('/notebooks')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({
              items: [{ id: 'nb-1', title: 'Exam Binder', subject: 'ML', folder: 'Finals', note_count: 0 }],
            }),
        });
      }
      if (u.includes('/documents?status=ready')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ items: [{ id: 'doc-1', title: 'Lecture 1 PDF', status: 'ready' }] }),
        });
      }
      if (u.includes('/notebooks/nb-1/notes')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ items: [] }),
        });
      }
      if (u.includes('/summaries/generate/stream') && init?.method === 'POST') {
        if (failGeneration) {
          return Promise.resolve({
            ok: false,
            status: 429,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: () => Promise.resolve({ detail: 'Groq quota limit reached temporarily.' }),
          });
        }
        const sseText = [
          'event: stage\ndata: {"stage":"retrieving","label":"Retrieving source documents"}\n\n',
          'event: stage\ndata: {"stage":"generating","label":"Generating study material"}\n\n',
          'event: result\ndata: ' +
            JSON.stringify({
              title: 'Study Guide: Lecture 1 PDF',
              content: '## Core Takeaways\nGradient descent minimizes MSE [Source 1].',
              model_used: 'openai/gpt-oss-120b',
              is_fallback: false,
              saved_note: {
                id: 'note-gen-1',
                notebook_id: 'nb-1',
                title: 'Study Guide: Lecture 1 PDF',
                content: '## Core Takeaways\nGradient descent minimizes MSE [Source 1].',
                note_type: 'study_guide',
              },
            }) +
            '\n\n',
        ].join('');
        const enc = new TextEncoder().encode(sseText);
        let sent = false;
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'text/event-stream' }),
          body: {
            getReader: () => ({
              read: () => {
                if (!sent) {
                  sent = true;
                  return Promise.resolve({ done: false, value: enc });
                }
                return Promise.resolve({ done: true, value: undefined });
              },
            }),
          },
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({}),
      });
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter>
            <NotebooksPage />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(screen.getByText('Exam Binder')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Lecture 1 PDF')).toBeInTheDocument());

    const genBtn = screen.getByRole('button', { name: 'Generate Notes' });
    fireEvent.click(genBtn);
    await waitFor(() => expect(screen.getByText(/Groq quota limit reached/i)).toBeInTheDocument());

    // Now succeed -> updates note list, renders in Markdown preview immediately
    failGeneration = false;
    fireEvent.click(genBtn);
    await waitFor(() => expect(screen.getByText(/Gradient descent minimizes MSE/i)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getAllByText('Study Guide: Lecture 1 PDF').length).toBeGreaterThanOrEqual(1);
    localStorage.removeItem('workshopnotes_token');
  });

  it('FlashcardsPage auto-tracks unique flip completions with bounded retry without SM-2 rating calls, and syncs BookmarksPage & AnalyticsPage', async () => {
    localStorage.setItem('workshopnotes_token', 'tok-fc-sync');
    const sessionCompleteCalls = [];
    const sm2ReviewCalls = [];
    let transientFailNext = true;

    const cardsState = [
      { id: 'fc-1', front: 'Card 1 Q', back: 'Card 1 A', deck_name: 'ML Deck', topic: 'T1', difficulty: 'easy', is_bookmarked: true },
      { id: 'fc-2', front: 'Card 2 Q', back: 'Card 2 A', deck_name: 'ML Deck', topic: 'T2', difficulty: 'medium', is_bookmarked: false },
    ];
    let docBookmarks = [
      { id: 'bm-doc-1', document_id: 'doc-1', document_title: 'ML PDF', page_number: 2, title: 'ML PDF — Page 2', excerpt: 'Gradient clipping' },
    ];

    global.fetch = vi.fn((url, init) => {
      const u = String(url);
      if (u.includes('/session-complete') && init?.method === 'POST') {
        sessionCompleteCalls.push({ url: u, body: JSON.parse(init.body) });
        if (transientFailNext) {
          transientFailNext = false;
          return Promise.resolve({
            ok: false,
            status: 503,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: () => Promise.resolve({ detail: 'Temporary 503' }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ recorded: true, duplicate: false, reviewed_at: new Date().toISOString() }),
        });
      }
      if (u.endsWith('/review')) {
        sm2ReviewCalls.push(u);
      }
      if (u.includes('/flashcards?bookmarked_only=true')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ items: cardsState.filter((c) => c.is_bookmarked), decks: ['ML Deck'] }),
        });
      }
      if (u.includes('/flashcards/') && init?.method === 'PATCH') {
        const cardId = u.split('/flashcards/')[1].split('?')[0];
        const patch = JSON.parse(init.body);
        const idx = cardsState.findIndex((c) => c.id === cardId);
        if (idx >= 0) cardsState[idx] = { ...cardsState[idx], ...patch };
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve(cardsState[idx]),
        });
      }
      if (u.includes('/flashcards')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ items: cardsState, decks: ['ML Deck'] }),
        });
      }
      if (u.includes('/bookmarks/')) {
        const bmId = u.split('/bookmarks/')[1];
        docBookmarks = docBookmarks.filter((b) => b.id !== bmId);
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ deleted: true }),
        });
      }
      if (u.includes('/bookmarks')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ items: docBookmarks }),
        });
      }
      if (u.includes('/analytics/overview')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({
              counts: { flashcards: 2, unique_flashcards_reviewed: 2, flashcard_reviews: 2, due_flashcards: 2, rated_flashcard_reviews: 0, quiz_attempts: 0 },
              review_completion_pct: 100,
              flashcard_retention_pct: null,
              deck_completion: [{ deck_name: 'ML Deck', total_cards: 2, reviewed_cards: 2, due_cards: 2, completion_pct: 100 }],
              quiz_trend: [],
              topic_performance: [],
              activity_series: [],
              weak_topics: [],
              strong_topics: [],
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ items: [] }),
      });
    });

    const { unmount: unmountFc } = render(
      <ThemeProvider>
        <MemoryRouter>
          <FlashcardsPage />
        </MemoryRouter>
      </ThemeProvider>
    );
    await waitFor(() => expect(screen.getByText('Card 1 Q')).toBeInTheDocument());

    // Flip card 1 -> retries after transient 503 & succeeds once; unflip & re-flip does NOT double-submit
    fireEvent.click(screen.getByRole('button', { name: /Flip flashcard/i }));
    await waitFor(() => expect(sessionCompleteCalls).toHaveLength(2), { timeout: 2500 });
    fireEvent.click(screen.getByRole('button', { name: /Flip flashcard/i }));
    fireEvent.click(screen.getByRole('button', { name: /Flip flashcard/i }));
    await new Promise((r) => setTimeout(r, 80));
    expect(sessionCompleteCalls).toHaveLength(2);

    // Move to final card 2 and flip -> automatically records final card without needing Next
    fireEvent.click(screen.getByRole('button', { name: 'Next flashcard' }));
    await waitFor(() => expect(screen.getByText('Card 2 Q')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Card 2 Q').closest('[aria-label="Flip flashcard"]'));
    await waitFor(() => expect(sessionCompleteCalls).toHaveLength(3));
    expect(sm2ReviewCalls).toHaveLength(0);
    unmountFc();

    // BookmarksPage displays both Document Bookmark and Bookmarked Flashcard, and removing flashcard bookmark syncs cleanly
    const { unmount: unmountBm } = render(
      <ThemeProvider>
        <MemoryRouter>
          <BookmarksPage />
        </MemoryRouter>
      </ThemeProvider>
    );
    await waitFor(() => expect(screen.getByText('ML PDF — Page 2')).toBeInTheDocument());
    expect(screen.getByText('Card 1 Q')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove flashcard bookmark' }));
    await waitFor(() => expect(screen.queryByText('Card 1 Q')).not.toBeInTheDocument());
    expect(cardsState[0].is_bookmarked).toBe(false);
    unmountBm();

    // AnalyticsPage displays real 100% completion and does NOT fabricate retention accuracy
    render(
      <ThemeProvider>
        <MemoryRouter>
          <AnalyticsPage />
        </MemoryRouter>
      </ThemeProvider>
    );
    await waitFor(() => expect(screen.getAllByText('100%').length).toBeGreaterThanOrEqual(2));
    expect(screen.getByText(/2\/2 unique/i)).toBeInTheDocument();
    expect(screen.getByText(/Assessed retention: Not assessed/i)).toBeInTheDocument();
    expect(screen.getByText('Flashcard Deck Completion')).toBeInTheDocument();
    localStorage.removeItem('workshopnotes_token');
  });
});
