import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { EvaluateQuizRequestSchema } from "@/lib/schemas";
import { recomputeAndPersistGapReport } from "@/server/domain/gap-report-service";
import { toAiErrorMessage } from "@/server/generation/groq-client";
import { gradeShortAnswerWithChunk } from "@/server/generation/services";
import type { RetrievedChunk } from "@/server/retrieval/rerank";

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = EvaluateQuizRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const questionIds = parsed.data.answers.map((a) => a.questionId);
  const { data: questions, error: qErr } = await supabase
    .from("questions_bank")
    .select(
      "id, topic_id, source_chunk_id, type, question, options, correct_answer, explanation, citation_label"
    )
    .eq("user_id", user.id)
    .in("id", questionIds);

  if (qErr || !questions || questions.length === 0) {
    return NextResponse.json(
      { error: "Matching diagnostic questions not found." },
      { status: 404 }
    );
  }

  const chunkIds = Array.from(
    new Set(
      questions
        .map((q) => q.source_chunk_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const { data: chunks } =
    chunkIds.length > 0
      ? await supabase
          .from("chunks")
          .select("id, material_id, section_label, page, content, idx")
          .eq("user_id", user.id)
          .in("id", chunkIds)
      : { data: [] };

  const chunkMap = new Map(
    (chunks ?? []).map((c) => [
      c.id,
      {
        id: c.id,
        materialId: c.material_id,
        sectionLabel: c.section_label,
        page: c.page,
        content: c.content,
        idx: c.idx,
        score: 1,
      } satisfies RetrievedChunk,
    ])
  );

  const questionMap = new Map(questions.map((q) => [q.id, q]));

  const evaluatedResults: Array<{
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
  }> = [];

  for (const ans of parsed.data.answers) {
    const q = questionMap.get(ans.questionId);
    if (!q) continue;

    const sourceChunk: RetrievedChunk = (q.source_chunk_id
      ? chunkMap.get(q.source_chunk_id)
      : undefined) ?? {
      id: q.source_chunk_id ?? q.id,
      materialId: "",
      sectionLabel: q.citation_label,
      page: 1,
      content: q.explanation,
      idx: 0,
      score: 1,
    };

    if (q.type === "mcq") {
      // Deterministic MCQ grading IN CODE
      const isCorrect =
        ans.userAnswer.trim().toLowerCase() ===
        q.correct_answer.trim().toLowerCase();
      evaluatedResults.push({
        questionId: q.id,
        topicId: q.topic_id,
        isCorrect,
        userAnswer: ans.userAnswer.trim(),
        correctAnswer: q.correct_answer,
        why: isCorrect
          ? `Correct. ${q.explanation}`
          : `Incorrect. Correct answer: "${q.correct_answer}". ${q.explanation}`,
        citation: {
          label: q.citation_label,
          chunkId: sourceChunk.id,
          excerpt: sourceChunk.content.slice(0, 220),
          fullPassage: sourceChunk.content,
        },
      });
    } else {
      // LLM grades short-answer against source chunk with rubric
      let graded;
      try {
        graded = await gradeShortAnswerWithChunk({
          question: q.question,
          correctAnswer: q.correct_answer,
          userAnswer: ans.userAnswer,
          sourceChunk,
        });
      } catch (err) {
        return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
      }

      evaluatedResults.push({
        questionId: q.id,
        topicId: q.topic_id,
        isCorrect: graded.isCorrect,
        userAnswer: ans.userAnswer.trim(),
        correctAnswer: q.correct_answer,
        why: graded.why,
        citation: {
          label: graded.citation.label,
          chunkId: graded.citation.chunkId,
          excerpt: graded.citation.excerpt,
          fullPassage: sourceChunk.content,
        },
      });
    }
  }

  const score = evaluatedResults.filter((r) => r.isCorrect).length;
  const total = evaluatedResults.length;

  const { data: attempt, error: attemptErr } = await supabase
    .from("attempts")
    .insert({
      user_id: user.id,
      score,
      total,
    })
    .select("id, created_at")
    .single();

  if (attemptErr || !attempt) {
    return NextResponse.json(
      { error: attemptErr?.message ?? "Failed to record attempt." },
      { status: 500 }
    );
  }

  if (evaluatedResults.length > 0) {
    await supabase.from("attempt_answers").insert(
      evaluatedResults.map((r) => ({
        attempt_id: attempt.id,
        question_id: r.questionId,
        topic_id: r.topicId,
        user_answer: r.userAnswer,
        is_correct: r.isCorrect,
        feedback: r.why,
      }))
    );
  }

  // Recompute recency-weighted Gap Report after new attempt
  try {
    await recomputeAndPersistGapReport(supabase, user.id, attempt.id);
  } catch (err) {
    return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
  }

  return NextResponse.json({
    attemptId: attempt.id,
    createdAt: attempt.created_at,
    score,
    total,
    results: evaluatedResults,
  });
}
