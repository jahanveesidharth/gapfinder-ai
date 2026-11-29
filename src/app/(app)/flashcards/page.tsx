"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  Button,
  Card,
  CitationDrawer,
  type CitationDrawerData,
  StatusBadge,
} from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

interface FlashcardItem {
  id: string;
  topicId: string;
  topicName: string;
  masteryStatus: "weak" | "medium" | "strong";
  masteryPct: number | null;
  front: string;
  back: string;
  explanation: string;
  difficulty: string;
  citation: {
    label: string;
    chunkId: string;
    excerpt: string;
    fullPassage: string;
  };
}

interface TopicFilterItem {
  id: string;
  name: string;
  status: "weak" | "medium" | "strong";
}

function FlashcardsInner() {
  const searchParams = useSearchParams();
  const initialTopic = searchParams.get("topic") ?? "";

  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [topics, setTopics] = useState<TopicFilterItem[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopic);
  const [weakOnly, setWeakOnly] = useState(!initialTopic);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [ratings, setRatings] = useState<Record<string, "shaky" | "locked">>({});
  const [drawerCitation, setDrawerCitation] =
    useState<CitationDrawerData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadDeck = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (selectedTopicId) {
        qs.set("topicId", selectedTopicId);
      } else if (weakOnly) {
        qs.set("weakOnly", "true");
      }
      const res = await fetch(`/api/flashcards?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load flashcards.");
      setCards(json.cards ?? []);
      setTopics(json.topics ?? []);
      setCurrentIdx(0);
      setFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load flashcards.");
    } finally {
      setLoading(false);
    }
  }, [selectedTopicId, weakOnly]);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (selectedTopicId) {
      qs.set("topicId", selectedTopicId);
    } else if (weakOnly) {
      qs.set("weakOnly", "true");
    }
    fetch(`/api/flashcards?${qs.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load flashcards.");
        return json;
      })
      .then((json) => {
        if (!active) return;
        setCards(json.cards ?? []);
        setTopics(json.topics ?? []);
        setCurrentIdx(0);
        setFlipped(false);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load flashcards.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTopicId, weakOnly]);

  const currentCard = cards[currentIdx];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === "Space" && currentCard) {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight" && cards.length > 0) {
        setCurrentIdx((i) => Math.min(cards.length - 1, i + 1));
        setFlipped(false);
      } else if (e.key === "ArrowLeft" && cards.length > 0) {
        setCurrentIdx((i) => Math.max(0, i - 1));
        setFlipped(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cards.length, currentCard]);

  const handleGenerateFresh = async () => {
    setGenerating(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicIds: selectedTopicId ? [selectedTopicId] : undefined,
          weakOnly: !selectedTopicId && weakOnly,
          count: 6,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate flashcards.");
      setStatusMsg(
        `Generated ${json.createdCount ?? 0} citation-backed active recall card(s).`
      );
      await loadDeck();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate flashcards."
      );
    } finally {
      setGenerating(false);
    }
  };

  const markCard = (rating: "shaky" | "locked") => {
    if (!currentCard) return;
    setRatings((prev) => ({ ...prev, [currentCard.id]: rating }));
    if (currentIdx < cards.length - 1) {
      setCurrentIdx((i) => i + 1);
      setFlipped(false);
    }
  };

  const lockedCount = Object.values(ratings).filter((r) => r === "locked").length;
  const shakyCount = Object.values(ratings).filter((r) => r === "shaky").length;

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Active Recall Sprint</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Grounded Flashcards
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Drill weak topics with citation-verified recall cards. Press{" "}
            <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-[11px] font-mono">
              Space
            </kbd>{" "}
            to flip or{" "}
            <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-[11px] font-mono">
              ← / →
            </kbd>{" "}
            to step.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={handleGenerateFresh}
          disabled={generating || topics.length === 0}
        >
          {generating ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{generating ? "Generating cards..." : "Generate Fresh Cards"}</span>
        </Button>
      </div>

      {/* Filters & Session Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedTopicId("");
              setWeakOnly(true);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              !selectedTopicId && weakOnly
                ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
          >
            Weak &amp; Medium Priority
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedTopicId("");
              setWeakOnly(false);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              !selectedTopicId && !weakOnly
                ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
          >
            All Topics
          </button>

          {topics.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedTopicId(t.id);
                setWeakOnly(false);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                selectedTopicId === t.id
                  ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-teal-400"
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge status="strong">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            <span>{lockedCount} locked</span>
          </StatusBadge>
          <StatusBadge status="medium">
            <Flame className="h-3 w-3" aria-hidden="true" />
            <span>{shakyCount} shaky</span>
          </StatusBadge>
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-2xl border border-teal-200 bg-teal-50 p-3.5 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300"
        >
          {statusMsg}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <Card className="py-12 text-center text-sm text-[var(--text-secondary)]">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-teal-600" aria-hidden="true" />
          Loading your active recall deck...
        </Card>
      ) : cards.length === 0 ? (
        <Card className="py-12 text-center">
          <EmptyStateIllustration variant="quiz" />
          <h2 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            No flashcards in this filter yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            {topics.length === 0
              ? "Build your Topic Map first, then generate grounded flashcards from your notes."
              : "Click Generate Fresh Cards above to synthesize active-recall flashcards from your indexed chapters."}
          </p>
          {topics.length === 0 && (
            <div className="mt-6">
              <Link href="/topics">
                <Button variant="primary">Go to Topic Map</Button>
              </Link>
            </div>
          )}
        </Card>
      ) : (
        currentCard && (
          <div className="mx-auto max-w-3xl space-y-5">
            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                <span>
                  Card {currentIdx + 1} of {cards.length}
                </span>
                <span>{currentCard.topicName}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                <div
                  className="h-full rounded-full bg-teal-500 transition-[width] duration-200"
                  style={{ width: `${((currentIdx + 1) / cards.length) * 100}%` }}
                />
              </div>
            </div>

            {/* Interactive Flip Card */}
            <Card className="relative min-h-[290px] flex flex-col justify-between gap-6 border-teal-500/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge status={currentCard.masteryStatus}>
                    {currentCard.masteryStatus.toUpperCase()}
                    {currentCard.masteryPct !== null ? ` • ${currentCard.masteryPct}%` : ""}
                  </StatusBadge>
                  <StatusBadge status="neutral">
                    {flipped ? "Answer Key" : "Recall Prompt"} • {currentCard.difficulty}
                  </StatusBadge>
                </div>

                <button
                  type="button"
                  onClick={() => setDrawerCitation(currentCard.citation)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{currentCard.citation.label}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="flex-1 text-left rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/45 p-6 transition-colors hover:border-teal-400/60 cursor-pointer"
              >
                {!flipped ? (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                      Prompt — Click or press Space to reveal
                    </p>
                    <p className="text-lg sm:text-xl font-semibold leading-snug text-[var(--text-primary)]">
                      {currentCard.front}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Grounded Answer
                    </p>
                    <p className="text-base sm:text-lg font-semibold leading-relaxed text-[var(--text-primary)]">
                      {currentCard.back}
                    </p>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {currentCard.explanation}
                    </p>
                  </div>
                )}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentIdx === 0}
                    onClick={() => {
                      setCurrentIdx((i) => Math.max(0, i - 1));
                      setFlipped(false);
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Prev</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFlipped((f) => !f)}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>{flipped ? "Show Prompt" : "Flip Card"}</span>
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => markCard("shaky")}
                  >
                    <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>Still Shaky</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => markCard("locked")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Nailed It</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentIdx >= cards.length - 1}
                    onClick={() => {
                      setCurrentIdx((i) => Math.min(cards.length - 1, i + 1));
                      setFlipped(false);
                    }}
                  >
                    <span>Next</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )
      )}

      <CitationDrawer
        citation={drawerCitation}
        onClose={() => setDrawerCitation(null)}
      />
    </div>
  );
}

export default function FlashcardsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
          <Layers className="mx-auto h-6 w-6 text-teal-600" />
        </div>
      }
    >
      <FlashcardsInner />
    </Suspense>
  );
}
