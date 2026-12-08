import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bot,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  FileText,
  Flame,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  Layers,
  MessageSquare,
  Network,
  Play,
  Target,
  UploadCloud,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SkeletonCard } from '../components/common/SkeletonLoader';
import {
  LiquidGlassSurface,
  LiquidProgressBar,
} from '../components/liquid/LiquidGlassSurface';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';
import { StudioHeroIllustration } from '../components/liquid/StudioHeroIllustration';
import {
  OrganicTerracottaBlob,
  PdfGptMascot,
  StudioStarburstMark,
  StudioWindowFrame,
  TerracottaBrushUnderline,
} from '../components/editorial/EditorialMotifs';

function CountUpMetric({ value, suffix = '' }) {
  const numeric = Number(value) || 0;
  const [display, setDisplay] = useState(numeric);

  useEffect(() => {
    let frame;
    const start = performance.now();
    const dur = 380;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      setDisplay(Math.round(numeric * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [numeric]);

  return (
    <span className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
}

/**
 * Liquid Glass Overview Workspace.
 * Embedded AI Assistant, assistant input boxes, and orb were intentionally removed
 * in favor of dedicated /chat and /tutor workspaces.
 */
export function OverviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState(null);
  const [recentDocs, setRecentDocs] = useState([]);
  const [activePlan, setActivePlan] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiRequest('/analytics/overview'),
      apiRequest('/documents'),
      apiRequest('/study-plans'),
    ])
      .then(([ovRes, docRes, planRes]) => {
        if (!active) return;
        if (ovRes.status === 'fulfilled') setOverview(ovRes.value);
        if (docRes.status === 'fulfilled') setRecentDocs(docRes.value?.items || []);
        if (planRes.status === 'fulfilled') setActivePlan(planRes.value?.items?.[0] || null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 py-2">
        <SkeletonCard lines={4} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      </div>
    );
  }

  const counts = overview?.counts || {};
  const readyDocs = recentDocs.filter((d) => d.status === 'ready');
  const indexedPassages =
    readyDocs.reduce((acc, d) => acc + (Number(d.chunk_count) || 0), 0) ||
    counts.total_pages ||
    0;
  const completedSessions = (counts.conversations ?? 0) + (counts.quiz_attempts ?? 0);
  const masteredTopics = overview?.strong_topics?.length ?? 0;
  const studyStreak = overview?.streak_days ?? 0;

  const topWeak = overview?.weak_topics?.[0] || null;
  const primaryDoc = readyDocs[0] || recentDocs[0] || null;
  const latestConv = overview?.recent_conversations?.[0] || null;

  const continueItem = activePlan?.plan?.days?.[0]
    ? {
        badge: 'Roadmap Active',
        title: activePlan.plan.days[0].focus_topic,
        subtitle: `${activePlan.title} • ${activePlan.daily_minutes} min/day`,
        progress: Math.max(15, Math.round((1 / Math.max(1, activePlan.target_days || 7)) * 100)),
        stepText: `Step 1 of ${activePlan.target_days || 7}`,
        to: '/study-planner',
        cta: 'Continue Roadmap',
      }
    : latestConv
    ? {
        badge: 'Recent Session',
        title: latestConv.title,
        subtitle: `Mode: ${latestConv.mode.replace(/_/g, ' ')}`,
        progress: overview?.goal_completion_pct ?? 25,
        stepText: `${overview?.today_study_minutes ?? 0} / ${overview?.daily_goal_minutes ?? 45} min`,
        to: `/chat?conv=${latestConv.id}`,
        cta: 'Resume Chat',
      }
    : primaryDoc
    ? {
        badge: 'Ready Handout',
        title: primaryDoc.title,
        subtitle: `${primaryDoc.page_count || 1} page(s) • ${primaryDoc.subject}`,
        progress: overview?.goal_completion_pct ?? 20,
        stepText: `${counts.ready_documents ?? 0} ready source(s)`,
        to: `/documents/${primaryDoc.id}`,
        cta: 'Open Source',
      }
    : {
        badge: 'Getting Started',
        title: 'Index your first workshop handout',
        subtitle: 'PDF, DOCX, PPTX, Markdown, CSV supported',
        progress: overview?.goal_completion_pct ?? 0,
        stepText: 'Step 0 of 3',
        to: '/documents?upload=1',
        cta: 'Upload Notes',
      };

  const roadmapSteps = activePlan?.plan?.days?.length
    ? activePlan.plan.days.slice(0, 3).map((d, idx) => ({
        step: d.day ?? idx + 1,
        title: d.focus_topic,
        detail: `${d.tasks?.length || 1} task(s) • ${d.total_minutes || activePlan.daily_minutes}m`,
        status: idx === 0 ? 'current' : 'upcoming',
        to: '/study-planner',
      }))
    : overview?.weak_topics?.length
    ? overview.weak_topics.slice(0, 3).map((wt, idx) => ({
        step: idx + 1,
        title: wt.topic,
        detail: `${wt.mastery_score}% accuracy • ${wt.attempts} evaluated`,
        status: idx === 0 ? 'current' : 'upcoming',
        to: '/study-planner',
      }))
    : [
        {
          step: 1,
          title: 'Index Workshop Handouts',
          detail: readyDocs.length ? `${readyDocs.length} handout(s) indexed` : 'Upload PDF or Markdown notes',
          status: readyDocs.length ? 'completed' : 'current',
          to: '/documents',
        },
        {
          step: 2,
          title: 'Run Diagnostic Quiz',
          detail: counts.quiz_attempts ? `${counts.quiz_attempts} quiz recorded` : 'Measure topic mastery',
          status: readyDocs.length && !counts.quiz_attempts ? 'current' : counts.quiz_attempts ? 'completed' : 'upcoming',
          to: '/quizzes',
        },
        {
          step: 3,
          title: 'Build Guided Recovery Path',
          detail: 'Adaptive daily concept roadmap',
          status: 'upcoming',
          to: '/study-planner',
        },
      ];

  const heroTitle = topWeak ? `Revise ${topWeak.topic}` : 'Revise Workshop Lab Exercises & Rules';

  const shortcuts = [
    { label: 'AI Chat', desc: 'Grounded Q&A + citations', icon: MessageSquare, to: '/chat', count: `${counts.conversations ?? 0} chats` },
    { label: 'AI Tutor', desc: 'Step-by-step mentorship', icon: Bot, to: '/tutor', count: 'Socratic' },
    { label: 'Documents', desc: 'PDF, DOCX, PPTX, MD, CSV', icon: FileText, to: '/documents', count: `${counts.ready_documents ?? 0} ready` },
    { label: 'Quiz Lab', desc: '8 formats & exact grading', icon: HelpCircle, to: '/quizzes', count: `${counts.quizzes ?? 0} saved` },
    { label: 'Flashcards', desc: '3D SM-2 active recall', icon: Layers, to: '/flashcards', count: `${counts.due_flashcards ?? 0} due` },
    { label: 'Exam Prep', desc: 'Timed mock examinations', icon: GraduationCap, to: '/exam-prep', count: 'Timed' },
    { label: 'Study Notes', desc: 'Notebooks & revision exports', icon: BookOpen, to: '/notebooks', count: `${counts.notebooks ?? 0} notes` },
    { label: 'Mind Maps', desc: 'Spatial relationship graphs', icon: Network, to: '/mind-maps', count: 'Diagrams' },
    { label: 'Knowledge Universe', desc: 'Interactive 3D graph', icon: BrainCircuit, to: '/knowledge-universe', count: `${counts.topics_tracked ?? 0} nodes` },
    { label: '3D Concept Lab', desc: 'Interactive 3D & simulators', icon: FlaskConical, to: '/visual-lab', count: '3D Glass' },
    { label: 'Workshop Recovery', desc: 'Adaptive study roadmap', icon: CalendarClock, to: '/study-planner', count: 'Roadmap' },
    { label: 'Analytics & Eval', desc: 'Mastery & live RAG probes', icon: BarChart3, to: '/analytics', count: overview?.avg_quiz_score != null ? `${overview.avg_quiz_score}%` : 'Telemetry' },
  ];

  return (
    <div className="space-y-7 sm:space-y-8 py-1 pb-6">
      {/* 1. Editorial Studio Overview Masthead */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-neutral)] pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="text-xs font-medium text-[var(--ink-secondary)] flex flex-wrap items-center gap-2">
            <span>Welcome back, <strong className="text-[var(--ink)]">{user?.full_name}</strong></span>
            <span aria-hidden="true">•</span>
            <span className="capitalize">{user?.knowledge_level || 'intermediate'} level</span>
            <span aria-hidden="true">•</span>
            <span className="font-editorial italic text-sm text-[#D95732]">Beyond Pages. Beyond Possibilities.</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-[var(--ink)] kinetic-heading-enter">
            Learning <span className="editorial-italic-accent">Overview</span>
          </h1>
          <TerracottaBrushUnderline className="w-36" />
        </div>

        <div className="px-4 py-2 rounded-full bg-[var(--surface-card)] border border-[var(--border-neutral)] shadow-xs flex items-center gap-2.5 text-xs font-semibold text-[var(--ink)] tabular-nums">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D95732]" aria-hidden="true" />
          <span>
            {overview?.today_study_minutes ?? 0} / {overview?.daily_goal_minutes ?? 45} min daily goal
          </span>
        </div>
      </header>

      {/* 2. Asymmetrical Editorial Ink-Black Studio Hero + Terracotta Blob */}
      <section className="relative overflow-hidden rounded-[28px] bg-[#171714] border border-[#E8D8CA]/20 text-[#F1E5DA] shadow-[var(--shadow-liquid-4)] p-6 sm:p-8 lg:p-10 liquid-hero-reveal">
        <OrganicTerracottaBlob className="w-[320px] h-[320px] sm:w-[420px] sm:h-[420px] lg:w-[460px] lg:h-[460px] -right-40 -bottom-40 sm:-right-32 sm:-bottom-32 lg:-right-24 lg:-bottom-24 opacity-45 lg:opacity-90 pointer-events-none select-none" />

        <div className="relative z-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#E8D8CA]/30 text-xs font-semibold text-[#E8D8CA]">
                <Flame className="w-3.5 h-3.5 text-[#D95732]" />
                {topWeak ? 'Recommended Priority Focus' : 'Recommended Next Action'}
              </span>
              <span className="px-3 py-1 rounded-full bg-[#D95732] text-xs font-bold tabular-nums text-white shadow-xs">
                {topWeak
                  ? `${topWeak.mastery_score}% accuracy`
                  : overview?.avg_quiz_score != null
                  ? `${overview.avg_quiz_score}% avg`
                  : 'Ready'}
              </span>
            </div>

            <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#F1E5DA] leading-[1.08]">
              {heroTitle}
            </h2>
            <p className="font-editorial text-lg sm:text-xl text-[#E8D8CA]/90 leading-relaxed max-w-xl">
              {topWeak
                ? `Detected ${topWeak.mastery_score}% quiz accuracy across ${topWeak.attempts} evaluated question(s) in ${topWeak.subject}.`
                : primaryDoc
                ? `Source indexed: "${primaryDoc.title}". Open AI Tutor for guided mastery or drill spaced-repetition flashcards.`
                : 'Upload workshop handouts and run a quick diagnostic quiz to track mastery across your study materials.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <LiquidWaveButton
                size="md"
                icon={ArrowRight}
                onClick={() =>
                  navigate(
                    topWeak
                      ? `/tutor?ask=${encodeURIComponent(`Teach me '${topWeak.topic}' step by step from my notes.`)}`
                      : '/tutor'
                  )
                }
              >
                Open AI Tutor
              </LiquidWaveButton>
              <button
                type="button"
                onClick={() => navigate('/flashcards')}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 border border-[#E8D8CA]/30 text-xs sm:text-sm font-semibold text-[#F1E5DA] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4 text-[#D95732]" /> Practice Flashcards
              </button>
              <span className="text-xs text-[#E8D8CA]/80 tabular-nums font-mono">
                {counts.quiz_attempts ?? 0} quizzes • {counts.due_flashcards ?? 0} due cards
              </span>
            </div>
          </div>

          {/* Floating Editorial Studio Preview Frame */}
          <div className="hidden lg:flex lg:col-span-5 flex-col items-center">
            <StudioWindowFrame title="focus-session.md" actionLabel="Active Study" className="w-full max-w-sm">
              <div className="p-4 flex flex-col items-center gap-3.5 text-[var(--ink)]">
                <div className="flex items-center gap-3 w-full">
                  <PdfGptMascot className="w-12 h-12 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#D95732] font-bold">
                      {indexedPassages} indexed passages
                    </div>
                    <div className="text-xs font-semibold text-[var(--ink)] truncate">
                      {primaryDoc?.title || 'Ready for PDF, Markdown, or CSV upload'}
                    </div>
                  </div>
                  <StudioStarburstMark className="w-6 h-6 shrink-0" />
                </div>

                <StudioHeroIllustration variant="notes" active className="scale-90 -my-2" />

                <div className="w-full pt-2 border-t border-[var(--border-neutral)] flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-secondary)]">Grounded RAG Engine</span>
                  <button
                    type="button"
                    onClick={() => navigate('/chat')}
                    className="font-semibold text-[#D95732] hover:underline cursor-pointer"
                  >
                    Ask notes →
                  </button>
                </div>
              </div>
            </StudioWindowFrame>
          </div>
        </div>
      </section>

      {/* 3. Four Crisp Editorial Paper Telemetry Cards */}
      <section aria-label="Learning Statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <LiquidGlassSurface variant="clear" tilt rippleOnClick className="p-5 sm:p-6 rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--ink-secondary)]">Indexed passages</div>
              <div className="text-3xl sm:text-4xl font-display font-bold text-[var(--ink)]">
                <CountUpMetric value={indexedPassages} />
              </div>
              <div className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {counts.ready_documents ?? 0} ready docs • {counts.total_pages ?? 0} pages
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#E8D8CA]/75 dark:bg-[#2D2923] border border-[#D95732]/30 text-[#D95732] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>
        </LiquidGlassSurface>

        <LiquidGlassSurface variant="clear" tilt rippleOnClick className="p-5 sm:p-6 rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--ink-secondary)]">Completed sessions</div>
              <div className="text-3xl sm:text-4xl font-display font-bold text-[var(--ink)]">
                <CountUpMetric value={completedSessions} />
              </div>
              <div className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {counts.conversations ?? 0} chats • {counts.quiz_attempts ?? 0} quizzes
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[#D95732] flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </span>
          </div>
        </LiquidGlassSurface>

        <LiquidGlassSurface variant="clear" tilt rippleOnClick className="p-5 sm:p-6 rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--ink-secondary)]">Mastered topics</div>
              <div className="text-3xl sm:text-4xl font-display font-bold text-[var(--ink)]">
                <CountUpMetric value={masteredTopics} />
              </div>
              <div className="text-xs text-[var(--ink-secondary)] tabular-nums">
                of {counts.topics_tracked ?? 0} tracked concepts
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#3E7B5E]/15 border border-[#3E7B5E]/35 text-[#3E7B5E] dark:text-emerald-300 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
        </LiquidGlassSurface>

        <LiquidGlassSurface variant="clear" tilt rippleOnClick className="p-5 sm:p-6 rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--ink-secondary)]">Study streak</div>
              <div className="text-3xl sm:text-4xl font-display font-bold text-[var(--ink)]">
                <CountUpMetric value={studyStreak} suffix="d" />
              </div>
              <div className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {overview?.goal_completion_pct ?? 0}% of daily goal
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#E8D8CA]/75 dark:bg-[#2D2923] border border-[#D95732]/30 text-[#D95732] flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4" />
            </span>
          </div>
        </LiquidGlassSurface>
      </section>

      {/* 4. Asymmetric Editorial Spread: Continue Learning & Guided Recovery */}
      <section aria-label="Continue Learning and Roadmap" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <LiquidGlassSurface variant="frosted" className="lg:col-span-6 p-6 rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">Continue learning</h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Resume your current active lesson, conversation, or handout
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#E8D8CA]/75 dark:bg-[#2D2923] border border-[#D95732]/35 text-[#D95732] text-xs font-bold shrink-0">
              {continueItem.badge}
            </span>
          </div>

          <div className="my-5 p-4 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#E8D8CA] dark:bg-[#2D2923] text-[#D95732] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h3 className="font-display font-bold text-base text-[var(--ink)] leading-snug">
                {continueItem.title}
              </h3>
              <p className="text-xs text-[var(--ink-secondary)]">{continueItem.subtitle}</p>
            </div>
          </div>

          <div className="space-y-4">
            <LiquidProgressBar
              value={continueItem.progress}
              label="Learning progress"
              stepText={continueItem.stepText}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <LiquidWaveButton size="sm" icon={Play} onClick={() => navigate(continueItem.to)}>
                {continueItem.cta}
              </LiquidWaveButton>
              {overview?.recent_conversations?.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/chat')}
                  className="text-xs font-semibold text-[#D95732] hover:underline cursor-pointer"
                >
                  Open {overview.recent_conversations.length} chat history
                </button>
              )}
            </div>
          </div>
        </LiquidGlassSurface>

        <LiquidGlassSurface variant="frosted" className="lg:col-span-6 p-6 rounded-2xl">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-full bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[#D95732] flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-xl text-[var(--ink)] leading-tight truncate">
                  Guided recovery
                </h2>
                <div className="text-xs text-[var(--ink-secondary)]">Adaptive learning progression</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/study-planner')}
              className="px-3 py-1.5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[#D95732] hover:border-[#D95732] cursor-pointer shrink-0"
            >
              Open Path
            </button>
          </div>

          <div className="relative pl-4 space-y-3 before:content-[''] before:absolute before:left-[23px] before:top-5 before:bottom-5 before:w-px before:bg-[#D95732]/30">
            {roadmapSteps.map((st) => {
              const badgeCls =
                st.status === 'completed'
                  ? 'bg-[#3E7B5E] text-white border-[#3E7B5E]'
                  : st.status === 'current'
                  ? 'bg-[#D95732] text-white border-[#D95732]'
                  : 'bg-[#FAF5EF] dark:bg-[#2A2620] border-[var(--border-neutral)] text-[var(--ink-secondary)]';
              return (
                <button
                  key={`${st.step}-${st.title}`}
                  type="button"
                  onClick={() => navigate(st.to)}
                  className="relative w-full text-left flex items-center gap-3.5 p-3 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] hover:border-[#D95732] transition-colors cursor-pointer"
                >
                  <span
                    className={`relative z-10 w-8 h-8 rounded-full border flex items-center justify-center text-xs font-mono font-bold tabular-nums shrink-0 ${badgeCls}`}
                  >
                    {st.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[var(--ink)] truncate">{st.title}</div>
                    <div className="text-xs text-[var(--ink-secondary)] truncate">{st.detail}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--ink-secondary)] shrink-0" />
                </button>
              );
            })}
          </div>
        </LiquidGlassSurface>
      </section>

      {/* 5. Recent Handouts Crisp Paper Gallery */}
      <LiquidGlassSurface variant="frosted" className="p-6 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display font-bold text-xl text-[var(--ink)]">Recent handouts</h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Citation-ready course materials indexed across FAISS & ChromaDB
            </p>
          </div>
          <div className="flex items-center gap-2">
            <LiquidWaveButton size="sm" icon={UploadCloud} onClick={() => navigate('/documents?upload=1')}>
              Upload Handout
            </LiquidWaveButton>
            <button
              type="button"
              onClick={() => navigate('/documents')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs font-semibold text-[var(--ink)] hover:border-[#D95732] cursor-pointer"
            >
              Library <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {recentDocs.length > 0 ? (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {recentDocs.slice(0, 3).map((doc) => {
              const isReady = doc.status === 'ready';
              const extLabel = (doc.file_ext || '.pdf').replace('.', '').toUpperCase().slice(0, 4);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => navigate(`/documents/${doc.id}`)}
                  className="text-left p-4 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] hover:border-[#D95732] transition-all flex items-center gap-3.5 cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-xl bg-[#D95732] text-white font-mono font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                    {extLabel}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--ink)] truncate">{doc.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          isReady
                            ? 'bg-[#3E7B5E]/15 text-[#3E7B5E] dark:text-emerald-300'
                            : 'bg-[#E8D8CA] text-[#B84929] dark:text-[#E8D8CA]'
                        }`}
                      >
                        {isReady ? 'Active' : doc.status}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--ink-secondary)] tabular-nums truncate">
                      {doc.page_count || 1} page(s) • {doc.chunk_count || 0} passages
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-5 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-xs text-[var(--ink-secondary)] flex flex-wrap items-center justify-between gap-3">
            <span>No handouts uploaded yet. Upload a PDF, DOCX, PPTX, Markdown, or CSV file to unlock grounded retrieval.</span>
            <button
              type="button"
              onClick={() => navigate('/documents?upload=1')}
              className="text-[#D95732] font-bold hover:underline cursor-pointer"
            >
              Upload first file →
            </button>
          </div>
        )}
      </LiquidGlassSurface>

      {/* 6. Editorial Learning Studios Index */}
      <section aria-label="Compact Learning Shortcuts" className="space-y-4">
        <div className="flex items-end justify-between gap-2 border-b border-[var(--border-neutral)] pb-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#D95732] font-semibold">
              Index
            </span>
            <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
              Learning <span className="editorial-italic-accent">Studios</span>
            </h2>
          </div>
          <span className="text-xs font-mono font-semibold text-[var(--ink-secondary)] tabular-nums">
            {shortcuts.length} modules
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {shortcuts.map((item, idx) => {
            const Icon = item.icon;
            return (
              <LiquidGlassSurface
                key={item.label}
                variant="clear"
                tilt
                rippleOnClick
                onClick={() => navigate(item.to)}
                className="p-4 sm:p-5 rounded-2xl cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#D95732]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="w-9 h-9 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[#D95732] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] text-[11px] font-semibold text-[var(--ink-secondary)] tabular-nums">
                    {item.count}
                  </span>
                </div>
                <div>
                  <div className="font-display font-bold text-base text-[var(--ink)] flex items-center justify-between">
                    <span>{item.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#D95732]" />
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{item.desc}</p>
                </div>
              </LiquidGlassSurface>
            );
          })}
        </div>
      </section>
    </div>
  );
}
