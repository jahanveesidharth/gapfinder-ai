import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { GenerateQuizRequestSchema } from "@/lib/schemas";
import { toAiErrorMessage } from "@/server/generation/groq-client";
import { generateGroundedQuestionsForTopic } from "@/server/generation/services";
import { retrieveRelevantChunks } from "@/server/retrieval/search";

export const maxDuration = 60;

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

  const parsed = GenerateQuizRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const [{ data: allTopics }, { data: notesMaterials }, { data: existingBank }] =
    await Promise.all([
      supabase
        .from("topics")
        .select("id, name, parent_id, exam_weight, order_idx")
        .eq("user_id", user.id)
        .order("order_idx", { ascending: true }),
      supabase
        .from("materials")
        .select("id")
        .eq("user_id", user.id)
        .eq("type", "notes"),
      supabase
        .from("questions_bank")
        .select("id, topic_id, question")
        .eq("user_id", user.id),
    ]);

  if (!allTopics || allTopics.length === 0) {
    return NextResponse.json(
      {
        error:
          "No topics found. Build your Topic Map first before generating a diagnostic quiz.",
      },
      { status: 400 }
    );
  }

  // Filter target topics (expand parent selections into their subtopics if applicable)
  let targetTopics = allTopics;
  if (parsed.data.topicIds && parsed.data.topicIds.length > 0) {
    const selectedSet = new Set(parsed.data.topicIds);
    const expanded = allTopics.filter(
      (t) => selectedSet.has(t.id) || (t.parent_id && selectedSet.has(t.parent_id))
    );
    // Prefer leaf topics among expanded
    const leaves = expanded.filter(
      (t) => !expanded.some((other) => other.parent_id === t.id)
    );
    targetTopics = leaves.length > 0 ? leaves : expanded;
  } else {
    const leaves = allTopics.filter(
      (t) => !allTopics.some((other) => other.parent_id === t.id)
    );
    targetTopics = leaves.length > 0 ? leaves : allTopics;
  }

  if (targetTopics.length === 0) {
    return NextResponse.json(
      { error: "No matching topics found." },
      { status: 400 }
    );
  }

  const notesIds = (notesMaterials ?? []).map((m) => m.id);
  const existingTexts = (existingBank ?? []).map((q) => q.question);

  // Distribute requested count across selected topics (cap topics per quiz for speed/rate limits)
  const desiredTotal = parsed.data.count;
  const activeTopics = targetTopics.slice(0, desiredTotal);
  const basePerTopic = Math.floor(desiredTotal / activeTopics.length);
  let remainder = desiredTotal % activeTopics.length;

  const insertedQuestions: Array<{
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
  }> = [];

  for (const topic of activeTopics) {
    const countForTopic = basePerTopic + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    if (countForTopic <= 0) continue;

    // 1. Retrieval step (NO LLM)
    let chunks = await retrieveRelevantChunks({
      supabase,
      userId: user.id,
      query: topic.name,
      k: 5,
      materialIds: notesIds.length > 0 ? notesIds : undefined,
    });

    if (chunks.length === 0) {
      chunks = await retrieveRelevantChunks({
        supabase,
        userId: user.id,
        query: topic.name,
        k: 5,
      });
    }

    if (chunks.length === 0) continue;

    // 2. Generation step (strictly grounded in retrieved chunks + citation validation)
    let generated;
    try {
      generated = await generateGroundedQuestionsForTopic({
        topicName: topic.name,
        chunks,
        count: countForTopic,
        existingQuestionTexts: existingTexts,
      });
    } catch (err) {
      return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
    }

    for (const g of generated) {
      existingTexts.push(g.question);
      const sourceChunk = chunks.find((c) => c.id === g.citation.chunkId) ?? chunks[0]!;

      const { data: savedRow, error: insErr } = await supabase
        .from("questions_bank")
        .insert({
          user_id: user.id,
          topic_id: topic.id,
          source_chunk_id: g.citation.chunkId,
          type: g.type,
          question: g.question,
          options: g.options,
          correct_answer: g.correctAnswer,
          explanation: g.explanation,
          citation_label: g.citation.label,
          difficulty: g.difficulty,
        })
        .select("id, topic_id, type, question, options, difficulty, citation_label")
        .single();

      if (insErr || !savedRow) continue;

      insertedQuestions.push({
        id: savedRow.id,
        topicId: savedRow.topic_id,
        topicName: topic.name,
        type: savedRow.type as "mcq" | "short",
        question: savedRow.question,
        options: Array.isArray(savedRow.options) ? (savedRow.options as string[]) : null,
        difficulty: savedRow.difficulty,
        citation: {
          label: savedRow.citation_label,
          chunkId: g.citation.chunkId,
          excerpt: g.citation.excerpt,
          fullPassage: sourceChunk.content,
        },
      });
    }
  }

  if (insertedQuestions.length === 0) {
    return NextResponse.json(
      {
        error:
          "Could not generate grounded questions from your uploaded materials. Ensure notes/chapters are uploaded and indexed.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    questions: insertedQuestions.slice(0, desiredTotal),
  });
}
