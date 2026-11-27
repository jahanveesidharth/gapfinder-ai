import type { MasteryStatus } from "@/lib/schemas";

export interface TopicAttemptAnswerInput {
  attemptId: string;
  attemptCreatedAt: string;
  topicId: string;
  questionText: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  feedback: string;
}

export interface ComputedTopicMastery {
  topicId: string;
  mastery: number;
  status: MasteryStatus;
  correctCount: number;
  totalCount: number;
  wrongEvidence: Array<{
    questionText: string;
    userAnswer: string;
    correctAnswer: string;
    feedback: string;
  }>;
}

export function classifyMasteryStatus(mastery: number): MasteryStatus {
  if (mastery < 0.5) return "weak";
  if (mastery <= 0.75) return "medium";
  return "strong";
}

/**
 * Deterministic, recency-weighted mastery calculation IN CODE.
 * - Weak: < 50%
 * - Medium: 50% - 75%
 * - Strong: > 75%
 *
 * More recent attempts carry higher weight (decay = 0.72 per older attempt step)
 * so re-testing updates mastery realistically without erasing prior history.
 */
export function computeTopicMasteryMap(
  answers: TopicAttemptAnswerInput[],
  decay = 0.72
): Map<string, ComputedTopicMastery> {
  const result = new Map<string, ComputedTopicMastery>();
  if (answers.length === 0) return result;

  // Determine global chronological order of attempts (oldest = 0 .. newest = max)
  const attemptDates = new Map<string, number>();
  for (const ans of answers) {
    const ts = new Date(ans.attemptCreatedAt).getTime();
    if (!attemptDates.has(ans.attemptId)) {
      attemptDates.set(ans.attemptId, Number.isFinite(ts) ? ts : 0);
    }
  }
  const orderedAttempts = Array.from(attemptDates.entries())
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);

  const attemptRank = new Map<string, number>();
  orderedAttempts.forEach((id, idx) => attemptRank.set(id, idx));

  const byTopic = new Map<string, TopicAttemptAnswerInput[]>();
  for (const ans of answers) {
    const list = byTopic.get(ans.topicId) ?? [];
    list.push(ans);
    byTopic.set(ans.topicId, list);
  }

  for (const [topicId, topicAnswers] of byTopic.entries()) {
    // Use per-topic attempt recency so only attempts covering this topic determine decay steps
    const topicAttemptIds = Array.from(
      new Set(topicAnswers.map((a) => a.attemptId))
    ).sort((a, b) => (attemptRank.get(a) ?? 0) - (attemptRank.get(b) ?? 0));

    const maxTopicIdx = topicAttemptIds.length - 1;
    const topicAttemptWeight = new Map<string, number>();
    topicAttemptIds.forEach((id, idx) => {
      const stepsAgo = maxTopicIdx - idx;
      topicAttemptWeight.set(id, Math.pow(decay, stepsAgo));
    });

    let weightedCorrect = 0;
    let weightedTotal = 0;
    let correctCount = 0;
    const wrongEvidence: ComputedTopicMastery["wrongEvidence"] = [];

    // Sort answers newest first so wrongEvidence highlights latest mistakes
    const sortedTopicAnswers = [...topicAnswers].sort(
      (a, b) =>
        (attemptRank.get(b.attemptId) ?? 0) - (attemptRank.get(a.attemptId) ?? 0)
    );

    for (const ans of sortedTopicAnswers) {
      const w = topicAttemptWeight.get(ans.attemptId) ?? 1;
      weightedTotal += w;
      if (ans.isCorrect) {
        weightedCorrect += w;
        correctCount += 1;
      } else {
        wrongEvidence.push({
          questionText: ans.questionText,
          userAnswer: ans.userAnswer,
          correctAnswer: ans.correctAnswer,
          feedback: ans.feedback,
        });
      }
    }

    const mastery =
      weightedTotal > 0
        ? Number((weightedCorrect / weightedTotal).toFixed(4))
        : 0;

    result.set(topicId, {
      topicId,
      mastery,
      status: classifyMasteryStatus(mastery),
      correctCount,
      totalCount: topicAnswers.length,
      wrongEvidence: wrongEvidence.slice(0, 6),
    });
  }

  return result;
}
