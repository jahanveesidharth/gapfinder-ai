import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { GenerateFlashcardsRequestSchema } from "@/lib/schemas";
import { toAiErrorMessage } from "@/server/generation/groq-client";
import { generateFlashcardsForTopic } from "@/server/generation/services";
import { retrieveRelevantChunks } from "@/server/retrieval/search";

export const maxDuration = 60;

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { searchParams } = new URL(request.url);
  const weakOnly = searchParams.get("weakOnly") === "true";
  const topicFilterId = searchParams.get("topicId");

  const [{ data: topics }, { data: masteryRows }, { data: bankRows }] =
    await Promise.all([
      supabase
        .from("topics")
        .select("id, name, parent_id, exam_weight, order_idx")
        .eq("user_id", user.id)
        .order("order_idx", { ascending: true }),
      supabase
        .from("topic_mastery")
        .select("topic_id, mastery, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("questions_bank")
        .select(
          "id, topic_id, source_chunk_id, type, question, correct_answer, explanation, citation_label, difficulty, created_at"
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

  const topicById = new Map((topics ?? []).map((t) => [t.id, t]));
  const latestMastery = new Map<
    string,
    { mastery: number; status: "weak" | "medium" | "strong" }
  >();
  for (const row of masteryRows ?? []) {
    latestMastery.set(row.topic_id, {
      mastery: Number(row.mastery),
      status: row.status as "weak" | "medium" | "strong",
    });
  }

  const chunkIds = Array.from(
    new Set(
      (bankRows ?? [])
        .map((q) => q.source_chunk_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const { data: chunkRows } =
    chunkIds.length > 0
      ? await supabase
          .from("chunks")
          .select("id, section_label, page, content")
          .eq("user_id", user.id)
          .in("id", chunkIds)
      : { data: [] };

  const chunkById = new Map((chunkRows ?? []).map((c) => [c.id, c]));

  let cards = (bankRows ?? []).map((q) => {
    const topic = topicById.get(q.topic_id);
    const m = latestMastery.get(q.topic_id);
    const chunk = q.source_chunk_id ? chunkById.get(q.source_chunk_id) : null;
    const status = m?.status ?? "weak";
    return {
      id: q.id,
      topicId: q.topic_id,
      topicName: topic?.name ?? "Study Topic",
      masteryStatus: status,
      masteryPct: m ? Math.round(m.mastery * 100) : null,
      front: q.question,
      back: q.correct_answer,
      explanation: q.explanation,
      difficulty: q.difficulty,
      citation: {
        label: chunk?.section_label ?? q.citation_label,
        chunkId: chunk?.id ?? q.source_chunk_id ?? q.id,
        excerpt: (chunk?.content ?? q.explanation).slice(0, 220).trim(),
        fullPassage: chunk?.content ?? q.explanation,
      },
    };
  });

  if (topicFilterId) {
    cards = cards.filter((c) => c.topicId === topicFilterId);
  } else if (weakOnly) {
    const weakCards = cards.filter(
      (c) => c.masteryStatus === "weak" || c.masteryStatus === "medium"
    );
    if (weakCards.length > 0) {
      cards = weakCards;
    }
  }

  const leafTopics = (topics ?? []).filter(
    (t) => !(topics ?? []).some((other) => other.parent_id === t.id)
  );
  const availableTopics = (leafTopics.length > 0 ? leafTopics : topics ?? []).map(
    (t) => ({
      id: t.id,
      name: t.name,
      status: latestMastery.get(t.id)?.status ?? "weak",
    })
  );

  return NextResponse.json({
    cards,
    topics: availableTopics,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = GenerateFlashcardsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid flashcard request." },
      { status: 400 }
    );
  }

  const [{ data: allTopics }, { data: masteryRows }, { data: notesMaterials }, { data: existingBank }] =
    await Promise.all([
      supabase
        .from("topics")
        .select("id, name, parent_id, exam_weight, order_idx")
        .eq("user_id", user.id)
        .order("order_idx", { ascending: true }),
      supabase
        .from("topic_mastery")
        .select("topic_id, mastery, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("materials")
        .select("id")
        .eq("user_id", user.id)
        .eq("type", "notes"),
      supabase
        .from("questions_bank")
        .select("question")
        .eq("user_id", user.id),
    ]);

  if (!allTopics || allTopics.length === 0) {
    return NextResponse.json(
      { error: "Build your Topic Map first before generating flashcards." },
      { status: 400 }
    );
  }

  const latestMastery = new Map<
    string,
    { mastery: number; status: "weak" | "medium" | "strong" }
  >();
  for (const row of masteryRows ?? []) {
    latestMastery.set(row.topic_id, {
      mastery: Number(row.mastery),
      status: row.status as "weak" | "medium" | "strong",
    });
  }

  const leaves = allTopics.filter(
    (t) => !allTopics.some((other) => other.parent_id === t.id)
  );
  let targetTopics = leaves.length > 0 ? leaves : allTopics;

  if (parsed.data.topicIds && parsed.data.topicIds.length > 0) {
    const idSet = new Set(parsed.data.topicIds);
    const filtered = targetTopics.filter((t) => idSet.has(t.id));
    if (filtered.length > 0) targetTopics = filtered;
  } else if (parsed.data.weakOnly) {
    const prioritized = [...targetTopics].sort((a, b) => {
      const ma = latestMastery.get(a.id)?.mastery ?? 0.35;
      const mb = latestMastery.get(b.id)?.mastery ?? 0.35;
      return ma - mb || Number(b.exam_weight ?? 0) - Number(a.exam_weight ?? 0);
    });
    targetTopics = prioritized.slice(0, 3);
  }

  const notesIds = (notesMaterials ?? []).map((m) => m.id);
  const existingFronts = (existingBank ?? []).map((q) => q.question);
  const perTopic = Math.max(2, Math.ceil(parsed.data.count / targetTopics.length));
  const createdCards = [];

  for (const topic of targetTopics.slice(0, 3)) {
    let chunks = await retrieveRelevantChunks({
      supabase,
      userId: user.id,
      query: topic.name,
      k: 4,
      materialIds: notesIds.length > 0 ? notesIds : undefined,
    });
    if (chunks.length === 0) {
      chunks = await retrieveRelevantChunks({
        supabase,
        userId: user.id,
        query: topic.name,
        k: 4,
      });
    }
    if (chunks.length === 0) continue;

    let generated;
    try {
      generated = await generateFlashcardsForTopic({
        topicName: topic.name,
        chunks,
        count: perTopic,
        existingFronts,
      });
    } catch (err) {
      return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
    }

    for (const card of generated) {
      existingFronts.push(card.front);
      const sourceChunk = chunks.find((c) => c.id === card.citation.chunkId) ?? chunks[0]!;
      const { data: inserted, error: insErr } = await supabase
        .from("questions_bank")
        .insert({
          user_id: user.id,
          topic_id: topic.id,
          source_chunk_id: card.citation.chunkId,
          type: "short",
          question: card.front,
          options: null,
          correct_answer: card.back,
          explanation: card.explanation,
          citation_label: card.citation.label,
          difficulty: card.difficulty,
        })
        .select("id")
        .single();

      if (insErr || !inserted) continue;

      const m = latestMastery.get(topic.id);
      createdCards.push({
        id: inserted.id,
        topicId: topic.id,
        topicName: topic.name,
        masteryStatus: m?.status ?? "weak",
        masteryPct: m ? Math.round(m.mastery * 100) : null,
        front: card.front,
        back: card.back,
        explanation: card.explanation,
        difficulty: card.difficulty,
        citation: {
          label: card.citation.label,
          chunkId: card.citation.chunkId,
          excerpt: card.citation.excerpt,
          fullPassage: sourceChunk.content,
        },
      });
    }
  }

  return NextResponse.json(
    {
      createdCount: createdCards.length,
      cards: createdCards,
    },
    { status: 201 }
  );
}
