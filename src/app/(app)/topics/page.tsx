"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  GitBranch,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

interface TopicNode {
  id: string;
  parentId: string | null;
  name: string;
  examWeight: number;
  orderIdx: number;
  pastQuestionCount: number;
  pastQuestions: Array<{ id: string; text: string }>;
}

export default function TopicMapPage() {
  const [topics, setTopics] = useState<TopicNode[]>([]);
  const [totalPQ, setTotalPQ] = useState(0);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const fetchTopics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/topic-map");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load topic map.");
      const list: TopicNode[] = json.topics ?? [];
      setTopics(list);
      setTotalPQ(json.totalPastQuestions ?? 0);

      // Expand parent topics by default
      const initialExpanded: Record<string, boolean> = {};
      for (const t of list) {
        if (!t.parentId) initialExpanded[t.id] = true;
      }
      setExpanded(initialExpanded);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load topic map.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/topic-map")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load topic map.");
        return json;
      })
      .then((json) => {
        if (!active) return;
        const list: TopicNode[] = json.topics ?? [];
        setTopics(list);
        setTotalPQ(json.totalPastQuestions ?? 0);
        const initialExpanded: Record<string, boolean> = {};
        for (const t of list) {
          if (!t.parentId) initialExpanded[t.id] = true;
        }
        setExpanded(initialExpanded);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load topic map.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBuildTopicMap = async () => {
    setBuilding(true);
    setError(null);
    try {
      const res = await fetch("/api/topic-map", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to build topic map.");
      await fetchTopics();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build topic map.");
    } finally {
      setBuilding(false);
    }
  };

  const parents = topics.filter((t) => !t.parentId);
  const childrenByParent = new Map<string, TopicNode[]>();
  for (const t of topics) {
    if (t.parentId) {
      const arr = childrenByParent.get(t.parentId) ?? [];
      arr.push(t);
      childrenByParent.set(t.parentId, arr);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Topic Map &amp; Exam Weightage
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Hierarchy extracted from your syllabus, with{" "}
            <code className="font-mono text-xs">exam_weight</code> computed
            deterministically from {totalPQ} past-paper question{totalPQ === 1 ? "" : "s"}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="primary"
            onClick={handleBuildTopicMap}
            disabled={building}
          >
            {building ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <GitBranch className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{building ? "Building topic map..." : "Build topic map"}</span>
          </Button>

          {topics.length > 0 && (
            <Link href="/quiz">
              <Button variant="secondary">
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>Start Diagnostic Quiz</span>
              </Button>
            </Link>
          )}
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

      {loading ? (
        <Card className="py-10 text-center text-sm text-[var(--text-secondary)]">
          Loading topic hierarchy...
        </Card>
      ) : topics.length === 0 ? (
        <Card className="py-12 text-center">
          <EmptyStateIllustration variant="topics" />
          <h2 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            No topic map built yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Once you have uploaded a syllabus and past papers (or loaded sample
            material), click <strong>Build topic map</strong> to extract topics
            and map past questions.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/upload">
              <Button variant="secondary">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Go to Upload Materials</span>
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {parents.map((parent) => {
            const children = childrenByParent.get(parent.id) ?? [];
            const isOpen = Boolean(expanded[parent.id]);
            const parentWeightPct = Math.round(parent.examWeight * 100);
            const totalLinkedPQ =
              parent.pastQuestionCount +
              children.reduce((s, c) => s + c.pastQuestionCount, 0);

            return (
              <Card key={parent.id} className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => ({
                        ...prev,
                        [parent.id]: !isOpen,
                      }))
                    }
                    aria-expanded={isOpen}
                    className="flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                    )}
                    <span className="text-base font-semibold text-[var(--text-primary)]">
                      {parent.name}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status="teal">
                      {totalLinkedPQ} past Q{totalLinkedPQ === 1 ? "" : "s"}
                    </StatusBadge>
                    <div className="flex items-center gap-2 min-w-36">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                        <div
                          className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                          style={{ width: `${Math.max(4, parentWeightPct)}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                        {parentWeightPct}% weight
                      </span>
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="space-y-2.5 border-l-2 border-teal-200 pl-4 ml-2 dark:border-teal-800">
                    {children.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        No subtopics nested under this unit.
                      </p>
                    ) : (
                      children.map((sub) => {
                        const subWeightPct = Math.round(sub.examWeight * 100);
                        const subOpen = Boolean(expanded[sub.id]);
                        return (
                          <div
                            key={sub.id}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 p-3.5"
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-[var(--text-primary)]">
                                  {sub.name}
                                </span>
                                <StatusBadge status="neutral">
                                  {sub.pastQuestionCount} past Q
                                  {sub.pastQuestionCount === 1 ? "" : "s"}
                                </StatusBadge>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2 w-32">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                                    <div
                                      className="h-full rounded-full bg-teal-500"
                                      style={{
                                        width: `${Math.max(4, subWeightPct)}%`,
                                      }}
                                    />
                                  </div>
                                  <span className="text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                                    {subWeightPct}%
                                  </span>
                                </div>

                                {sub.pastQuestions.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpanded((prev) => ({
                                        ...prev,
                                        [sub.id]: !subOpen,
                                      }))
                                    }
                                    className="text-xs font-medium text-teal-600 hover:underline dark:text-teal-400 cursor-pointer"
                                  >
                                    {subOpen ? "Hide Qs" : "View Qs"}
                                  </button>
                                )}
                              </div>
                            </div>

                            {subOpen && sub.pastQuestions.length > 0 && (
                              <ul className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-[var(--text-secondary)]">
                                {sub.pastQuestions.map((pq) => (
                                  <li key={pq.id} className="leading-relaxed">
                                    • {pq.text}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
