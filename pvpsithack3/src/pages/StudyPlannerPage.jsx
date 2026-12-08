import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CheckCircle2, ArrowRight } from 'lucide-react';
import { apiRequest } from '../api/client';
import { EmptyState } from '../components/common/SkeletonLoader';
import { DepthSurface, LearningMilestone, SpatialQuantityControl } from '../components/spatial/SpatialPrimitives';
import { StudioHero } from '../components/liquid/StudioHero';
import { LiquidWaveButton } from '../components/liquid/LiquidWaveButton';

export function StudyPlannerPage() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [dailyMinutes, setDailyMinutes] = useState(45);
  const [targetDays, setTargetDays] = useState(7);
  const [generating, setGenerating] = useState(false);

  const loadPlans = async () => {
    const res = await apiRequest('/study-plans');
    setPlans(res.items || []);
  };

  useEffect(() => {
    loadPlans().catch(() => {});
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await apiRequest('/study-plans/generate', {
        method: 'POST',
        body: JSON.stringify({ daily_minutes: Number(dailyMinutes), target_days: Number(targetDays) }),
      });
      await loadPlans();
    } finally {
      setGenerating(false);
    }
  };

  const activePlan = plans[0];

  return (
    <div className="space-y-6">
      <StudioHero
        badge="Adaptive Recovery Engine"
        title="Workshop Recovery & Roadmap"
        description="Illuminated milestone roadmap generated from your real quiz accuracy, weak topics, and daily study cadence."
        illustration="recovery"
        compact={Boolean(activePlan)}
      />

      <form onSubmit={handleGenerate} className="liquid-glass-surface liquid-depth-2 rounded-[26px] p-5 grid sm:grid-cols-3 gap-4 items-end">
        <SpatialQuantityControl
          id="recovery-minutes"
          label="Daily Study Time (min)"
          value={dailyMinutes}
          onChange={setDailyMinutes}
          min={15}
          max={360}
          step={5}
          unit="m"
          presets={[25, 45, 60, 90]}
        />
        <SpatialQuantityControl
          id="recovery-days"
          label="Roadmap Length (days)"
          value={targetDays}
          onChange={setTargetDays}
          min={1}
          max={30}
          unit="d"
          presets={[3, 7, 14, 21]}
        />
        <LiquidWaveButton type="submit" disabled={generating} icon={CalendarClock} className="w-full">
          {generating ? 'Building Roadmap...' : 'Generate Recovery Plan'}
        </LiquidWaveButton>
      </form>

      {!activePlan ? (
        <EmptyState
          icon={CalendarClock}
          title="No recovery roadmap generated yet"
          description="Generate an adaptive roadmap above to turn your weak topics and uploaded notes into illuminated daily milestones."
        />
      ) : (
        <div className="space-y-5">
          <DepthSurface level={2} className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg text-[var(--ink)]">{activePlan.title}</h2>
              <span className="text-xs font-bold text-[#D95732] tabular-nums">
                {activePlan.daily_minutes} min/day • {activePlan.target_days} days
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[#D95732]/30 text-xs text-[var(--ink)]">
              <strong>Why this path was built:</strong> {activePlan.rationale}
            </div>
            {activePlan.plan?.milestones?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {activePlan.plan.milestones.map((m, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#3E7B5E]/15 text-[#3E7B5E] dark:text-emerald-200 text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {m}
                  </span>
                ))}
              </div>
            )}
          </DepthSurface>

          {/* Editorial Recovery Milestone Path */}
          <div className="relative pl-4 sm:pl-6 space-y-4 before:content-[''] before:absolute before:left-2 sm:before:left-3 before:top-4 before:bottom-4 before:w-0.5 before:bg-gradient-to-b before:from-[#D95732] before:via-[#E8D8CA] before:to-[#B84929]">
            {(activePlan.plan?.days || []).map((day, idx) => {
              const status = idx === 0 ? 'current' : 'upcoming';
              return (
                <LearningMilestone
                  key={day.day}
                  step={day.day}
                  title={`Day ${day.day}: ${day.focus_topic}`}
                  subtitle={status === 'current' ? 'Active learning objective' : 'Scheduled milestone'}
                  status={status}
                >
                  <div className="grid md:grid-cols-3 gap-2.5 pt-1">
                    {(day.tasks || []).map((t, tIdx) => (
                      <div key={tIdx} className="p-3 rounded-xl bg-[#FAF5EF] dark:bg-[#2A2620] border border-[var(--border-neutral)] space-y-1">
                        <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink)]">
                          <span>{t.title}</span>
                          <span className="text-[#D95732] tabular-nums shrink-0 ml-2">{t.minutes}m</span>
                        </div>
                        <p className="text-[11px] text-[var(--ink-secondary)]">{t.why}</p>
                      </div>
                    ))}
                  </div>
                  {status === 'current' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/chat?ask=${encodeURIComponent(`Help me master '${day.focus_topic}' from my notes.`)}`)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#D95732] hover:bg-[#B84929] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                      >
                        Continue Objective <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </LearningMilestone>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
