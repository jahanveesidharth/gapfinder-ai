import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeTopicMasteryMap,
  type TopicAttemptAnswerInput,
} from "@/server/domain/mastery";
import { generateTopicMasteryReason } from "@/server/generation/services";

export interface GapReportTopicRow {
  topicId: string;
  topicName: string;
  parentId: string | null;
  examWeight: number;
  mastery: number;
  status: "weak" | "medium" | "strong";
  reason: string;
  attemptId: string | null;
}

/**
 * Computes recency-weighted mastery IN CODE across all user attempts,
 * generates human-readable 1-line clinical reasons from wrong-answer evidence,
 * and persists a snapshot to `topic_mastery`.
 */
export async function recomputeAndPersistGapReport(
  supabase: SupabaseClient,
  userId: string,
  latestAttemptId?: string | null
): Promise<GapReportTopicRow[]> {
  const [{ data: topics }, { data: attempts }] = await Promise.all([
    supabase
      .from("topics")
      .select("id, name, parent_id, exam_weight, order_idx")
      .eq("user_id", userId)
      .order("order_idx", { ascending: true }),
    supabase
      .from("attempts")
      .select("id, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
  ]);

  if (!topics || topics.length === 0 || !attempts || attempts.length === 0) {
    return [];
  }

  const attemptIds = attempts.map((a) => a.id);
  const attemptDateById = new Map(attempts.map((a) => [a.id, a.created_at]));

  const { data: rawAnswers } = await supabase
    .from("attempt_answers")
    .select(
      "attempt_id, question_id, topic_id, user_answer, is_correct, feedback"
    )
    .in("attempt_id", attemptIds);

  if (!rawAnswers || rawAnswers.length === 0) {
    return [];
  }

  const questionIds = Array.from(new Set(rawAnswers.map((a) => a.question_id)));
  const { data: questions } = await supabase
    .from("questions_bank")
    .select("id, question, correct_answer")
    .in("id", questionIds);

  const questionMap = new Map(
    (questions ?? []).map((q) => [
      q.id,
      { question: q.question, correctAnswer: q.correct_answer },
    ])
  );

  const inputs: TopicAttemptAnswerInput[] = rawAnswers.map((a) => {
    const q = questionMap.get(a.question_id);
    return {
      attemptId: a.attempt_id,
      attemptCreatedAt:
        attemptDateById.get(a.attempt_id) ?? new Date().toISOString(),
      topicId: a.topic_id,
      questionText: q?.question ?? "Diagnostic question",
      userAnswer: a.user_answer,
      correctAnswer: q?.correctAnswer ?? "",
      isCorrect: a.is_correct,
      feedback: a.feedback,
    };
  });

  const computedMap = computeTopicMasteryMap(inputs);
  const targetAttemptId =
    latestAttemptId ?? attempts[attempts.length - 1]?.id ?? null;

  // Replace existing rows for targetAttemptId if recomputing the same attempt
  if (targetAttemptId) {
    await supabase
      .from("topic_mastery")
      .delete()
      .eq("user_id", userId)
      .eq("attempt_id", targetAttemptId);
  }

  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const rowsToInsert: Array<{
    user_id: string;
    topic_id: string;
    attempt_id: string | null;
    mastery: number;
    status: "weak" | "medium" | "strong";
    reason: string;
  }> = [];

  const resultRows: GapReportTopicRow[] = [];

  // Process reasons with limited concurrency to stay friendly on Groq rate limits
  const entries = Array.from(computedMap.entries());
  for (const [topicId, computed] of entries) {
    const topic = topicMap.get(topicId);
    if (!topic) continue;
    const reason = await generateTopicMasteryReason({
      topicName: topic.name,
      computed,
    });
    rowsToInsert.push({
      user_id: userId,
      topic_id: topicId,
      attempt_id: targetAttemptId,
      mastery: computed.mastery,
      status: computed.status,
      reason,
    });
    resultRows.push({
      topicId,
      topicName: topic.name,
      parentId: topic.parent_id,
      examWeight: Number(topic.exam_weight ?? 0),
      mastery: computed.mastery,
      status: computed.status,
      reason,
      attemptId: targetAttemptId,
    });
  }

  if (rowsToInsert.length > 0) {
    await supabase.from("topic_mastery").insert(rowsToInsert);
  }

  return resultRows.sort((a, b) => a.mastery - b.mastery);
}
