import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { recomputeAndPersistGapReport } from "@/server/domain/gap-report-service";

export const maxDuration = 45;

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const [{ data: topics }, { data: attempts }, { data: masteryRows }] =
    await Promise.all([
      supabase
        .from("topics")
        .select("id, name, parent_id, exam_weight, order_idx")
        .eq("user_id", user.id)
        .order("order_idx", { ascending: true }),
      supabase
        .from("attempts")
        .select("id, created_at, score, total")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("topic_mastery")
        .select("id, topic_id, attempt_id, mastery, status, reason, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }),
    ]);

  const topicById = new Map((topics ?? []).map((t) => [t.id, t]));

  // Latest mastery snapshot per topic
  const latestByTopic = new Map<
    string,
    {
      topicId: string;
      topicName: string;
      parentId: string | null;
      examWeight: number;
      mastery: number;
      status: "weak" | "medium" | "strong";
      reason: string;
      attemptId: string | null;
      createdAt: string;
    }
  >();

  for (const row of masteryRows ?? []) {
    const topic = topicById.get(row.topic_id);
    if (!topic) continue;
    latestByTopic.set(row.topic_id, {
      topicId: row.topic_id,
      topicName: topic.name,
      parentId: topic.parent_id,
      examWeight: Number(topic.exam_weight ?? 0),
      mastery: Number(row.mastery),
      status: row.status as "weak" | "medium" | "strong",
      reason: row.reason,
      attemptId: row.attempt_id,
      createdAt: row.created_at,
    });
  }

  const gapTopics = Array.from(latestByTopic.values()).sort(
    (a, b) => a.mastery - b.mastery || b.examWeight - a.examWeight
  );

  // Overall weighted mastery across assessed topics
  let overallMastery = 0;
  if (gapTopics.length > 0) {
    const totalWeight = gapTopics.reduce(
      (sum, t) => sum + (t.examWeight > 0 ? t.examWeight : 1),
      0
    );
    const weightedSum = gapTopics.reduce(
      (sum, t) => sum + t.mastery * (t.examWeight > 0 ? t.examWeight : 1),
      0
    );
    overallMastery = Number((weightedSum / Math.max(1e-6, totalWeight)).toFixed(4));
  }

  // History series per attempt for Progress Dashboard
  const historyByAttempt = new Map<
    string,
    Record<string, number>
  >();
  for (const row of masteryRows ?? []) {
    if (!row.attempt_id) continue;
    const topicName = topicById.get(row.topic_id)?.name;
    if (!topicName) continue;
    const entry = historyByAttempt.get(row.attempt_id) ?? {};
    entry[topicName] = Math.round(Number(row.mastery) * 100);
    historyByAttempt.set(row.attempt_id, entry);
  }

  const attemptHistory = (attempts ?? []).map((a, idx) => ({
    id: a.id,
    attemptNumber: idx + 1,
    createdAt: a.created_at,
    score: a.score,
    total: a.total,
    accuracyPct: a.total > 0 ? Math.round((a.score / a.total) * 100) : 0,
    topicMasteries: historyByAttempt.get(a.id) ?? {},
  }));

  return NextResponse.json({
    overallMastery,
    topics: gapTopics,
    attemptCount: attempts?.length ?? 0,
    attemptHistory,
  });
}

export async function POST() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const rows = await recomputeAndPersistGapReport(supabase, user.id);

  return NextResponse.json({
    topics: rows,
  });
}
