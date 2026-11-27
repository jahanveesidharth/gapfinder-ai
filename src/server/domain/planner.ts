import type {
  MasteryStatus,
  PlanDay,
  PlanDiffJson,
  PlanSlot,
  RevisionPlanJson,
} from "@/lib/schemas";

export interface PlanTopicInput {
  topicId: string;
  topicName: string;
  mastery: number; // 0..1
  status: MasteryStatus;
  examWeight: number; // 0..1
}

export interface AllocatedSlotDraft {
  id: string;
  day: number;
  topicId: string;
  topicName: string;
  minutes: number;
  priorityScore: number;
  priorityTier: "critical" | "high" | "medium" | "maintenance";
  isRevisit: boolean;
}

function roundTo5(minutes: number): number {
  return Math.max(5, Math.round(minutes / 5) * 5);
}

function getPriorityTier(
  status: MasteryStatus,
  examWeight: number
): AllocatedSlotDraft["priorityTier"] {
  if (status === "weak" && examWeight >= 0.12) return "critical";
  if (status === "weak") return "high";
  if (status === "medium") return "medium";
  return "maintenance";
}

/**
 * Deterministic Revision Plan allocator IN CODE.
 * Priority formula: priority = (1 - mastery) * examWeight
 * Distributes days * hoursPerDay minutes proportionally with a minimum slot,
 * placing weakest + highest-weight topics first and scheduling spaced revisits.
 */
export function allocateRevisionSchedule(params: {
  topics: PlanTopicInput[];
  days: number;
  hoursPerDay: number;
  minSlotMinutes?: number;
}): {
  totalMinutes: number;
  dayTargetMinutes: number;
  slots: AllocatedSlotDraft[];
} {
  const { topics, days, hoursPerDay } = params;
  const totalMinutes = Math.max(15, Math.round(days * hoursPerDay * 60));
  const dayTargetMinutes = Math.max(15, Math.round(hoursPerDay * 60));
  const minSlotMinutes = Math.min(params.minSlotMinutes ?? 20, totalMinutes);

  if (topics.length === 0) {
    return { totalMinutes, dayTargetMinutes, slots: [] };
  }

  const allWeightsZero = topics.every((t) => t.examWeight <= 0);
  const fallbackWeight = 1 / topics.length;

  // Compute exact priority = (1 - mastery) * examWeight
  const scored = topics
    .map((t) => {
      const effectiveWeight = allWeightsZero ? fallbackWeight : t.examWeight;
      // Give strong topics a tiny non-zero maintenance floor only when everything else is strong
      const rawPriority = (1 - Math.min(1, Math.max(0, t.mastery))) * effectiveWeight;
      return {
        ...t,
        effectiveWeight,
        priorityScore: Number(rawPriority.toFixed(6)),
      };
    })
    .sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        a.mastery - b.mastery ||
        b.effectiveWeight - a.effectiveWeight
    );

  // Determine how many topics can fit with minimum slot size
  const maxTopicsByBudget = Math.max(1, Math.floor(totalMinutes / minSlotMinutes));
  const selected = scored.slice(0, maxTopicsByBudget);

  // If all selected topics had 0 priority (e.g. 100% mastery across all), distribute evenly by examWeight
  const totalPriority = selected.reduce((sum, t) => sum + t.priorityScore, 0);
  const baseAllocated = new Map<string, number>();

  const remainingMinutes = totalMinutes - selected.length * minSlotMinutes;
  for (const t of selected) {
    baseAllocated.set(t.topicId, minSlotMinutes);
  }

  if (remainingMinutes > 0) {
    const weights = selected.map((t) =>
      totalPriority > 0 ? t.priorityScore : Math.max(0.05, t.effectiveWeight)
    );
    const weightSum = weights.reduce((a, b) => a + b, 0);

    let distributed = 0;
    selected.forEach((t, idx) => {
      const share =
        idx === selected.length - 1
          ? remainingMinutes - distributed
          : roundTo5((remainingMinutes * weights[idx]!) / Math.max(1e-6, weightSum));
      const clampedShare = Math.max(0, Math.min(share, remainingMinutes - distributed));
      distributed += clampedShare;
      baseAllocated.set(t.topicId, (baseAllocated.get(t.topicId) ?? 0) + clampedShare);
    });
  }

  // Build study blocks + spaced revisits for weak/medium topics with >= 45 minutes across multi-day plans
  interface BlockToPlace {
    topic: (typeof selected)[number];
    minutes: number;
    isRevisit: boolean;
    preferredDay: number;
  }

  const blocks: BlockToPlace[] = [];
  selected.forEach((t, idx) => {
    const mins = baseAllocated.get(t.topicId) ?? minSlotMinutes;
    const tier = getPriorityTier(t.status, t.effectiveWeight);
    const shouldSplitRevisit =
      days >= 3 &&
      mins >= 45 &&
      (tier === "critical" || tier === "high" || tier === "medium");

    if (shouldSplitRevisit) {
      const primaryMins = roundTo5(mins * 0.6);
      const revisitMins = Math.max(15, mins - primaryMins);
      const startDay = Math.min(days, Math.floor((idx * Math.max(1, days - 1)) / Math.max(1, selected.length)) + 1);
      const revisitDay = Math.min(days, Math.max(startDay + 1, Math.min(days, startDay + Math.max(2, Math.floor(days / 2)))));
      blocks.push({
        topic: t,
        minutes: primaryMins,
        isRevisit: false,
        preferredDay: startDay,
      });
      blocks.push({
        topic: t,
        minutes: revisitMins,
        isRevisit: true,
        preferredDay: revisitDay,
      });
    } else {
      const startDay = Math.min(days, Math.floor((idx * days) / Math.max(1, selected.length)) + 1);
      blocks.push({
        topic: t,
        minutes: mins,
        isRevisit: false,
        preferredDay: startDay,
      });
    }
  });

  // Place primary blocks first (weakest/highest weight first), then revisits, balancing day load
  const dayLoads = new Array<number>(days).fill(0);
  const placed: AllocatedSlotDraft[] = [];

  blocks.sort((a, b) => {
    if (a.isRevisit !== b.isRevisit) return a.isRevisit ? 1 : -1;
    return b.topic.priorityScore - a.topic.priorityScore;
  });

  blocks.forEach((block, idx) => {
    let chosenDay = block.preferredDay;
    // Choose the day >= preferredDay (for revisits) or nearest day with capacity below dayTargetMinutes * 1.15
    const minDay = block.isRevisit ? Math.min(days, block.preferredDay) : 1;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let d = minDay; d <= days; d++) {
      const loadAfter = dayLoads[d - 1]! + block.minutes;
      const overflow = Math.max(0, loadAfter - dayTargetMinutes);
      const dist = Math.abs(d - block.preferredDay);
      const score = overflow * 10 + dist * 15 + dayLoads[d - 1]! * 0.2;
      if (score < bestScore) {
        bestScore = score;
        chosenDay = d;
      }
    }

    dayLoads[chosenDay - 1]! += block.minutes;
    placed.push({
      id: `slot-${chosenDay}-${idx + 1}-${block.topic.topicId.slice(0, 8)}`,
      day: chosenDay,
      topicId: block.topic.topicId,
      topicName: block.topic.topicName,
      minutes: block.minutes,
      priorityScore: block.topic.priorityScore,
      priorityTier: getPriorityTier(block.topic.status, block.topic.effectiveWeight),
      isRevisit: block.isRevisit,
    });
  });

  placed.sort(
    (a, b) =>
      a.day - b.day ||
      Number(a.isRevisit) - Number(b.isRevisit) ||
      b.priorityScore - a.priorityScore
  );

  return {
    totalMinutes,
    dayTargetMinutes,
    slots: placed,
  };
}

export function groupSlotsByDay(
  days: number,
  slots: PlanSlot[]
): PlanDay[] {
  const byDay = new Map<number, PlanSlot[]>();
  for (let d = 1; d <= days; d++) {
    byDay.set(d, []);
  }
  for (const slot of slots) {
    const list = byDay.get(slot.day) ?? [];
    list.push(slot);
    byDay.set(slot.day, list);
  }
  return Array.from(byDay.entries()).map(([day, daySlots]) => ({
    day,
    totalMinutes: daySlots.reduce((sum, s) => sum + s.minutes, 0),
    slots: daySlots,
  }));
}

/**
 * Computes a clean diff between a previous RevisionPlan and a new RevisionPlan
 * so the UI can show exactly what shifted after re-testing.
 */
export function computePlanDiff(
  previousPlan: RevisionPlanJson | null,
  nextPlan: RevisionPlanJson
): PlanDiffJson | null {
  if (!previousPlan) return null;

  const prevByTopic = new Map<string, { name: string; minutes: number }>();
  for (const day of previousPlan.schedule) {
    for (const slot of day.slots) {
      const existing = prevByTopic.get(slot.topicId);
      prevByTopic.set(slot.topicId, {
        name: slot.topicName,
        minutes: (existing?.minutes ?? 0) + slot.minutes,
      });
    }
  }

  const nextByTopic = new Map<string, { name: string; minutes: number }>();
  for (const day of nextPlan.schedule) {
    for (const slot of day.slots) {
      const existing = nextByTopic.get(slot.topicId);
      nextByTopic.set(slot.topicId, {
        name: slot.topicName,
        minutes: (existing?.minutes ?? 0) + slot.minutes,
      });
    }
  }

  const allIds = new Set([...prevByTopic.keys(), ...nextByTopic.keys()]);
  const changes: PlanDiffJson["changes"] = [];

  for (const topicId of allIds) {
    const prev = prevByTopic.get(topicId);
    const next = nextByTopic.get(topicId);
    const previousMinutes = prev?.minutes ?? 0;
    const newMinutes = next?.minutes ?? 0;
    const deltaMinutes = newMinutes - previousMinutes;

    let direction: PlanDiffJson["changes"][number]["direction"] = "unchanged";
    if (!prev && next) direction = "added";
    else if (prev && !next) direction = "removed";
    else if (deltaMinutes > 0) direction = "increased";
    else if (deltaMinutes < 0) direction = "decreased";

    changes.push({
      topicId,
      topicName: next?.name ?? prev?.name ?? "Topic",
      previousMinutes,
      newMinutes,
      deltaMinutes,
      direction,
    });
  }

  changes.sort((a, b) => Math.abs(b.deltaMinutes) - Math.abs(a.deltaMinutes));

  const increased = changes.filter((c) => c.deltaMinutes > 0);
  const decreased = changes.filter((c) => c.deltaMinutes < 0);

  const summaryParts: string[] = [];
  if (increased.length > 0) {
    const topInc = increased[0]!;
    summaryParts.push(
      `Increased focus on ${topInc.topicName} (+${topInc.deltaMinutes} min)`
    );
  }
  if (decreased.length > 0) {
    const topDec = decreased[0]!;
    summaryParts.push(
      `Reduced ${topDec.topicName} (${topDec.deltaMinutes} min) as mastery improved`
    );
  }

  return {
    summary:
      summaryParts.length > 0
        ? summaryParts.join("; ")
        : "Plan refreshed with updated diagnostic mastery.",
    changes,
  };
}
