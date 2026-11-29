"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Loader2,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

interface AttemptHistoryItem {
  id: string;
  attemptNumber: number;
  createdAt: string;
  score: number;
  total: number;
  accuracyPct: number;
  topicMasteries: Record<string, number>;
}

interface GapTopic {
  topicId: string;
  topicName: string;
  mastery: number;
  status: "weak" | "medium" | "strong";
}

const LINE_COLORS = [
  "#0d9488",
  "#d97706",
  "#2563eb",
  "#dc2626",
  "#7c3aed",
  "#059669",
  "#db2777",
];

export default function ProgressDashboardPage() {
  const [attempts, setAttempts] = useState<AttemptHistoryItem[]>([]);
  const [topics, setTopics] = useState<GapTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/gap-report");
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load progress.");
        setAttempts(json.attemptHistory ?? []);
        setTopics(json.topics ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load progress.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center text-sm text-[var(--text-secondary)]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-teal-600" aria-hidden="true" />
        Loading progress analytics...
      </div>
    );
  }

  // Compute Most Improved (largest positive delta between first and latest recorded mastery) & Still Weak
  const topicNames = Array.from(
    new Set(attempts.flatMap((a) => Object.keys(a.topicMasteries)))
  );

  let mostImproved: { name: string; delta: number; current: number } | null = null;
  for (const name of topicNames) {
    const vals = attempts
      .map((a) => a.topicMasteries[name])
      .filter((v): v is number => typeof v === "number");
    if (vals.length >= 2) {
      const delta = vals[vals.length - 1]! - vals[0]!;
      if (!mostImproved || delta > mostImproved.delta) {
        mostImproved = { name, delta, current: vals[vals.length - 1]! };
      }
    }
  }

  const stillWeak = topics.filter((t) => t.status === "weak");

  const lineChartData = attempts.map((a) => ({
    label: `Attempt #${a.attemptNumber}`,
    ...a.topicMasteries,
  }));

  const scoreChartData = attempts.map((a) => ({
    label: `Attempt #${a.attemptNumber}`,
    accuracyPct: a.accuracyPct,
    scoreText: `${a.score}/${a.total}`,
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Progress Dashboard
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Track topic mastery trends and quiz accuracy across diagnostic
            re-tests.
          </p>
        </div>

        <Link href="/quiz">
          <Button variant="primary">Take Another Diagnostic</Button>
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {attempts.length === 0 ? (
        <Card className="py-12 text-center">
          <EmptyStateIllustration variant="progress" />
          <h2 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            No diagnostic attempts recorded yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Complete a diagnostic quiz to establish your baseline, then re-test
            after following your revision plan to watch mastery rise.
          </p>
        </Card>
      ) : (
        <>
          {/* Callouts: Most Improved & Still Weak */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-emerald-200 dark:border-emerald-900/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Most Improved
                </span>
                <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              </div>
              {mostImproved ? (
                <div className="mt-3">
                  <p className="text-lg font-bold text-[var(--text-primary)]">
                    {mostImproved.name}
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {mostImproved.delta >= 0 ? `+${mostImproved.delta}%` : `${mostImproved.delta}%`}{" "}
                    change since Attempt #1 (now at {mostImproved.current}% mastery)
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  Complete at least 2 diagnostic attempts to measure topic
                  improvement over time.
                </p>
              )}
            </Card>

            <Card className="border-red-200 dark:border-red-900/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">
                  Still Weak (&lt;50%)
                </span>
                <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
              </div>
              {stillWeak.length > 0 ? (
                <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {stillWeak.map((t) => (
                      <StatusBadge key={t.topicId} status="weak">
                        {t.topicName} ({Math.round(t.mastery * 100)}%)
                      </StatusBadge>
                    ))}
                  </div>
                  <Link
                    href="/quiz"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:underline dark:text-teal-400"
                  >
                    <span>Target these in a focused re-test</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  No topics are currently below 50% mastery. Keep up spaced
                  revisits!
                </p>
              )}
            </Card>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Mastery per Topic Across Attempts (%)
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Weighted mastery percentage (0–100%) per diagnostic snapshot
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={lineChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                      stroke="var(--border-subtle)"
                    />
                    <YAxis
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                      stroke="var(--border-subtle)"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                      formatter={(val: unknown) => `${String(val)}%`}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {topicNames.map((name, idx) => (
                      <Line
                        key={name}
                        type="monotone"
                        dataKey={name}
                        stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Quiz Score Trend (%)
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Raw quiz accuracy percentage per diagnostic attempt
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoreChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                      stroke="var(--border-subtle)"
                    />
                    <YAxis
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                      stroke="var(--border-subtle)"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                      formatter={(val: unknown) => [`${String(val)}%`, "Score"]}
                    />
                    <Bar
                      dataKey="accuracyPct"
                      name="Quiz Accuracy %"
                      fill="#0d9488"
                      radius={[8, 8, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Attempts Table */}
          <Card className="overflow-x-auto">
            <h2 className="mb-4 text-base font-semibold text-[var(--text-primary)]">
              Attempt History
            </h2>
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Diagnostic quiz attempts with scores and timestamps
              </caption>
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs uppercase text-[var(--text-secondary)]">
                  <th scope="col" className="py-2.5 pr-4">
                    Attempt
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Date
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Score
                  </th>
                  <th scope="col" className="py-2.5">
                    Accuracy
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <th scope="row" className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                      Attempt #{a.attemptNumber}
                    </th>
                    <td className="py-3 pr-4 text-[var(--text-secondary)]">
                      {new Date(a.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                      {a.score} / {a.total}
                    </td>
                    <td className="py-3">
                      <StatusBadge
                        status={
                          a.accuracyPct < 50
                            ? "weak"
                            : a.accuracyPct <= 75
                            ? "medium"
                            : "strong"
                        }
                      >
                        {a.accuracyPct}%
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
