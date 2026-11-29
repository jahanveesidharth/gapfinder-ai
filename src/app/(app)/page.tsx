"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  Loader2,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { Citation } from "@/lib/schemas";
import {
  Button,
  Card,
  CitationDrawer,
  type CitationDrawerData,
  StatusBadge,
} from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

interface GapTopic {
  topicId: string;
  topicName: string;
  parentId: string | null;
  examWeight: number;
  mastery: number;
  status: "weak" | "medium" | "strong";
  reason: string;
  citation?: Citation | null;
}

interface GapReportPayload {
  overallMastery: number;
  topics: GapTopic[];
  attemptCount: number;
}

export default function GapReportPage() {
  const [data, setData] = useState<GapReportPayload | null>(null);
  const [planStats, setPlanStats] = useState<{ done: number; total: number } | null>(null);
  const [daysUntilExam, setDaysUntilExam] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [recomputing, setRecomputing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerCitation, setDrawerCitation] =
    useState<CitationDrawerData | null>(null);

  const openCitationChunk = async (citation: Citation) => {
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
      // Excerpt fallback already shown
    }
  };

  const fetchReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/gap-report");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Gap Report.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Gap Report.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/gap-report").then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load Gap Report.");
        return json;
      }),
      fetch("/api/plan")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/profile")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([reportJson, planJson, profileJson]) => {
        if (!active) return;
        setData(reportJson);

        const schedule = planJson?.plan?.planJson?.schedule;
        if (Array.isArray(schedule)) {
          const allSlots = schedule.flatMap(
            (d: { slots?: Array<{ completed?: boolean }> }) => d.slots ?? []
          );
          setPlanStats({
            done: allSlots.filter((s: { completed?: boolean }) => s.completed).length,
            total: allSlots.length,
          });
        }

        const examDateStr = profileJson?.profile?.examDate;
        if (examDateStr) {
          const diff = Math.ceil(
            (new Date(examDateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
          );
          if (Number.isFinite(diff) && diff >= 0) {
            setDaysUntilExam(diff);
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load Gap Report.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRecompute = async () => {
    setRecomputing(true);
    setError(null);
    try {
      const res = await fetch("/api/gap-report", { method: "POST" });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to recompute Gap Report.");
      }
      await fetchReport();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to recompute.");
    } finally {
      setRecomputing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" aria-hidden="true" />
          <span>Loading diagnostic gap report...</span>
        </div>
      </div>
    );
  }

  const topics = data?.topics ?? [];
  const weakTopics = topics.filter((t) => t.status === "weak");
  const mediumTopics = topics.filter((t) => t.status === "medium");
  const strongTopics = topics.filter((t) => t.status === "strong");
  const overallPct = Math.round((data?.overallMastery ?? 0) * 100);

  const ringData = [
    { name: "Weak (<50%)", value: weakTopics.length, color: "#dc2626" },
    { name: "Medium (50–75%)", value: mediumTopics.length, color: "#d97706" },
    { name: "Strong (>75%)", value: strongTopics.length, color: "#059669" },
  ].filter((d) => d.value > 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-8"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Activity className="h-4 w-4" aria-hidden="true" />
            <span>Clinical Study Diagnosis</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Diagnostic Gap Report
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Recency-weighted mastery across your assessed topics, paired with
            past-paper exam weightage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {topics.length > 0 && (
            <Button
              variant="secondary"
              onClick={handleRecompute}
              disabled={recomputing}
            >
              <RefreshCw
                className={`h-4 w-4 ${recomputing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh Diagnosis</span>
            </Button>
          )}
          <Link href="/quiz">
            <Button variant="primary">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>{topics.length > 0 ? "Re-test Weak Topics" : "Start Diagnostic Quiz"}</span>
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {topics.length === 0 ? (
        <Card className="py-12 text-center">
          <EmptyStateIllustration variant="report" />
          <h2 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            No diagnostic report yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Upload your syllabus, notes, and past papers (or load our Class 10
            Biology sample), build a topic map, and complete one diagnostic quiz
            to generate your diagnosis.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/upload">
              <Button variant="primary">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>1. Upload or Load Sample</span>
              </Button>
            </Link>
            <Link href="/topics">
              <Button variant="secondary">2. Topic Map</Button>
            </Link>
            <Link href="/quiz">
              <Button variant="secondary">3. Take Quiz</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <>
          {/* Hero Summary Row: Ring Chart + Clinical Triage Counts */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5 flex flex-col items-center justify-center">
              <div className="w-full flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Overall Exam Readiness
                </h2>
                <StatusBadge status="teal">
                  {data?.attemptCount ?? 0} attempt{(data?.attemptCount ?? 0) === 1 ? "" : "s"}
                </StatusBadge>
              </div>

              <div className="relative h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ringData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={86}
                      paddingAngle={4}
                      stroke="none"
                    >
                      {ringData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        `${String(val)} topic(s)`,
                        String(name),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold text-[var(--text-primary)]">
                    {overallPct}%
                  </span>
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Weighted Mastery
                  </span>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
                  Weak ({weakTopics.length})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                  Medium ({mediumTopics.length})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                  Strong ({strongTopics.length})
                </span>
              </div>
            </Card>

            <div className="lg:col-span-7 grid gap-4 sm:grid-cols-3">
              <Card className="flex flex-col justify-between border-red-200/80 dark:border-red-900/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">
                    Weak (&lt;50%)
                  </span>
                  <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[var(--text-primary)]">
                  {weakTopics.length}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Immediate priority for revision hours
                </p>
              </Card>

              <Card className="flex flex-col justify-between border-amber-200/80 dark:border-amber-900/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Medium (50–75%)
                  </span>
                  <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[var(--text-primary)]">
                  {mediumTopics.length}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Needs spaced recall to lock in &gt;75%
                </p>
              </Card>

              <Card className="flex flex-col justify-between border-emerald-200/80 dark:border-emerald-900/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Strong (&gt;75%)
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[var(--text-primary)]">
                  {strongTopics.length}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Exam-ready with light maintenance
                </p>
              </Card>

              <Card className="sm:col-span-3 flex flex-col gap-4 bg-teal-50/60 dark:bg-teal-950/20 border-teal-200 dark:border-teal-900">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Prescribed Next Step
                    </h3>
                    <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                      Generate or refresh your Revision Plan to allocate study time
                      proportionally to <code className="font-mono text-xs">(1 - mastery) × examWeight</code>.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Link href="/flashcards">
                      <Button variant="secondary">
                        <Layers className="h-4 w-4" aria-hidden="true" />
                        <span>Drill Flashcards</span>
                      </Button>
                    </Link>
                    <Link href="/plan">
                      <Button variant="primary">
                        <span>Open Revision Plan</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </Link>
                  </div>
                </div>

                {(planStats || daysUntilExam !== null) && (
                  <div className="flex flex-wrap items-center gap-3 border-t border-teal-200/70 pt-3 dark:border-teal-900/60 text-xs text-[var(--text-secondary)]">
                    {planStats && planStats.total > 0 && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <CalendarClock className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                        Plan Progress: {planStats.done} / {planStats.total} tasks completed
                      </span>
                    )}
                    {daysUntilExam !== null && (
                      <StatusBadge status="teal">
                        {daysUntilExam} day{daysUntilExam === 1 ? "" : "s"} until exam
                      </StatusBadge>
                    )}
                  </div>
                )}
              </Card>
            </div>
          </div>

          {/* Grouped Topic Cards: Weak -> Medium -> Strong */}
          {[
            {
              title: "Weak Topics — Immediate Remediation",
              status: "weak" as const,
              items: weakTopics,
            },
            {
              title: "Medium Topics — Consolidate & Revisit",
              status: "medium" as const,
              items: mediumTopics,
            },
            {
              title: "Strong Topics — Exam Ready",
              status: "strong" as const,
              items: strongTopics,
            },
          ]
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <section key={group.status} className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={group.status}>
                    {group.items.length} topic{group.items.length === 1 ? "" : "s"}
                  </StatusBadge>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    {group.title}
                  </h2>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {group.items.map((topic) => {
                    const masteryPct = Math.round(topic.mastery * 100);
                    const weightPct = Math.round(topic.examWeight * 100);
                    const barColor =
                      topic.status === "weak"
                        ? "bg-red-500"
                        : topic.status === "medium"
                        ? "bg-amber-500"
                        : "bg-emerald-500";

                    return (
                      <Card key={topic.topicId} className="flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                                {topic.topicName}
                              </h3>
                              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                Exam weight: <strong>{weightPct}%</strong>
                              </p>
                            </div>
                            <StatusBadge status={topic.status}>
                              {masteryPct}% mastery
                            </StatusBadge>
                          </div>

                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.max(4, masteryPct)}%` }}
                            />
                          </div>

                          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                            {topic.reason}
                          </p>

                          {topic.citation && (
                            <button
                              type="button"
                              onClick={() => openCitationChunk(topic.citation!)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300 cursor-pointer"
                            >
                              <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-[260px]">
                                {topic.citation.label}
                              </span>
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                          <Link
                            href={`/explain?topic=${encodeURIComponent(
                              topic.topicName
                            )}`}
                          >
                            <Button variant="secondary" size="sm">
                              <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Explain this topic</span>
                            </Button>
                          </Link>
                          <Link
                            href={`/quiz?topic=${encodeURIComponent(
                              topic.topicId
                            )}`}
                          >
                            <Button variant="primary" size="sm">
                              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Practice this topic</span>
                            </Button>
                          </Link>
                          <Link
                            href={`/flashcards?topic=${encodeURIComponent(
                              topic.topicId
                            )}`}
                          >
                            <Button variant="ghost" size="sm">
                              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Flashcards</span>
                            </Button>
                          </Link>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
        </>
      )}

      <CitationDrawer
        citation={drawerCitation}
        onClose={() => setDrawerCitation(null)}
      />
    </motion.div>
  );
}
