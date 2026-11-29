import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { computeExamWeights } from "@/server/domain/exam-weight";
import { toAiErrorMessage } from "@/server/generation/groq-client";
import {
  classifyPastQuestionsBatch,
  generateTopicHierarchyFromSyllabus,
} from "@/server/generation/services";
import { retrieveRelevantChunks } from "@/server/retrieval/search";
import type { RetrievedChunk } from "@/server/retrieval/rerank";

export const maxDuration = 60;

function parsePastPaperQuestions(rawText: string): string[] {
  const cleaned = rawText.replace(/\[Page\s+\d+\]/gi, "").trim();
  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  const questions: string[] = [];
  let current = "";

  for (const line of lines) {
    if (/^(?:Q?\d+[.)]|[-*])\s+/.test(line)) {
      if (current.trim().length >= 15) questions.push(current.trim());
      current = line.replace(/^(?:Q?\d+[.)]|[-*])\s+/, "").trim();
    } else {
      current = current ? `${current} ${line}` : line;
    }
  }
  if (current.trim().length >= 15) questions.push(current.trim());

  return questions.slice(0, 40);
}

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const [{ data: topics, error: topicErr }, { data: pastQuestions }] =
    await Promise.all([
      supabase
        .from("topics")
        .select("id, parent_id, name, exam_weight, order_idx")
        .eq("user_id", user.id)
        .order("order_idx", { ascending: true }),
      supabase
        .from("past_questions")
        .select("id, text, topic_id, material_id")
        .eq("user_id", user.id),
    ]);

  if (topicErr) {
    return NextResponse.json({ error: topicErr.message }, { status: 500 });
  }

  const pqCountByTopic = new Map<string, number>();
  const pqListByTopic = new Map<string, Array<{ id: string; text: string }>>();
  for (const pq of pastQuestions ?? []) {
    if (!pq.topic_id) continue;
    pqCountByTopic.set(pq.topic_id, (pqCountByTopic.get(pq.topic_id) ?? 0) + 1);
    const arr = pqListByTopic.get(pq.topic_id) ?? [];
    arr.push({ id: pq.id, text: pq.text });
    pqListByTopic.set(pq.topic_id, arr);
  }

  const formattedTopics = (topics ?? []).map((t) => ({
    id: t.id,
    parentId: t.parent_id,
    name: t.name,
    examWeight: Number(t.exam_weight ?? 0),
    orderIdx: t.order_idx,
    pastQuestionCount: pqCountByTopic.get(t.id) ?? 0,
    pastQuestions: pqListByTopic.get(t.id) ?? [],
  }));

  return NextResponse.json({
    topics: formattedTopics,
    totalPastQuestions: pastQuestions?.length ?? 0,
  });
}

export async function POST() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const { data: materials, error: matErr } = await supabase
    .from("materials")
    .select("id, type, title, raw_text")
    .eq("user_id", user.id);

  if (matErr) {
    return NextResponse.json({ error: matErr.message }, { status: 500 });
  }

  const syllabusDocs = (materials ?? []).filter((m) => m.type === "syllabus");
  const notesDocs = (materials ?? []).filter((m) => m.type === "notes");
  const pastPaperDocs = (materials ?? []).filter((m) => m.type === "past_paper");

  if (syllabusDocs.length === 0 && notesDocs.length === 0) {
    return NextResponse.json(
      {
        error:
          "Please upload a syllabus or study notes (or load sample material) before building a topic map.",
      },
      { status: 400 }
    );
  }

  const sourceText =
    syllabusDocs.length > 0
      ? syllabusDocs.map((s) => `# ${s.title}\n${s.raw_text}`).join("\n\n")
      : notesDocs.map((n) => `# ${n.title}\n${n.raw_text.slice(0, 5000)}`).join("\n\n");

  // 1. LLM extracts topic > subtopic hierarchy only
  let extracted;
  try {
    extracted = await generateTopicHierarchyFromSyllabus(sourceText);
  } catch (err) {
    return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
  }

  // Clear previous topics and past_questions for a clean rebuild
  await supabase.from("past_questions").delete().eq("user_id", user.id);
  await supabase.from("topics").delete().eq("user_id", user.id);

  const insertedTopics: Array<{
    id: string;
    name: string;
    parentId: string | null;
    orderIdx: number;
  }> = [];

  let orderCounter = 0;
  for (const parent of extracted.topics) {
    const { data: parentRow, error: pErr } = await supabase
      .from("topics")
      .insert({
        user_id: user.id,
        parent_id: null,
        name: parent.name,
        exam_weight: 0,
        order_idx: orderCounter++,
      })
      .select("id, name, parent_id, order_idx")
      .single();

    if (pErr || !parentRow) {
      return NextResponse.json(
        { error: pErr?.message ?? "Failed to create topic." },
        { status: 500 }
      );
    }

    insertedTopics.push({
      id: parentRow.id,
      name: parentRow.name,
      parentId: null,
      orderIdx: parentRow.order_idx,
    });

    for (const sub of parent.subtopics) {
      const { data: subRow, error: sErr } = await supabase
        .from("topics")
        .insert({
          user_id: user.id,
          parent_id: parentRow.id,
          name: sub.name,
          exam_weight: 0,
          order_idx: orderCounter++,
        })
        .select("id, name, parent_id, order_idx")
        .single();

      if (sErr || !subRow) continue;
      insertedTopics.push({
        id: subRow.id,
        name: subRow.name,
        parentId: parentRow.id,
        orderIdx: subRow.order_idx,
      });
    }
  }

  // Prefer classifying to leaf/subtopics when present
  const leafTopics = insertedTopics.filter(
    (t) =>
      t.parentId !== null ||
      !insertedTopics.some((other) => other.parentId === t.id)
  );
  const topicByLowerName = new Map(
    leafTopics.map((t) => [t.name.toLowerCase(), t.id])
  );

  // 2. Parse past paper questions -> retrieve chunks (NO LLM) -> classify -> compute exam_weight IN CODE
  const parsedQuestions: Array<{ materialId: string; text: string }> = [];
  for (const paper of pastPaperDocs) {
    const qs = parsePastPaperQuestions(paper.raw_text);
    for (const qText of qs) {
      parsedQuestions.push({ materialId: paper.id, text: qText });
    }
  }

  const pqRowsToInsert: Array<{
    user_id: string;
    material_id: string;
    text: string;
    topic_id: string | null;
  }> = [];

  if (parsedQuestions.length > 0 && leafTopics.length > 0) {
    const contexts = new Map<number, RetrievedChunk[]>();
    const notesAndSyllabusIds = [...notesDocs, ...syllabusDocs].map((m) => m.id);

    for (let i = 0; i < parsedQuestions.length; i++) {
      const chunks = await retrieveRelevantChunks({
        supabase,
        userId: user.id,
        query: parsedQuestions[i]!.text,
        k: 3,
        materialIds: notesAndSyllabusIds.length > 0 ? notesAndSyllabusIds : undefined,
      });
      contexts.set(i, chunks);
    }

    let classifications: Map<number, string>;
    try {
      classifications = await classifyPastQuestionsBatch({
        questions: parsedQuestions.map((q, idx) => ({
          index: idx,
          text: q.text,
          contextChunks: contexts.get(idx) ?? [],
        })),
        topicNames: leafTopics.map((t) => t.name),
      });
    } catch (err) {
      return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
    }

    parsedQuestions.forEach((pq, idx) => {
      const topicName = classifications.get(idx);
      const topicId = topicName
        ? topicByLowerName.get(topicName.toLowerCase()) ?? leafTopics[0]?.id ?? null
        : leafTopics[0]?.id ?? null;

      pqRowsToInsert.push({
        user_id: user.id,
        material_id: pq.materialId,
        text: pq.text,
        topic_id: topicId,
      });
    });

    await supabase.from("past_questions").insert(pqRowsToInsert);
  }

  // 3. Deterministic exam_weight IN CODE
  const weights = computeExamWeights(
    insertedTopics.map((t) => ({ id: t.id, name: t.name, parentId: t.parentId })),
    pqRowsToInsert.map((q) => ({ topicId: q.topic_id }))
  );

  for (const [topicId, weight] of weights.entries()) {
    await supabase
      .from("topics")
      .update({ exam_weight: weight })
      .eq("id", topicId)
      .eq("user_id", user.id);
  }

  return NextResponse.json({
    topicCount: insertedTopics.length,
    pastQuestionsMapped: pqRowsToInsert.length,
  });
}
