import { describe, expect, it } from "vitest";
import {
  allocateRevisionSchedule,
  computePlanDiff,
  groupSlotsByDay,
} from "@/server/domain/planner";
import type { RevisionPlanJson } from "@/lib/schemas";

describe("revision plan allocation & diff", () => {
  it("allocates more time to weak high-weight topics using (1 - mastery) * examWeight", () => {
    const result = allocateRevisionSchedule({
      days: 4,
      hoursPerDay: 2,
      topics: [
        {
          topicId: "t-weak-heavy",
          topicName: "Photosynthesis",
          mastery: 0.2,
          status: "weak",
          examWeight: 0.5,
        },
        {
          topicId: "t-strong-light",
          topicName: "Excretion",
          mastery: 0.9,
          status: "strong",
          examWeight: 0.1,
        },
        {
          topicId: "t-med",
          topicName: "Respiration",
          mastery: 0.6,
          status: "medium",
          examWeight: 0.4,
        },
      ],
    });

    expect(result.totalMinutes).toBe(480);

    const minsByTopic = new Map<string, number>();
    for (const s of result.slots) {
      minsByTopic.set(s.topicId, (minsByTopic.get(s.topicId) ?? 0) + s.minutes);
    }

    const totalAllocated = Array.from(minsByTopic.values()).reduce(
      (a, b) => a + b,
      0
    );
    expect(totalAllocated).toBe(480);
    expect(minsByTopic.get("t-weak-heavy")!).toBeGreaterThan(
      minsByTopic.get("t-med")!
    );
    expect(minsByTopic.get("t-med")!).toBeGreaterThan(
      minsByTopic.get("t-strong-light")!
    );

    // Weak heavy topic should get a spaced revisit slot across multi-day plan
    const revisitSlots = result.slots.filter(
      (s) => s.topicId === "t-weak-heavy" && s.isRevisit
    );
    expect(revisitSlots.length).toBe(1);
  });

  it("computes accurate minute deltas in computePlanDiff after re-testing", () => {
    const prevPlan: RevisionPlanJson = {
      days: 2,
      hoursPerDay: 1,
      totalMinutes: 120,
      schedule: groupSlotsByDay(2, [
        {
          id: "1",
          day: 1,
          topicId: "t1",
          topicName: "Photosynthesis",
          minutes: 90,
          priorityScore: 0.4,
          priorityTier: "critical",
          isRevisit: false,
          task: "Review",
          rationale: "Weak",
          citation: null,
          completed: false,
        },
        {
          id: "2",
          day: 2,
          topicId: "t2",
          topicName: "Respiration",
          minutes: 30,
          priorityScore: 0.1,
          priorityTier: "medium",
          isRevisit: false,
          task: "Review",
          rationale: "Med",
          citation: null,
          completed: false,
        },
      ]),
    };

    const nextPlan: RevisionPlanJson = {
      days: 2,
      hoursPerDay: 1,
      totalMinutes: 120,
      schedule: groupSlotsByDay(2, [
        {
          id: "3",
          day: 1,
          topicId: "t1",
          topicName: "Photosynthesis",
          minutes: 45,
          priorityScore: 0.15,
          priorityTier: "medium",
          isRevisit: false,
          task: "Review",
          rationale: "Improved",
          citation: null,
          completed: false,
        },
        {
          id: "4",
          day: 1,
          topicId: "t2",
          topicName: "Respiration",
          minutes: 75,
          priorityScore: 0.35,
          priorityTier: "critical",
          isRevisit: false,
          task: "Review",
          rationale: "Needs focus",
          citation: null,
          completed: false,
        },
      ]),
    };

    const diff = computePlanDiff(prevPlan, nextPlan);
    expect(diff).not.toBeNull();
    const t1Change = diff!.changes.find((c) => c.topicId === "t1");
    const t2Change = diff!.changes.find((c) => c.topicId === "t2");
    expect(t1Change?.deltaMinutes).toBe(-45);
    expect(t1Change?.direction).toBe("decreased");
    expect(t2Change?.deltaMinutes).toBe(45);
    expect(t2Change?.direction).toBe("increased");
  });
});
