"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Download,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Square,
  Timer,
  TrendingUp,
} from "lucide-react";
import type { PlanDiffJson, RevisionPlanJson } from "@/lib/schemas";
import {
  Button,
  Card,
  CitationDrawer,
  type CitationDrawerData,
  Input,
  StatusBadge,
} from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

interface PlanRecord {
  id: string;
  createdAt: string;
  days: number;
  hoursPerDay: number;
  planJson: RevisionPlanJson;
  diffJson: PlanDiffJson | null;
}

const TIER_STATUS_MAP: Record<
  "critical" | "high" | "medium" | "maintenance",
  "weak" | "medium" | "strong" | "teal"
> = {
  critical: "weak",
  high: "weak",
  medium: "medium",
  maintenance: "strong",
};

export default function RevisionPlanPage() {
  const [plan, setPlan] = useState<PlanRecord | null>(null);
  const [days, setDays] = useState(7);
  const [hoursPerDay, setHoursPerDay] = useState(2);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerCitation, setDrawerCitation] =
    useState<CitationDrawerData | null>(null);
  const [activeTimerSlot, setActiveTimerSlot] = useState<{
    id: string;
    topicName: string;
    secondsLeft: number;
    running: boolean;
  } | null>(null);

  useEffect(() => {
    if (!activeTimerSlot || !activeTimerSlot.running) return;
    const interval = setInterval(() => {
      setActiveTimerSlot((prev) => {
        if (!prev || !prev.running) return prev;
        if (prev.secondsLeft <= 1) {
          return { ...prev, secondsLeft: 0, running: false };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTimerSlot]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleExportMarkdown = () => {
    if (!plan) return;
    const lines: string[] = [
      `# GapFinder AI Revision Plan (${plan.days} days, ${plan.hoursPerDay} hrs/day)`,
      "",
    ];
    for (const dayBlock of plan.planJson.schedule) {
      lines.push(`## Day ${dayBlock.day} (${dayBlock.totalMinutes} min)`);
      if (dayBlock.slots.length === 0) {
        lines.push("- Buffer / rest day");
      } else {
        for (const s of dayBlock.slots) {
          lines.push(
            `- [${s.completed ? "x" : " "}] **${s.topicName}** (${s.minutes} min • ${s.priorityTier}${s.isRevisit ? " • Spaced revisit" : ""}): ${s.task}`
          );
          if (s.citation) {
            lines.push(`  - Source: ${s.citation.label}`);
          }
        }
      }
      lines.push("");
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gapfinder-revision-plan-${plan.days}d.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    let active = true;
    fetch("/api/plan")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load plan.");
        return json;
      })
      .then((json) => {
        if (!active) return;
        if (json.plan) {
          setPlan(json.plan);
          setDays(json.plan.days);
          setHoursPerDay(json.plan.hoursPerDay);
        } else if (json.defaults) {
          setDays(json.defaults.days ?? 7);
          setHoursPerDay(json.defaults.hoursPerDay ?? 2);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load plan.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days, hoursPerDay }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate plan.");
      setPlan(json.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate plan.");
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleSlot = async (slotId: string, nextCompleted: boolean) => {
    if (!plan) return;
    // Optimistic UI update synced straight to Postgres
    const prevPlan = plan;
    const optimistic: RevisionPlanJson = {
      ...plan.planJson,
      schedule: plan.planJson.schedule.map((d) => ({
        ...d,
        slots: d.slots.map((s) =>
          s.id === slotId ? { ...s, completed: nextCompleted } : s
        ),
      })),
    };
    setPlan({ ...plan, planJson: optimistic });

    try {
      const res = await fetch("/api/plan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          slotId,
          completed: nextCompleted,
        }),
      });
      if (!res.ok) throw new Error("Failed to save checkbox.");
    } catch {
      setPlan(prevPlan);
    }
  };

  const openCitationChunk = async (citation: {
    label: string;
    chunkId: string;
    excerpt: string;
  }) => {
    setDrawerCitation(citation);
    try {
      const res = await fetch(`/api/chunks?id=${encodeURIComponent(citation.chunkId)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.chunk?.content) {
          setDrawerCitation({
            label: json.chunk.label || citation.label,
            chunkId: citation.chunkId,
            excerpt: citation.excerpt,
            fullPassage: json.chunk.content,
          });
        }
      }
    } catch {
      // Excerpt fallback already visible
    }
  };

  const allSlots = plan?.planJson.schedule.flatMap((d) => d.slots) ?? [];
  const completedSlots = allSlots.filter((s) => s.completed).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Prescribed Revision Plan
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Time is allocated deterministically via{" "}
            <code className="font-mono text-xs">(1 - mastery) × examWeight</code>{" "}
            with spaced revisits for weak and high-weight topics.
          </p>
        </div>

        {plan && (
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="teal">
              {completedSlots} / {allSlots.length} tasks done
            </StatusBadge>
            <Button variant="secondary" size="sm" onClick={handleExportMarkdown}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export .md</span>
            </Button>
          </div>
        )}
      </div>

      {/* Live Focus Sprint Timer Banner */}
      {activeTimerSlot && (
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-teal-400/50 bg-teal-50/70 dark:border-teal-700 dark:bg-teal-950/35">
          <div className="flex items-center gap-3">
            <span className="btn-aurora flex h-10 w-10 items-center justify-center rounded-xl">
              <Timer className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                Focus Sprint Active
              </p>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {activeTimerSlot.topicName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {formatTimer(activeTimerSlot.secondsLeft)}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setActiveTimerSlot((prev) =>
                  prev ? { ...prev, running: !prev.running } : prev
                )
              }
            >
              {activeTimerSlot.running ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Resume</span>
                </>
              )}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                handleToggleSlot(activeTimerSlot.id, true);
                setActiveTimerSlot(null);
              }}
            >
              <span>Complete Slot</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setActiveTimerSlot(null)}
            >
              Dismiss
            </Button>
          </div>
        </Card>
      )}

      {/* Generator Controls */}
      <Card>
        <form
          onSubmit={handleGeneratePlan}
          className="flex flex-col sm:flex-row sm:items-end gap-4"
        >
          <div className="flex-1">
            <label
              htmlFor="plan-days"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Days until exam
            </label>
            <Input
              id="plan-days"
              type="number"
              min={1}
              max={60}
              value={days}
              onChange={(e) => setDays(Math.max(1, Number(e.target.value)))}
              required
            />
          </div>

          <div className="flex-1">
            <label
              htmlFor="plan-hours"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Study hours per day
            </label>
            <Input
              id="plan-hours"
              type="number"
              min={0.5}
              max={16}
              step={0.5}
              value={hoursPerDay}
              onChange={(e) =>
                setHoursPerDay(Math.max(0.5, Number(e.target.value)))
              }
              required
            />
          </div>

          <Button type="submit" size="lg" disabled={generating}>
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : plan ? (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            ) : (
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {generating
                ? "Prescribing schedule..."
                : plan
                ? "Regenerate Plan"
                : "Generate Revision Plan"}
            </span>
          </Button>
        </form>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Plan Updated Diff Banner */}
      {plan?.diffJson && (
        <Card className="border-teal-300 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-teal-900 dark:text-teal-200">
                Plan updated after latest diagnostic
              </h2>
            </div>
            <span className="text-xs text-teal-800 dark:text-teal-300">
              {plan.diffJson.summary}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {plan.diffJson.changes
              .filter((c) => c.deltaMinutes !== 0)
              .slice(0, 6)
              .map((change) => (
                <StatusBadge
                  key={change.topicId}
                  status={change.deltaMinutes > 0 ? "medium" : "strong"}
                >
                  <span>{change.topicName}:</span>
                  <span>
                    {change.deltaMinutes > 0
                      ? `+${change.deltaMinutes} min`
                      : `${change.deltaMinutes} min`}
                  </span>
                </StatusBadge>
              ))}
          </div>
        </Card>
      )}

      {loading ? (
        <Card className="py-10 text-center text-sm text-[var(--text-secondary)]">
          Loading revision plan...
        </Card>
      ) : !plan ? (
        <Card className="py-12 text-center">
          <EmptyStateIllustration variant="plan" />
          <h2 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            No revision plan generated yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Complete at least one diagnostic quiz (or build your topic map) and
            click <strong>Generate Revision Plan</strong> above.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/quiz">
              <Button variant="secondary">
                <span>Take Diagnostic Quiz</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        /* Day-by-Day Timeline */
        <div className="space-y-5">
          {plan.planJson.schedule.map((dayBlock) => (
            <Card key={dayBlock.day} className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Day {dayBlock.day}
                </h2>
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {dayBlock.totalMinutes} min scheduled
                </span>
              </div>

              {dayBlock.slots.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Buffer / rest day for consolidation.
                </p>
              ) : (
                <div className="space-y-3">
                  {dayBlock.slots.map((slot) => (
                    <div
                      key={slot.id}
                      className={`rounded-xl border p-4 transition-colors ${
                        slot.completed
                          ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                          : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40"
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleSlot(slot.id, !slot.completed)
                            }
                            aria-label={`Mark ${slot.topicName} task as ${
                              slot.completed ? "incomplete" : "complete"
                            }`}
                            aria-pressed={slot.completed}
                            className="mt-0.5 text-teal-600 hover:text-teal-700 dark:text-teal-400 cursor-pointer"
                          >
                            {slot.completed ? (
                              <CheckSquare className="h-5 w-5" aria-hidden="true" />
                            ) : (
                              <Square className="h-5 w-5" aria-hidden="true" />
                            )}
                          </button>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-sm font-semibold ${
                                  slot.completed
                                    ? "line-through text-[var(--text-secondary)]"
                                    : "text-[var(--text-primary)]"
                                }`}
                              >
                                {slot.topicName}
                              </span>
                              <StatusBadge
                                status={TIER_STATUS_MAP[slot.priorityTier]}
                              >
                                {slot.priorityTier}
                              </StatusBadge>
                              {slot.isRevisit && (
                                <StatusBadge status="teal">
                                  Spaced revisit
                                </StatusBadge>
                              )}
                              <span className="text-xs font-medium text-[var(--text-secondary)]">
                                {slot.minutes} min
                              </span>
                            </div>

                            <p className="text-sm text-[var(--text-primary)]">
                              {slot.task}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {slot.rationale}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                          {!slot.completed && (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveTimerSlot({
                                  id: slot.id,
                                  topicName: slot.topicName,
                                  secondsLeft: slot.minutes * 60,
                                  running: true,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-teal-400 cursor-pointer"
                            >
                              <Play className="h-3 w-3 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                              <span>Start {slot.minutes}m</span>
                            </button>
                          )}
                          {slot.citation && (
                            <button
                              type="button"
                              onClick={() => openCitationChunk(slot.citation!)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300 cursor-pointer"
                            >
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{slot.citation.label}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <CitationDrawer
        citation={drawerCitation}
        onClose={() => setDrawerCitation(null)}
      />
    </div>
  );
}
