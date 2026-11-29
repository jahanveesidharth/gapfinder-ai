"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Layers,
  Loader2,
  MessageSquareText,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  CitationDrawer,
  type CitationDrawerData,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

interface TopicOption {
  id: string;
  parentId: string | null;
  name: string;
  examWeight: number;
}

interface QuizQuestion {
  id: string;
  topicId: string;
  topicName: string;
  type: "mcq" | "short";
  question: string;
  options: string[] | null;
  difficulty: string;
  citation: {
    label: string;
    chunkId: string;
    excerpt: string;
    fullPassage: string;
  };
}

interface EvaluatedItem {
  questionId: string;
  topicId: string;
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
  why: string;
  citation: {
    label: string;
    chunkId: string;
    excerpt: string;
    fullPassage: string;
  };
}

function DiagnosticQuizInner() {
  const searchParams = useSearchParams();
  const preselectedTopic = searchParams.get("topic");

  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState(6);

  const [loadingTopics, setLoadingTopics] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const [evaluation, setEvaluation] = useState<{
    score: number;
    total: number;
    results: EvaluatedItem[];
  } | null>(null);

  const [drawerCitation, setDrawerCitation] =
    useState<CitationDrawerData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const quizActive = questions.length > 0 && !evaluation;

  useEffect(() => {
    if (!quizActive) return;
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [quizActive]);

  useEffect(() => {
    if (!quizActive) return;
    const q = questions[currentIdx];
    if (!q || q.type !== "mcq" || !q.options) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= 4 && q.options?.[num - 1]) {
        setAnswers((prev) => ({ ...prev, [q.id]: q.options![num - 1]! }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quizActive, questions, currentIdx]);

  const formatElapsed = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  useEffect(() => {
    const loadTopics = async () => {
      setLoadingTopics(true);
      try {
        const res = await fetch("/api/topic-map");
        const json = await res.json();
        const list: TopicOption[] = json.topics ?? [];
        const leaves = list.filter(
          (t) => !list.some((other) => other.parentId === t.id)
        );
        const usable = leaves.length > 0 ? leaves : list;
        setTopics(usable);

        if (preselectedTopic && usable.some((t) => t.id === preselectedTopic)) {
          setSelectedTopicIds([preselectedTopic]);
        } else {
          setSelectedTopicIds(usable.map((t) => t.id));
        }
      } catch {
        setError("Failed to load topics.");
      } finally {
        setLoadingTopics(false);
      }
    };
    loadTopics();
  }, [preselectedTopic]);

  const toggleTopic = (id: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerateQuiz = async () => {
    setGenerating(true);
    setError(null);
    setEvaluation(null);
    setAnswers({});
    setCurrentIdx(0);
    setElapsedSec(0);

    try {
      const res = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicIds: selectedTopicIds,
          count: questionCount,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate quiz.");
      setQuestions(json.questions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate quiz.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        answers: questions.map((q) => ({
          questionId: q.id,
          userAnswer: answers[q.id] ?? "",
        })),
      };
      const res = await fetch("/api/quiz/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to evaluate quiz.");
      setEvaluation({
        score: json.score,
        total: json.total,
        results: json.results ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to evaluate quiz.");
    } finally {
      setSubmitting(false);
    }
  };

  const currentQuestion = questions[currentIdx];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          Diagnostic Quiz
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Every question is grounded in an indexed chunk of your notes. Click
          any citation chip to inspect the exact source passage.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {loadingTopics ? (
        <Card className="py-10 text-center text-sm text-[var(--text-secondary)]">
          Loading topics...
        </Card>
      ) : topics.length === 0 ? (
        <Card className="py-12 text-center">
          <EmptyStateIllustration variant="quiz" />
          <h2 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
            Build a Topic Map first
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Diagnostic quizzes sample questions per topic from your indexed
            study notes.
          </p>
          <div className="mt-6">
            <Link href="/topics">
              <Button variant="primary">Go to Topic Map</Button>
            </Link>
          </div>
        </Card>
      ) : evaluation ? (
        /* Results Screen */
        <div className="space-y-6">
          <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-teal-50/60 dark:bg-teal-950/25 border-teal-200 dark:border-teal-800">
            <div>
              <StatusBadge status="teal">Diagnostic Complete</StatusBadge>
              <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                Score: {evaluation.score} / {evaluation.total} (
                {evaluation.total > 0
                  ? Math.round((evaluation.score / evaluation.total) * 100)
                  : 0}
                %)
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Your Gap Report has been updated with recency-weighted mastery.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link href="/">
                <Button variant="primary">
                  <span>View Gap Report</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link href="/plan">
                <Button variant="secondary">Update Revision Plan</Button>
              </Link>
              <Button
                variant="ghost"
                onClick={() => {
                  setQuestions([]);
                  setEvaluation(null);
                }}
              >
                New Quiz
              </Button>
            </div>
          </Card>

          <div className="space-y-4">
            {evaluation.results.map((res, idx) => {
              const q = questions.find((item) => item.id === res.questionId);
              return (
                <Card key={res.questionId} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--text-secondary)]">
                        Q{idx + 1}
                      </span>
                      <StatusBadge status={res.isCorrect ? "strong" : "weak"}>
                        {res.isCorrect ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>Correct</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3 w-3" aria-hidden="true" />
                            <span>Needs Review</span>
                          </>
                        )}
                      </StatusBadge>
                      {q && <StatusBadge status="neutral">{q.topicName}</StatusBadge>}
                    </div>

                    <button
                      type="button"
                      onClick={() => setDrawerCitation(res.citation)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300 cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{res.citation.label}</span>
                    </button>
                  </div>

                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {q?.question}
                  </p>

                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                      <span className="font-semibold text-[var(--text-secondary)]">
                        Your Answer:
                      </span>{" "}
                      <span className="text-[var(--text-primary)]">
                        {res.userAnswer || "(Blank)"}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                      <span className="font-semibold text-[var(--text-secondary)]">
                        Key Answer:
                      </span>{" "}
                      <span className="text-[var(--text-primary)]">
                        {res.correctAnswer}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Why: </strong>
                    {res.why}
                  </p>

                  {!res.isCorrect && q && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <Link href={`/explain?topic=${encodeURIComponent(q.topicName)}`}>
                        <Button variant="secondary" size="sm">
                          <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Explain this mistake</span>
                        </Button>
                      </Link>
                      <Link href={`/flashcards?topic=${encodeURIComponent(q.topicId)}`}>
                        <Button variant="ghost" size="sm">
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Drill in Flashcards</span>
                        </Button>
                      </Link>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      ) : questions.length === 0 ? (
        /* Setup Screen */
        <Card className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Configure Diagnostic Session
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Select which topics to diagnose and how many questions to
                generate.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedTopicIds(topics.map((t) => t.id))}
              >
                Select all
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedTopicIds([])}
              >
                Clear
              </Button>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {topics.map((t) => {
              const checked = selectedTopicIds.includes(t.id);
              return (
                <label
                  key={t.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-sm cursor-pointer transition-colors ${
                    checked
                      ? "border-teal-400 bg-teal-50/50 dark:border-teal-700 dark:bg-teal-950/30"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTopic(t.id)}
                      className="h-4 w-4 rounded"
                    />
                    <span className="font-medium text-[var(--text-primary)]">
                      {t.name}
                    </span>
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {Math.round(t.examWeight * 100)}%
                  </span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center gap-3">
              <label
                htmlFor="question-count"
                className="text-sm font-medium text-[var(--text-primary)]"
              >
                Questions:
              </label>
              <select
                id="question-count"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
              >
                {[4, 6, 8, 10, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} questions
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="primary"
              size="lg"
              disabled={generating || selectedTopicIds.length === 0}
              onClick={handleGenerateQuiz}
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {generating
                  ? "Generating grounded quiz..."
                  : "Generate Diagnostic Quiz"}
              </span>
            </Button>
          </div>
        </Card>
      ) : (
        /* Active Question-by-Question Quiz */
        currentQuestion && (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                <span>
                  Question {currentIdx + 1} of {questions.length}
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    {formatElapsed(elapsedSec)}
                  </span>
                  <span>
                    {Object.values(answers).filter((a) => a.trim().length > 0).length} answered
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-200 dark:bg-teal-400"
                  style={{
                    width: `${((currentIdx + 1) / questions.length) * 100}%`,
                  }}
                />
              </div>
            </div>

            <Card className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge status="teal">{currentQuestion.topicName}</StatusBadge>
                  <StatusBadge status="neutral">
                    {currentQuestion.type === "mcq" ? "Multiple Choice" : "Short Answer"} •{" "}
                    {currentQuestion.difficulty}
                  </StatusBadge>
                </div>

                <button
                  type="button"
                  onClick={() => setDrawerCitation(currentQuestion.citation)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Source: {currentQuestion.citation.label}</span>
                </button>
              </div>

              <h2 className="text-lg font-semibold leading-snug text-[var(--text-primary)]">
                {currentQuestion.question}
              </h2>

              {currentQuestion.type === "mcq" && currentQuestion.options ? (
                <fieldset className="space-y-2.5">
                  <legend className="sr-only">Choose one option</legend>
                  {currentQuestion.options.map((opt, optIdx) => {
                    const selected = answers[currentQuestion.id] === opt;
                    const inputId = `q-${currentQuestion.id}-opt-${optIdx}`;
                    return (
                      <label
                        key={inputId}
                        htmlFor={inputId}
                        className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm cursor-pointer transition-colors ${
                          selected
                            ? "border-teal-500 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40"
                            : "border-[var(--border-subtle)] hover:bg-[var(--bg-muted)]/60"
                        }`}
                      >
                        <input
                          id={inputId}
                          type="radio"
                          name={`question-${currentQuestion.id}`}
                          value={opt}
                          checked={selected}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [currentQuestion.id]: opt,
                            }))
                          }
                          className="mt-0.5 h-4 w-4 shrink-0"
                        />
                        <span className="text-[var(--text-primary)]">{opt}</span>
                      </label>
                    );
                  })}
                </fieldset>
              ) : (
                <div>
                  <label
                    htmlFor={`short-${currentQuestion.id}`}
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Your answer (graded against the cited source passage)
                  </label>
                  <Textarea
                    id={`short-${currentQuestion.id}`}
                    rows={4}
                    placeholder="Write a concise, mechanism-focused answer..."
                    value={answers[currentQuestion.id] ?? ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQuestion.id]: e.target.value,
                      }))
                    }
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
                <Button
                  variant="secondary"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </Button>

                {currentIdx < questions.length - 1 ? (
                  <Button
                    variant="primary"
                    onClick={() =>
                      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                    }
                  >
                    <span>Next</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    disabled={submitting}
                    onClick={handleSubmitQuiz}
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {submitting ? "Evaluating & Diagnosing..." : "Submit Diagnostic"}
                    </span>
                  </Button>
                )}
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

export default function DiagnosticQuizPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
          Loading quiz...
        </div>
      }
    >
      <DiagnosticQuizInner />
    </Suspense>
  );
}
