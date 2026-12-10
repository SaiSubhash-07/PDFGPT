import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Award, BarChart3, CheckCircle2, Flame, Layers, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { EmptyState, SkeletonCard } from '../components/common/SkeletonLoader';
import { DepthSurface, ProgressRing } from '../components/spatial/SpatialPrimitives';
import { StudioHero } from '../components/liquid/StudioHero';
import { GlassInput } from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

export function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // RAG Evaluation Lab state (queries real /api/documents/search endpoint)
  const [evalQuery, setEvalQuery] = useState('What formula does Reciprocal Rank Fusion use?');
  const [evalResult, setEvalResult] = useState(null);
  const [evaluating, setEvaluating] = useState(false);

  const refreshOverview = useCallback(() => {
    return apiRequest('/analytics/overview')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void refreshOverview();
    const onReviewed = () => void refreshOverview();
    const onVisibility = () => {
      if (!document.hidden) void refreshOverview();
    };
    window.addEventListener('pdfgpt:flashcard-reviewed', onReviewed);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pdfgpt:flashcard-reviewed', onReviewed);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshOverview]);

  const runRagEval = async (e) => {
    e.preventDefault();
    if (!evalQuery.trim()) return;
    setEvaluating(true);
    const t0 = performance.now();
    try {
      const res = await apiRequest('/documents/search', {
        method: 'POST',
        body: JSON.stringify({ query: evalQuery.trim(), top_k: 5 }),
      });
      setEvalResult({
        latencyMs: Math.round(performance.now() - t0),
        hits: res.results || [],
      });
    } finally {
      setEvaluating(false);
    }
  };

  if (loading) {
    return (
      <div className="grid md:grid-cols-2 gap-5">
        <SkeletonCard lines={4} />
        <SkeletonCard lines={4} />
      </div>
    );
  }

  const counts = data?.counts || {};

  return (
    <div className="space-y-6">
      <StudioHero
        badge="Telemetry & Retrieval Benchmarks"
        title="Learning Analytics & RAG Evaluation Lab"
        description="Verified telemetry from quiz attempts, flashcard reviews, and live hybrid retrieval benchmarks."
        illustration="quiz"
        compact
      />

      {/* KPI Row with Tabular Numerals and Progress Ring */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <DepthSurface level={2} className="p-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[var(--ink-secondary)]">Quiz Accuracy</div>
            <div className="text-2xl font-display font-bold tabular-nums text-[var(--ink)] mt-1">
              {data?.avg_quiz_score !== null && data?.avg_quiz_score !== undefined ? `${data.avg_quiz_score}%` : '—'}
            </div>
            <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums mt-1">{counts.quiz_attempts || 0} completed</div>
          </div>
          <ProgressRing value={data?.avg_quiz_score || 0} size={68} strokeWidth={7} label="" />
        </DepthSurface>

        <DepthSurface level={2} className="p-4">
          <div className="text-xs text-[var(--ink-secondary)]">Flashcard Review</div>
          <div className="text-2xl font-display font-bold tabular-nums text-[var(--ink)] mt-1">
            {counts.flashcards ? `${data?.review_completion_pct ?? 0}%` : '—'}
          </div>
          <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums mt-1">
            {counts.unique_flashcards_reviewed || 0}/{counts.flashcards || 0} unique • {counts.flashcard_reviews || 0} total • {counts.due_flashcards || 0} due
          </div>
          <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums mt-0.5">
            {data?.flashcard_retention_pct !== null && data?.flashcard_retention_pct !== undefined
              ? `Assessed retention: ${data.flashcard_retention_pct}%`
              : 'Assessed retention: Not assessed'}
          </div>
        </DepthSurface>

        <DepthSurface level={2} className="p-4">
          <div className="text-xs text-[var(--ink-secondary)]">Study Streak</div>
          <div className="text-2xl font-display font-bold tabular-nums text-[var(--ink)] mt-1 flex items-center gap-1.5">
            <Flame className="w-5 h-5 text-amber-500" /> {data?.streak_days || 0}d
          </div>
          <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums mt-1">Goal: {data?.goal_completion_pct || 0}% today</div>
        </DepthSurface>

        <DepthSurface level={2} className="p-4">
          <div className="text-xs text-[var(--ink-secondary)]">Assessed Weak Topics</div>
          <div className="text-2xl font-display font-bold tabular-nums text-[var(--ink)] mt-1">{data?.weak_topics?.length || 0}</div>
          <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums mt-1">{data?.strong_topics?.length || 0} strong topic(s)</div>
        </DepthSurface>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <DepthSurface level={2} className="p-5 space-y-3">
          <h2 className="font-display font-semibold text-sm text-[var(--ink)] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#D95732]" /> Quiz Score Trends
          </h2>
          {data?.quiz_trend?.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.quiz_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-neutral)" />
                  <XAxis dataKey="attempt" stroke="var(--ink-secondary)" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="var(--ink-secondary)" fontSize={11} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#D95732" strokeWidth={2.5} dot={{ r: 4, fill: '#E8D8CA', stroke: '#D95732' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState icon={Award} title="No quiz trend data yet" description="Complete at least one quiz to plot your score trajectory." />
          )}
        </DepthSurface>

        <DepthSurface level={2} className="p-5 space-y-3">
          <h2 className="font-display font-semibold text-sm text-[var(--ink)] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#D95732]" /> Topic Quiz Accuracy (%)
          </h2>
          {data?.topic_performance?.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topic_performance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-neutral)" />
                  <XAxis dataKey="topic" stroke="var(--ink-secondary)" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="var(--ink-secondary)" fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="mastery" fill="#D95732" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState icon={BarChart3} title="No topic accuracy evaluated" description="Accuracy is recorded after answering quiz questions." />
          )}
        </DepthSurface>

        <DepthSurface level={2} className="p-5 space-y-3">
          <h2 className="font-display font-semibold text-sm text-[var(--ink)]">Study Activity (Minutes)</h2>
          {data?.activity_series?.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activity_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-neutral)" />
                  <XAxis dataKey="date" stroke="var(--ink-secondary)" fontSize={10} />
                  <YAxis stroke="var(--ink-secondary)" fontSize={11} />
                  <Tooltip />
                  <Area type="monotone" dataKey="study_minutes" stroke="#3E7B5E" fill="#3E7B5E" fillOpacity={0.22} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState icon={Flame} title="No study sessions recorded yet" description="Chat with notes, review flashcards, or take quizzes to track daily minutes." />
          )}
        </DepthSurface>

        <DepthSurface level={2} className="p-5 space-y-4">
          <h2 className="font-display font-semibold text-sm text-[var(--ink)]">Strong vs Weak Topics</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#3E7B5E]/14 border border-[#3E7B5E]/35 space-y-2">
              <div className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#3E7B5E] dark:text-emerald-300" /> Strong Topics
              </div>
              {data?.strong_topics?.length ? (
                data.strong_topics.map((t) => (
                  <div key={t.topic} className="text-xs text-[var(--ink)] flex justify-between tabular-nums">
                    <span className="truncate">{t.topic}</span>
                    <span className="font-semibold">{t.mastery_score}%</span>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-[var(--ink-secondary)]">None assessed ≥75% yet.</p>
              )}
            </div>
            <div className="p-3.5 rounded-xl bg-[#E8D8CA]/70 dark:bg-[#2D2923] border border-[#D95732]/35 space-y-2">
              <div className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#D95732]" /> Weak Topics
              </div>
              {data?.weak_topics?.length ? (
                data.weak_topics.map((t) => (
                  <div key={t.topic} className="text-xs text-[var(--ink)] flex justify-between tabular-nums">
                    <span className="truncate">{t.topic}</span>
                    <span className="font-semibold">{t.mastery_score}%</span>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-[var(--ink-secondary)]">No weak topics flagged.</p>
              )}
            </div>
          </div>
        </DepthSurface>
      </div>

      {/* Flashcard Deck Completion (synced from real session & SM-2 records) */}
      <DepthSurface level={2} className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-semibold text-sm text-[var(--ink)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#D95732]" /> Flashcard Deck Completion
          </h2>
          <span className="text-xs text-[var(--ink-secondary)] tabular-nums">
            {counts.unique_flashcards_reviewed || 0} / {counts.flashcards || 0} unique cards reviewed
          </span>
        </div>
        {data?.deck_completion?.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.deck_completion.map((dk) => (
              <div key={dk.deck_name} className="p-3.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-[var(--ink)] truncate">{dk.deck_name}</span>
                  <span className="font-mono font-bold text-[#D95732] tabular-nums shrink-0">{dk.completion_pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-[#E8D8CA]/75 dark:bg-[#1E1C18] overflow-hidden">
                  <div className="h-full rounded-full bg-[#D95732]" style={{ width: `${dk.completion_pct}%` }} />
                </div>
                <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                  {dk.reviewed_cards}/{dk.total_cards} reviewed • {dk.due_cards} due
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--ink-secondary)]">Generate or review flashcards to track deck completion.</p>
        )}
      </DepthSurface>

      {/* Live Hybrid RAG Evaluation Lab */}
      <DepthSurface level={2} className="p-5 space-y-4">
        <div>
          <h2 className="font-display font-bold text-base text-[var(--ink)]">RAG Evaluation Lab</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Measure real hybrid retrieval scores (FAISS + BM25 + RRF) and query latency against your indexed documents.
          </p>
        </div>

        <form onSubmit={runRagEval} className="flex flex-wrap gap-3 items-center">
          <div className="flex-1 min-w-[240px]">
            <GlassInput
              value={evalQuery}
              onChange={(e) => setEvalQuery(e.target.value)}
              placeholder="Enter evaluation test query..."
            />
          </div>
          <LiquidWaveButton type="submit" size="sm" disabled={evaluating} icon={Search}>
            {evaluating ? 'Measuring...' : 'Run Retrieval Probe'}
          </LiquidWaveButton>
        </form>

        {evalResult && (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[var(--ink)] tabular-nums">
              Retrieved {evalResult.hits.length} passage(s) in {evalResult.latencyMs} ms
            </div>
            {evalResult.hits.map((h, i) => (
              <div key={h.chunk_id} className="p-3 rounded-xl liquid-glass-recessed text-xs space-y-1">
                <div className="flex items-center justify-between font-semibold">
                  <span className="text-[#D95732]">
                    Rank #{i + 1} • {h.document_title} (Page {h.page_number})
                  </span>
                  <span className="tabular-nums text-[var(--ink-secondary)]">
                    RRF Score: {h.score} • Sources: {(h.retrieval_sources || []).join(', ')}
                  </span>
                </div>
                <p className="text-[var(--ink-secondary)] line-clamp-2">{h.snippet}</p>
              </div>
            ))}
          </div>
        )}
      </DepthSurface>
    </div>
  );
}
