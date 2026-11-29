import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import {
  GeneratePlanRequestSchema,
  PlanJsonSchema,
  TogglePlanSlotSchema,
  type PlanSlot,
  type RevisionPlanJson,
} from "@/lib/schemas";
import {
  allocateRevisionSchedule,
  computePlanDiff,
  groupSlotsByDay,
} from "@/server/domain/planner";
import { toAiErrorMessage } from "@/server/generation/groq-client";
import { generatePlanSlotCopy } from "@/server/generation/services";
import { retrieveRelevantChunks } from "@/server/retrieval/search";
import type { RetrievedChunk } from "@/server/retrieval/rerank";

export const maxDuration = 60;

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const [{ data: plans }, { data: profile }] = await Promise.all([
    supabase
      .from("plans")
      .select("id, created_at, days, hours_per_day, plan_json, diff_json")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(2),
    supabase
      .from("profiles")
      .select("default_days, default_hours_per_day")
      .eq("id", user.id)
      .single(),
  ]);

  const latest = plans?.[0] ?? null;

  return NextResponse.json({
    plan: latest
      ? {
          id: latest.id,
          createdAt: latest.created_at,
          days: latest.days,
          hoursPerDay: Number(latest.hours_per_day),
          planJson: latest.plan_json,
          diffJson: latest.diff_json,
        }
      : null,
    defaults: {
      days: profile?.default_days ?? 7,
      hoursPerDay: Number(profile?.default_hours_per_day ?? 2),
    },
  });
}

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

  const parsed = GeneratePlanRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const [{ data: topics }, { data: masteryRows }, { data: prevPlans }, { data: notesMaterials }] =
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
        .from("plans")
        .select("id, plan_json")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase
        .from("materials")
        .select("id")
        .eq("user_id", user.id)
        .eq("type", "notes"),
    ]);

  if (!topics || topics.length === 0) {
    return NextResponse.json(
      {
        error:
          "No topics found. Build your Topic Map and complete a diagnostic quiz first.",
      },
      { status: 400 }
    );
  }

  // Prefer leaf/subtopics for concrete study slots
  const leafTopics = topics.filter(
    (t) => !topics.some((other) => other.parent_id === t.id)
  );
  const activeTopics = leafTopics.length > 0 ? leafTopics : topics;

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

  const planInputs = activeTopics.map((t) => {
    const m = latestMastery.get(t.id);
    return {
      topicId: t.id,
      topicName: t.name,
      mastery: m ? m.mastery : 0.4,
      status: m ? m.status : ("weak" as const),
      examWeight: Number(t.exam_weight ?? 0),
    };
  });

  // 1. Deterministic time & spaced-revisit allocation IN CODE
  const allocated = allocateRevisionSchedule({
    topics: planInputs,
    days: parsed.data.days,
    hoursPerDay: parsed.data.hoursPerDay,
  });

  // 2. Retrieve chunks once per unique topic (NO LLM)
  const notesIds = (notesMaterials ?? []).map((m) => m.id);
  const uniqueTopicIds = Array.from(
    new Set(allocated.slots.map((s) => s.topicId))
  );
  const chunksByTopic = new Map<string, RetrievedChunk[]>();

  for (const topicId of uniqueTopicIds) {
    const topicName =
      activeTopics.find((t) => t.id === topicId)?.name ?? "Biology";
    let chunks = await retrieveRelevantChunks({
      supabase,
      userId: user.id,
      query: topicName,
      k: 3,
      materialIds: notesIds.length > 0 ? notesIds : undefined,
    });
    if (chunks.length === 0) {
      chunks = await retrieveRelevantChunks({
        supabase,
        userId: user.id,
        query: topicName,
        k: 3,
      });
    }
    if (chunks.length === 0) {
      const { data: fallbackRows } = await supabase
        .from("chunks")
        .select("id, material_id, section_label, page, content, idx")
        .eq("user_id", user.id)
        .order("idx", { ascending: true })
        .limit(1);
      if (fallbackRows && fallbackRows.length > 0) {
        const r = fallbackRows[0]!;
        chunks = [
          {
            id: r.id,
            materialId: r.material_id,
            sectionLabel: r.section_label,
            page: r.page,
            content: r.content,
            idx: r.idx,
            score: 0.25,
          },
        ];
      }
    }
    chunksByTopic.set(topicId, chunks);
  }

  // 3. LLM writes grounded task descriptions & rationale per slot
  const enrichedSlots: PlanSlot[] = [];
  try {
    for (const slot of allocated.slots) {
      const chunks = chunksByTopic.get(slot.topicId) ?? [];
      const copy = await generatePlanSlotCopy({ slot, chunks });
      enrichedSlots.push({
        ...slot,
        task: copy.task,
        rationale: copy.rationale,
        citation: copy.citation,
        completed: false,
      });
    }
  } catch (err) {
    return NextResponse.json({ error: toAiErrorMessage(err) }, { status: 502 });
  }

  const nextPlanJson: RevisionPlanJson = {
    days: parsed.data.days,
    hoursPerDay: parsed.data.hoursPerDay,
    totalMinutes: allocated.totalMinutes,
    schedule: groupSlotsByDay(parsed.data.days, enrichedSlots),
  };

  let previousPlanJson: RevisionPlanJson | null = null;
  if (prevPlans?.[0]?.plan_json) {
    const validatedPrev = PlanJsonSchema.safeParse(prevPlans[0].plan_json);
    if (validatedPrev.success) {
      previousPlanJson = validatedPrev.data;
    }
  }

  const diffJson = computePlanDiff(previousPlanJson, nextPlanJson);

  const { data: savedPlan, error: saveErr } = await supabase
    .from("plans")
    .insert({
      user_id: user.id,
      days: parsed.data.days,
      hours_per_day: parsed.data.hoursPerDay,
      plan_json: nextPlanJson,
      diff_json: diffJson,
    })
    .select("id, created_at, days, hours_per_day, plan_json, diff_json")
    .single();

  if (saveErr || !savedPlan) {
    return NextResponse.json(
      { error: saveErr?.message ?? "Failed to save revision plan." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      plan: {
        id: savedPlan.id,
        createdAt: savedPlan.created_at,
        days: savedPlan.days,
        hoursPerDay: Number(savedPlan.hours_per_day),
        planJson: savedPlan.plan_json,
        diffJson: savedPlan.diff_json,
      },
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = TogglePlanSlotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed." },
      { status: 400 }
    );
  }

  const { data: planRow, error: fetchErr } = await supabase
    .from("plans")
    .select("id, plan_json")
    .eq("id", parsed.data.planId)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !planRow) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  const planParsed = PlanJsonSchema.safeParse(planRow.plan_json);
  if (!planParsed.success) {
    return NextResponse.json(
      { error: "Corrupt plan structure." },
      { status: 500 }
    );
  }

  const updatedSchedule = planParsed.data.schedule.map((day) => ({
    ...day,
    slots: day.slots.map((slot) =>
      slot.id === parsed.data.slotId
        ? { ...slot, completed: parsed.data.completed }
        : slot
    ),
  }));

  const updatedPlanJson: RevisionPlanJson = {
    ...planParsed.data,
    schedule: updatedSchedule,
  };

  const { error: updErr } = await supabase
    .from("plans")
    .update({ plan_json: updatedPlanJson })
    .eq("id", planRow.id)
    .eq("user_id", user.id);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({ planJson: updatedPlanJson });
}
