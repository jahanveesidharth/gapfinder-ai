import "dotenv/config";
import { config as loadEnv } from "dotenv";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SAMPLE_CLASS10_BIOLOGY_MATERIALS } from "../src/lib/sample-data/class10-biology";
import {
  chunkMaterialText,
  sanitizeMaterialText,
} from "../src/server/retrieval/chunker";
import { computeExamWeights } from "../src/server/domain/exam-weight";
import { computeTopicMasteryMap } from "../src/server/domain/mastery";
import {
  allocateRevisionSchedule,
  groupSlotsByDay,
} from "../src/server/domain/planner";
import type { PlanSlot, RevisionPlanJson } from "../src/lib/schemas";

loadEnv({ path: path.resolve(process.cwd(), ".env.local") });

const DEMO_EMAIL = "demo@gapfinder.ai";
const DEMO_PASSWORD = "Demo@1234";
const DEMO_NAME = "Demo Student";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local / .env"
    );
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Create or fetch confirmed demo user
  const { data: usersList, error: listErr } = await admin.auth.admin.listUsers();
  if (listErr) throw listErr;

  let demoUser = usersList.users.find(
    (u) => u.email?.toLowerCase() === DEMO_EMAIL
  );

  if (!demoUser) {
    const { data: created, error: createErr } =
      await admin.auth.admin.createUser({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        email_confirm: true,
        user_metadata: { display_name: DEMO_NAME },
      });
    if (createErr || !created.user) {
      throw createErr ?? new Error("Failed to create demo user.");
    }
    demoUser = created.user;
    console.log(`Created confirmed demo user: ${DEMO_EMAIL}`);
  } else {
    await admin.auth.admin.updateUserById(demoUser.id, {
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { display_name: DEMO_NAME },
    });
    console.log(`Using existing demo user: ${DEMO_EMAIL}`);
  }

  const userId = demoUser.id;

  // Ensure profile is set
  await admin.from("profiles").upsert({
    id: userId,
    display_name: DEMO_NAME,
    exam_name: "Class 10 Biology",
    default_days: 7,
    default_hours_per_day: 2.0,
  });

  // Clean existing demo data for idempotent re-seeding
  await admin.from("chat_messages").delete().eq("user_id", userId);
  await admin.from("plans").delete().eq("user_id", userId);
  await admin.from("topic_mastery").delete().eq("user_id", userId);
  await admin.from("attempts").delete().eq("user_id", userId);
  await admin.from("questions_bank").delete().eq("user_id", userId);
  await admin.from("past_questions").delete().eq("user_id", userId);
  await admin.from("topics").delete().eq("user_id", userId);
  await admin.from("materials").delete().eq("user_id", userId);

  // 2. Load and chunk sample Class 10 Biology materials
  const insertedChunks: Array<{
    id: string;
    materialId: string;
    sectionLabel: string;
    page: number;
    content: string;
  }> = [];

  let pastPaperMaterialId = "";

  for (const item of SAMPLE_CLASS10_BIOLOGY_MATERIALS) {
    const cleanText = sanitizeMaterialText(item.rawText);
    const { data: mat, error: matErr } = await admin
      .from("materials")
      .insert({
        user_id: userId,
        type: item.type,
        title: item.title,
        raw_text: cleanText,
      })
      .select("id")
      .single();

    if (matErr || !mat) throw matErr;
    if (item.type === "past_paper") pastPaperMaterialId = mat.id;

    const chunks = chunkMaterialText({
      materialTitle: item.title,
      rawText: cleanText,
    });

    const { data: chunkRows, error: chunkErr } = await admin
      .from("chunks")
      .insert(
        chunks.map((c) => ({
          user_id: userId,
          material_id: mat.id,
          section_label: c.sectionLabel,
          page: c.page,
          content: c.content,
          idx: c.idx,
        }))
      )
      .select("id, material_id, section_label, page, content");

    if (chunkErr) throw chunkErr;
    for (const r of chunkRows ?? []) {
      insertedChunks.push({
        id: r.id,
        materialId: r.material_id,
        sectionLabel: r.section_label,
        page: r.page,
        content: r.content,
      });
    }
  }

  console.log(`Seeded ${SAMPLE_CLASS10_BIOLOGY_MATERIALS.length} materials and ${insertedChunks.length} chunks.`);

  // 3. Seed Topic Hierarchy
  const hierarchy = [
    {
      name: "Life Processes",
      subtopics: [
        "Autotrophic Nutrition & Photosynthesis",
        "Respiration in Organisms",
        "Transportation in Humans & Plants",
        "Excretion & Nephron Function",
      ],
    },
    {
      name: "Control and Coordination",
      subtopics: [
        "Neuron, Synapse & Reflex Arc",
        "Human Brain Regions",
        "Coordination in Plants & Hormones",
        "Endocrine System & Feedback",
      ],
    },
  ];

  const insertedTopics: Array<{
    id: string;
    name: string;
    parentId: string | null;
  }> = [];

  let orderIdx = 0;
  for (const parent of hierarchy) {
    const { data: pRow, error: pErr } = await admin
      .from("topics")
      .insert({
        user_id: userId,
        parent_id: null,
        name: parent.name,
        exam_weight: 0,
        order_idx: orderIdx++,
      })
      .select("id, name")
      .single();
    if (pErr || !pRow) throw pErr;
    insertedTopics.push({ id: pRow.id, name: pRow.name, parentId: null });

    for (const subName of parent.subtopics) {
      const { data: sRow, error: sErr } = await admin
        .from("topics")
        .insert({
          user_id: userId,
          parent_id: pRow.id,
          name: subName,
          exam_weight: 0,
          order_idx: orderIdx++,
        })
        .select("id, name")
        .single();
      if (sErr || !sRow) throw sErr;
      insertedTopics.push({ id: sRow.id, name: sRow.name, parentId: pRow.id });
    }
  }

  const topicIdByName = new Map(insertedTopics.map((t) => [t.name, t.id]));

  // 4. Map Past Paper Questions & Compute exam_weight IN CODE
  const pastQuestionSeeds = [
    {
      text: "State the exact location within the chloroplast where the light-dependent reaction and the Calvin cycle occur, and list the two energy-carrier molecules produced during the light reaction.",
      topic: "Autotrophic Nutrition & Photosynthesis",
    },
    {
      text: "Explain how guard cells regulate the opening and closing of stomatal pores during photosynthesis.",
      topic: "Autotrophic Nutrition & Photosynthesis",
    },
    {
      text: "Why do muscle cells produce lactic acid during vigorous exercise, and how does this pathway differ from aerobic respiration in mitochondria?",
      topic: "Respiration in Organisms",
    },
    {
      text: "Trace the path of double circulation in the human heart and explain why the left ventricle has a thicker muscular wall than the right ventricle.",
      topic: "Transportation in Humans & Plants",
    },
    {
      text: "Compare xylem and phloem transport in plants in terms of direction of flow, driving mechanism, and ATP requirement.",
      topic: "Transportation in Humans & Plants",
    },
    {
      text: "Describe the two main steps of urine formation in a nephron: ultrafiltration in Bowman's capsule and selective reabsorption in the renal tubule.",
      topic: "Excretion & Nephron Function",
    },
    {
      text: "Trace the sequence of components in a reflex arc when a person touches a hot object, and explain the role of a synapse in impulse transmission.",
      topic: "Neuron, Synapse & Reflex Arc",
    },
    {
      text: "Name the part of the hindbrain responsible for maintaining body posture and balance, and the part that controls involuntary actions like blood pressure and salivation.",
      topic: "Human Brain Regions",
    },
    {
      text: "How does auxin cause a plant stem to bend toward unilateral sunlight? Mention one growth-inhibiting plant hormone.",
      topic: "Coordination in Plants & Hormones",
    },
    {
      text: "Explain how the pancreas regulates blood sugar through a feedback mechanism, and name the emergency hormone secreted by the adrenal glands.",
      topic: "Endocrine System & Feedback",
    },
  ];

  const pqInsert = pastQuestionSeeds.map((q) => ({
    user_id: userId,
    material_id: pastPaperMaterialId,
    text: q.text,
    topic_id: topicIdByName.get(q.topic) ?? null,
  }));

  await admin.from("past_questions").insert(pqInsert);

  const weights = computeExamWeights(
    insertedTopics,
    pqInsert.map((q) => ({ topicId: q.topic_id }))
  );

  for (const [topicId, weight] of weights.entries()) {
    await admin
      .from("topics")
      .update({ exam_weight: weight })
      .eq("id", topicId);
  }

  // 5. Seed grounded diagnostic questions and one pre-run attempt so Gap Report is populated
  const findChunk = (keyword: string) =>
    insertedChunks.find((c) =>
      `${c.sectionLabel} ${c.content}`.toLowerCase().includes(keyword.toLowerCase())
    ) ?? insertedChunks[0]!;

  const sampleQuestions = [
    {
      topic: "Autotrophic Nutrition & Photosynthesis",
      chunk: findChunk("thylakoid"),
      type: "mcq" as const,
      question:
        "Where do the light-dependent reaction and the Calvin cycle occur inside a chloroplast?",
      options: [
        "Light-dependent reaction in thylakoid membranes; Calvin cycle in stroma",
        "Light-dependent reaction in stroma; Calvin cycle in thylakoid membranes",
        "Both reactions occur in the outer chloroplast membrane",
        "Light reaction in guard cells; Calvin cycle in xylem vessels",
      ],
      correct: "Light-dependent reaction in thylakoid membranes; Calvin cycle in stroma",
      userAnswer: "Light-dependent reaction in stroma; Calvin cycle in thylakoid membranes",
      isCorrect: false,
      feedback: "Incorrect. Chlorophyll in thylakoid membranes drives the light reaction; the Calvin cycle fixes CO2 in the stroma.",
    },
    {
      topic: "Autotrophic Nutrition & Photosynthesis",
      chunk: findChunk("guard cells"),
      type: "mcq" as const,
      question: "What causes stomatal pores to open during the day?",
      options: [
        "Water flows into guard cells, increasing turgor pressure so they swell outward",
        "Guard cells lose water and shrink inward",
        "Auxin diffuses into the stomatal pore",
        "Phloem actively pumps oxygen into the epidermis",
      ],
      correct: "Water flows into guard cells, increasing turgor pressure so they swell outward",
      userAnswer: "Guard cells lose water and shrink inward",
      isCorrect: false,
      feedback: "Incorrect. Water uptake increases guard cell turgor, opening the pore.",
    },
    {
      topic: "Respiration in Organisms",
      chunk: findChunk("lactic acid"),
      type: "mcq" as const,
      question:
        "In human skeletal muscle cells during vigorous exercise with low oxygen, pyruvate converts into:",
      options: [
        "Lactic acid",
        "Ethanol and carbon dioxide",
        "Glucose and oxygen",
        "Urea",
      ],
      correct: "Lactic acid",
      userAnswer: "Lactic acid",
      isCorrect: true,
      feedback: "Correct. Muscle cells perform lactic acid fermentation when oxygen is limited.",
    },
    {
      topic: "Transportation in Humans & Plants",
      chunk: findChunk("left ventricle"),
      type: "mcq" as const,
      question:
        "Why does the left ventricle of the human heart have a thicker muscular wall than the right ventricle?",
      options: [
        "It pumps oxygenated blood under high pressure to the entire body via the aorta",
        "It receives deoxygenated blood from the vena cavae",
        "It pumps blood only a short distance to the lungs",
        "It prevents mixing of lymph and phloem sap",
      ],
      correct: "It pumps oxygenated blood under high pressure to the entire body via the aorta",
      userAnswer: "It pumps blood only a short distance to the lungs",
      isCorrect: false,
      feedback: "Incorrect. The right ventricle pumps to the nearby lungs; the left ventricle pumps systemically to the whole body.",
    },
    {
      topic: "Excretion & Nephron Function",
      chunk: findChunk("nephrons"),
      type: "mcq" as const,
      question:
        "Which structure in the nephron receives the initial ultrafiltrate pushed out of the glomerulus?",
      options: [
        "Bowman's capsule",
        "Alveolus",
        "Left atrium",
        "Synapse",
      ],
      correct: "Bowman's capsule",
      userAnswer: "Bowman's capsule",
      isCorrect: true,
      feedback: "Correct. Ultrafiltration forces small solutes and water from the glomerulus into Bowman's capsule.",
    },
    {
      topic: "Neuron, Synapse & Reflex Arc",
      chunk: findChunk("synapse"),
      type: "mcq" as const,
      question: "How do nerve impulses cross the synapse between two neurons?",
      options: [
        "Chemical neurotransmitters diffuse across the gap from axon terminal to dendrite",
        "Blood carries electrical current across the gap",
        "Guard cells bridge the two neurons",
        "Impulses travel backward from dendrites to the spinal cord",
      ],
      correct: "Chemical neurotransmitters diffuse across the gap from axon terminal to dendrite",
      userAnswer: "Chemical neurotransmitters diffuse across the gap from axon terminal to dendrite",
      isCorrect: true,
      feedback: "Correct. Chemical neurotransmitters ensure unidirectional transmission across the synapse.",
    },
    {
      topic: "Human Brain Regions",
      chunk: findChunk("cerebellum"),
      type: "mcq" as const,
      question:
        "Which part of the hindbrain coordinates posture, balance, and precision of voluntary movements?",
      options: ["Cerebellum", "Medulla oblongata", "Cerebrum", "Hypothalamus"],
      correct: "Cerebellum",
      userAnswer: "Medulla oblongata",
      isCorrect: false,
      feedback: "Incorrect. The cerebellum coordinates balance and posture; the medulla controls involuntary vital reflexes like heartbeat.",
    },
    {
      topic: "Endocrine System & Feedback",
      chunk: findChunk("insulin"),
      type: "mcq" as const,
      question:
        "Which hormone secreted by the pancreas lowers blood glucose levels via negative feedback?",
      options: ["Insulin", "Thyroxine", "Adrenaline", "Auxin"],
      correct: "Insulin",
      userAnswer: "Insulin",
      isCorrect: true,
      feedback: "Correct. Rising blood sugar triggers pancreatic insulin secretion to promote glucose uptake.",
    },
  ];

  const { data: attemptRow, error: attErr } = await admin
    .from("attempts")
    .insert({
      user_id: userId,
      score: sampleQuestions.filter((q) => q.isCorrect).length,
      total: sampleQuestions.length,
    })
    .select("id, created_at")
    .single();
  if (attErr || !attemptRow) throw attErr;

  const answerInputs = [];
  for (const sq of sampleQuestions) {
    const topicId = topicIdByName.get(sq.topic)!;
    const { data: qRow, error: qErr } = await admin
      .from("questions_bank")
      .insert({
        user_id: userId,
        topic_id: topicId,
        source_chunk_id: sq.chunk.id,
        type: sq.type,
        question: sq.question,
        options: sq.options,
        correct_answer: sq.correct,
        explanation: sq.feedback,
        citation_label: sq.chunk.sectionLabel,
        difficulty: "medium",
      })
      .select("id")
      .single();
    if (qErr || !qRow) throw qErr;

    await admin.from("attempt_answers").insert({
      attempt_id: attemptRow.id,
      question_id: qRow.id,
      topic_id: topicId,
      user_answer: sq.userAnswer,
      is_correct: sq.isCorrect,
      feedback: sq.feedback,
    });

    answerInputs.push({
      attemptId: attemptRow.id,
      attemptCreatedAt: attemptRow.created_at,
      topicId,
      questionText: sq.question,
      userAnswer: sq.userAnswer,
      correctAnswer: sq.correct,
      isCorrect: sq.isCorrect,
      feedback: sq.feedback,
    });
  }

  // Add one extra medium topic entry for Coordination in Plants so all 8 subtopics appear cleanly
  const plantTopicId = topicIdByName.get("Coordination in Plants & Hormones")!;
  const plantChunk = findChunk("auxin");
  const { data: plantQ } = await admin
    .from("questions_bank")
    .insert({
      user_id: userId,
      topic_id: plantTopicId,
      source_chunk_id: plantChunk.id,
      type: "mcq",
      question: "Which plant hormone stimulates cell elongation on the shaded side of a shoot?",
      options: ["Auxin", "Abscisic acid", "Insulin", "Pepsin"],
      correct_answer: "Auxin",
      explanation: "Auxin accumulates on the shaded side and stimulates cell elongation toward light.",
      citation_label: plantChunk.sectionLabel,
      difficulty: "easy",
    })
    .select("id")
    .single();

  if (plantQ) {
    await admin.from("attempt_answers").insert({
      attempt_id: attemptRow.id,
      question_id: plantQ.id,
      topic_id: plantTopicId,
      user_answer: "Auxin",
      is_correct: true,
      feedback: "Correct. Auxins promote phototropic bending toward light.",
    });
    answerInputs.push({
      attemptId: attemptRow.id,
      attemptCreatedAt: attemptRow.created_at,
      topicId: plantTopicId,
      questionText: "Which plant hormone stimulates cell elongation on the shaded side of a shoot?",
      userAnswer: "Auxin",
      correctAnswer: "Auxin",
      isCorrect: true,
      feedback: "Correct.",
    });
  }

  const computedMastery = computeTopicMasteryMap(answerInputs);
  const masteryRows = Array.from(computedMastery.values()).map((m) => {
    const topicName =
      insertedTopics.find((t) => t.id === m.topicId)?.name ?? "Topic";
    const reason =
      m.wrongEvidence.length === 0
        ? `${m.correctCount} of ${m.totalCount} questions answered accurately (${Math.round(m.mastery * 100)}% mastery).`
        : `${m.totalCount - m.correctCount} of ${m.totalCount} questions missed on ${topicName}, notably: ${m.wrongEvidence[0]!.feedback}`;

    return {
      user_id: userId,
      topic_id: m.topicId,
      attempt_id: attemptRow.id,
      mastery: m.mastery,
      status: m.status,
      reason,
    };
  });

  await admin.from("topic_mastery").insert(masteryRows);

  // 6. Seed initial 7-day Revision Plan
  const leafTopics = insertedTopics.filter((t) => t.parentId !== null);
  const planInputs = leafTopics.map((t) => {
    const m = computedMastery.get(t.id);
    return {
      topicId: t.id,
      topicName: t.name,
      mastery: m ? m.mastery : 0.4,
      status: m ? m.status : ("weak" as const),
      examWeight: weights.get(t.id) ?? 0.1,
    };
  });

  const allocated = allocateRevisionSchedule({
    topics: planInputs,
    days: 7,
    hoursPerDay: 2,
  });

  const slots: PlanSlot[] = allocated.slots.map((s) => {
    const chunk = findChunk(s.topicName.split(" ")[0] ?? "Biology");
    return {
      ...s,
      task: s.isRevisit
        ? `Spaced recall drill on ${s.topicName}: write key pathways from memory and verify against ${chunk.sectionLabel}.`
        : `Review ${chunk.sectionLabel} and solve 3 targeted questions on ${s.topicName}.`,
      rationale: `${s.isRevisit ? "Spaced revisit" : "Priority allocation"} weighted by exam importance (${Math.round(
        (weights.get(s.topicId) ?? 0.1) * 100
      )}%).`,
      citation: {
        label: chunk.sectionLabel,
        chunkId: chunk.id,
        excerpt: chunk.content.slice(0, 200),
      },
      completed: false,
    };
  });

  const planJson: RevisionPlanJson = {
    days: 7,
    hoursPerDay: 2,
    totalMinutes: allocated.totalMinutes,
    schedule: groupSlotsByDay(7, slots),
  };

  await admin.from("plans").insert({
    user_id: userId,
    days: 7,
    hours_per_day: 2,
    plan_json: planJson,
    diff_json: null,
  });

  console.log("Demo seed complete! Sign in as demo@gapfinder.ai / Demo@1234.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
