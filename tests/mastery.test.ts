import { describe, expect, it } from "vitest";
import {
  classifyMasteryStatus,
  computeTopicMasteryMap,
} from "@/server/domain/mastery";

describe("mastery calculation", () => {
  it("classifies mastery thresholds accurately (<50% weak, 50-75% medium, >75% strong)", () => {
    expect(classifyMasteryStatus(0.49)).toBe("weak");
    expect(classifyMasteryStatus(0.5)).toBe("medium");
    expect(classifyMasteryStatus(0.75)).toBe("medium");
    expect(classifyMasteryStatus(0.76)).toBe("strong");
  });

  it("applies recency weighting across multiple attempts", () => {
    const answers = [
      // Attempt 1 (older): 0/2 correct on Photosynthesis
      {
        attemptId: "a1",
        attemptCreatedAt: "2026-01-01T10:00:00Z",
        topicId: "t-photo",
        questionText: "Q1",
        userAnswer: "wrong",
        correctAnswer: "right",
        isCorrect: false,
        feedback: "Missed thylakoid",
      },
      {
        attemptId: "a1",
        attemptCreatedAt: "2026-01-01T10:00:00Z",
        topicId: "t-photo",
        questionText: "Q2",
        userAnswer: "wrong",
        correctAnswer: "right",
        isCorrect: false,
        feedback: "Missed stroma",
      },
      // Attempt 2 (newer): 2/2 correct on Photosynthesis
      {
        attemptId: "a2",
        attemptCreatedAt: "2026-01-02T10:00:00Z",
        topicId: "t-photo",
        questionText: "Q3",
        userAnswer: "right",
        correctAnswer: "right",
        isCorrect: true,
        feedback: "Correct",
      },
      {
        attemptId: "a2",
        attemptCreatedAt: "2026-01-02T10:00:00Z",
        topicId: "t-photo",
        questionText: "Q4",
        userAnswer: "right",
        correctAnswer: "right",
        isCorrect: true,
        feedback: "Correct",
      },
    ];

    const map = computeTopicMasteryMap(answers, 0.72);
    const photo = map.get("t-photo");
    expect(photo).toBeDefined();
    // With decay 0.72: (2 * 1.0) / (2 * 1.0 + 2 * 0.72) = 2 / 3.44 ≈ 0.5814 -> medium
    expect(photo!.mastery).toBeGreaterThan(0.5);
    expect(photo!.mastery).toBeLessThanOrEqual(0.75);
    expect(photo!.status).toBe("medium");
    expect(photo!.wrongEvidence.length).toBe(2);
  });
});
