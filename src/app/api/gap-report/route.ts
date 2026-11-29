import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import type { Citation } from "@/lib/schemas";
import { recomputeAndPersistGapReport } from "@/server/domain/gap-report-service";
import { toAiErrorMessage } from "@/server/generation/groq-client";

export const maxDuration = 45;

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const [{ data: topics }, { data: attempts }, { data: masteryRows }, { data: questions }] =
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
      supabase
        .from("questions_bank")
        .select("topic_id, source_chunk_id")
        .eq("user_id", user.id)
        .not("source_chunk_id", "is", null)
        .order("created_at", { ascending: false }),
    ]);

  const chunkIds = Array.from(
    new Set(
      (questions ?? [])
        .map((q) => q.source_chunk_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const { data: chunks } =
    chunkIds.length > 0
      ? await supabase
          .from("chunks")
          .select("id, section_label, content")
          .eq("user_id", user.id)
          .in("id", chunkIds)
      : { data: [] };

  const chunkById = new Map((chunks ?? []).map((c) => [c.id, c]));
  const citationByTopic = new Map<string, Citation>();
  for (const q of questions ?? []) {
    if (!q.topic_id || !q.source_chunk_id || citationByTopic.has(q.topic_id)) {
      continue;
    }
    const chunk = chunkById.get(q.source_chunk_id);
    if (!chunk) continue;
    citationByTopic.set(q.topic_id, {
      label: chunk.section_label,
      chunkId: chunk.id,
      excerpt: chunk.content.slice(0, 220).trim(),
    });
  }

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
      citation: Citation | null;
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
      citation: citationByTopic.get(row.topic_id) ?? null,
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
  try {
    const rows = await recomputeAndPersistGapReport(supabase, user.id);
    return NextResponse.json({
      topics: rows,
    });
  } catch (err) {
    return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
  }
}
