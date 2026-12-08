import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Play,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { DepthSurface, ProgressRing, SpatialQuantityControl } from '../components/spatial/SpatialPrimitives';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput, GlassSelect } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

const QUESTION_TYPE_OPTIONS = [
  { id: 'mcq', label: 'Multiple Choice' },
  { id: 'true_false', label: 'True / False' },
  { id: 'fill_blank', label: 'Fill in Blanks' },
  { id: 'short_answer', label: 'Short Answer' },
  { id: 'long_answer', label: 'Long Answer' },
  { id: 'programming', label: 'Programming' },
  { id: 'scenario', label: 'Scenario-Based' },
  { id: 'viva', label: 'Viva Questions' },
];

export function QuizStudioPage({ examMode = false }) {
  const [documents, setDocuments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [attempts, setAttempts] = useState([]);

  const [title, setTitle] = useState(examMode ? 'Timed Mock Examination' : 'Workshop Practice Quiz');
  const [subject] = useState('AI & Computer Science');
  const [difficulty, setDifficulty] = useState(examMode ? 'hard' : 'medium');
  const [numQuestions, setNumQuestions] = useState(examMode ? 8 : 5);
  const [timeLimit, setTimeLimit] = useState(examMode ? 25 : 15);
  const [topic, setTopic] = useState('');
  const [selectedDocs, setSelectedDocs] = useState([]);
  const [selectedTypes, setSelectedTypes] = useState(
    examMode ? ['mcq', 'short_answer', 'scenario', 'viva'] : ['mcq', 'true_false', 'short_answer']
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const [activeQuiz, setActiveQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [evaluation, setEvaluation] = useState(null);

  useEffect(() => {
    setTitle(examMode ? 'Timed Mock Examination' : 'Workshop Practice Quiz');
    setDifficulty(examMode ? 'hard' : 'medium');
    setNumQuestions(examMode ? 8 : 5);
    setTimeLimit(examMode ? 25 : 15);
  }, [examMode]);

  const loadData = useCallback(async () => {
    const [dRes, qRes, aRes] = await Promise.all([
      apiRequest('/documents?status=ready'),
      apiRequest('/quizzes'),
      apiRequest('/quizzes/attempts/history'),
    ]);
    setDocuments(dRes.items || []);
    setQuizzes(qRes.items || []);
    setAttempts(aRes.items || []);
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  useEffect(() => {
    if (!activeQuiz || evaluation) return;
    const id = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [activeQuiz, evaluation]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError('');
    setGenerating(true);
    try {
      const quiz = await apiRequest('/quizzes/generate', {
        method: 'POST',
        body: JSON.stringify({
          title,
          subject,
          difficulty,
          num_questions: Number(numQuestions),
          question_types: selectedTypes.length ? selectedTypes : ['mcq'],
          document_ids: selectedDocs,
          topic,
          time_limit_minutes: Number(timeLimit),
        }),
      });
      setActiveQuiz(quiz);
      setAnswers({});
      setEvaluation(null);
      setElapsedSeconds(0);
      setSecondsLeft((quiz.time_limit_minutes || 15) * 60);
      loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleStartExisting = async (quizId) => {
    const quiz = await apiRequest(`/quizzes/${quizId}`);
    setActiveQuiz(quiz);
    setAnswers({});
    setEvaluation(null);
    setElapsedSeconds(0);
    setSecondsLeft((quiz.time_limit_minutes || 15) * 60);
  };

  const handleSubmit = async () => {
    if (!activeQuiz || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiRequest(`/quizzes/${activeQuiz.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers, duration_seconds: elapsedSeconds }),
      });
      setEvaluation(res);
      loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuiz = async (id) => {
    await apiRequest(`/quizzes/${id}`, { method: 'DELETE' });
    loadData();
  };

  const toggleType = (id) => {
    setSelectedTypes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      <StudioHero
        badge={examMode ? 'Timed Simulation Mode' : 'Adaptive Assessment Engine'}
        title={examMode ? 'Timed Exam Preparation' : 'Quiz Lab'}
        description="Generate source-grounded assessments across 8 formats with exact custom question quantities, deterministic scoring, and evidence references."
        illustration="quiz"
        compact={Boolean(activeQuiz)}
        actions={
          activeQuiz ? (
            <button
              type="button"
              onClick={() => {
                setActiveQuiz(null);
                setEvaluation(null);
              }}
              className="px-4 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] cursor-pointer"
            >
              Back to Generator
            </button>
          ) : null
        }
      />

      {!activeQuiz ? (
        <div className="grid lg:grid-cols-3 gap-6">
          <form onSubmit={handleGenerate} className="lg:col-span-2 liquid-glass-surface liquid-variant-frosted rounded-[26px] p-6 space-y-4">
            <h2 className="font-display font-bold text-base text-[var(--ink)]">Configure Assessment</h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Quiz / Exam Title</label>
                <GlassInput value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-[var(--ink)] block mb-1">Topic Focus (optional)</label>
                <GlassInput
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Hybrid Retrieval, BST..."
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="quiz-difficulty" className="text-xs font-semibold text-[var(--ink)] block mb-1">Difficulty</label>
                <GlassSelect
                  id="quiz-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full"
                >
                  <option value="easy">Easy — Core fundamentals</option>
                  <option value="medium">Medium — Applied comprehension</option>
                  <option value="hard">Hard — Analytical mastery</option>
                </GlassSelect>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <SpatialQuantityControl
                  id="quiz-num-questions"
                  label="Questions"
                  value={numQuestions}
                  onChange={setNumQuestions}
                  min={1}
                  max={25}
                  presets={[3, 5, 10, 15]}
                />
                <SpatialQuantityControl
                  id="quiz-time-limit"
                  label="Duration (min)"
                  value={timeLimit}
                  onChange={setTimeLimit}
                  min={1}
                  max={180}
                  unit="m"
                  presets={[10, 15, 25, 45]}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--ink)] block mb-2">Question Types</label>
              <div className="flex flex-wrap gap-2">
                {QUESTION_TYPE_OPTIONS.map((qt) => (
                  <button
                    key={qt.id}
                    type="button"
                    onClick={() => toggleType(qt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selectedTypes.includes(qt.id)
                        ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)] font-semibold'
                        : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {qt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--ink)] block mb-2">
                Source Documents ({selectedDocs.length ? `${selectedDocs.length} selected` : 'All ready documents'})
              </label>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                {documents.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setSelectedDocs((p) => (p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id]))
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs border cursor-pointer ${
                      selectedDocs.includes(d.id)
                        ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)] font-semibold'
                        : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {d.title}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <LiquidWaveButton
              type="submit"
              disabled={generating || documents.length === 0}
              icon={Play}
            >
              {generating ? 'Generating Grounded Questions...' : 'Generate Quiz'}
            </LiquidWaveButton>
          </form>

          <div className="space-y-4">
            <DepthSurface level={2} className="p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[var(--ink)]">Saved Quizzes</h3>
              {quizzes.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">No quizzes generated yet.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {quizzes.map((q) => (
                    <div key={q.id} className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--ink)] truncate">{q.title}</div>
                        <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                          {q.total_questions} Qs • {q.difficulty} {q.last_score_pct !== null ? `• Last: ${q.last_score_pct}%` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartExisting(q.id)}
                          className="p-1.5 rounded-lg bg-[#D95732]/15 text-[#D95732] cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuiz(q.id)}
                          className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </DepthSurface>

            <DepthSurface level={1} className="p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[var(--ink)]">Recent Attempts</h3>
              {attempts.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">Complete a quiz to track score history.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {attempts.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border-neutral)] flex items-center justify-between text-xs">
                      <span className="truncate text-[var(--ink)]">{a.quiz_title}</span>
                      <span className={`font-bold tabular-nums ${a.score_pct >= 70 ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {a.score_pct}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </DepthSurface>
          </div>
        </div>
      ) : (
        /* Active Quiz Runner with Dimensional Question Panels */
        <DepthSurface level={2} className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-neutral)] pb-4">
            <div>
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">{activeQuiz.title}</h2>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {activeQuiz.total_questions} questions • Difficulty: {activeQuiz.difficulty}
              </p>
            </div>
            {!evaluation ? (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-sm font-mono tabular-nums text-[var(--ink)] font-semibold">
                <Clock className="w-4 h-4 text-[#D95732]" /> {formatTimer(secondsLeft)}
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <ProgressRing value={evaluation.score_pct} size={76} strokeWidth={7} label="Score" />
                <div className="px-4 py-2 rounded-xl bg-emerald-500/18 border border-emerald-500/35 text-sm font-bold text-[var(--ink)] tabular-nums inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-300" /> {evaluation.correct_count}/{evaluation.total_count} Correct
                </div>
              </div>
            )}
          </div>

          {evaluation?.has_ai_estimates && (
            <div className="p-3 rounded-xl bg-[var(--amber)]/30 border border-amber-500/40 text-xs text-[var(--ink)]">
              Note: Subjective answers include an AI-generated grading estimate for study guidance, not an official institutional grade.
            </div>
          )}

          <div className="space-y-5">
            {activeQuiz.questions.map((q) => {
              const evItem = evaluation?.results?.find((r) => r.question_id === q.id);
              return (
                <div key={q.id} className="depth-level-1 rounded-2xl p-5 space-y-3 bg-[var(--surface-muted)]/60">
                  <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
                    <span>
                      Q{q.question_index} • {q.question_type.replace(/_/g, ' ').toUpperCase()} • Topic:{' '}
                      <strong className="text-[var(--ink)]">{q.topic}</strong>
                    </span>
                    {q.source_page && <span className="tabular-nums">Source Page {q.source_page}</span>}
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-[var(--ink)]">{q.prompt}</p>

                  {q.options?.length > 0 ? (
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt) => {
                        const isSelected = answers[q.id] === opt;
                        return (
                          <label
                            key={opt}
                            className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-[#E8D8CA]/80 dark:bg-[#2D2923] border-[#D95732] text-[var(--ink)] font-semibold shadow-sm -translate-y-0.5'
                                : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink)] hover:border-[#D95732]/60'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              disabled={Boolean(evaluation)}
                              checked={isSelected}
                              onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                              className="accent-[#D95732]"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <textarea
                      rows={q.question_type === 'long_answer' || q.question_type === 'programming' ? 4 : 2}
                      disabled={Boolean(evaluation)}
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                      placeholder="Type your answer..."
                      className="w-full p-3 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-sm text-[var(--ink)] focus:outline-none focus:border-[#D95732]"
                    />
                  )}

                  {evItem && (
                    <div
                      className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                        evItem.is_correct
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-[var(--ink)]'
                          : 'bg-rose-500/10 border-rose-500/35 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      <div className="font-semibold flex items-center gap-1.5 tabular-nums">
                        {evItem.is_correct ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                        <span>
                          {evItem.is_correct ? 'Correct' : 'Needs Review'} ({Math.round(evItem.score * 100)}%)
                        </span>
                      </div>
                      <div>Expected: <strong>{evItem.correct_answer}</strong></div>
                      <div>{evItem.feedback}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!evaluation && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="px-6 py-3 rounded-xl spatial-primary-btn text-sm font-semibold cursor-pointer"
              >
                {submitting ? 'Evaluating Answers...' : 'Submit Assessment'}
              </button>
            </div>
          )}
        </DepthSurface>
      )}
    </div>
  );
}
