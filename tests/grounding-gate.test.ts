import { describe, expect, it } from "vitest";
import {
  evaluateGroundingGate,
  GROUNDING_MIN_SCORE,
} from "@/server/generation/grounding";
import type { RetrievedChunk } from "@/server/retrieval/rerank";

describe("grounding gate", () => {
  it("blocks when no chunks are retrieved", () => {
    const gate = evaluateGroundingGate([]);
    expect(gate.grounded).toBe(false);
    expect(gate.topScore).toBe(0);
    expect(gate.allowedChunks).toEqual([]);
  });

  it("blocks when top retrieval score is below threshold", () => {
    const weakChunks: RetrievedChunk[] = [
      {
        id: "c1",
        materialId: "m1",
        sectionLabel: "Chapter 1, p.1",
        page: 1,
        content: "Unrelated passing mention.",
        idx: 0,
        score: GROUNDING_MIN_SCORE - 0.05,
      },
    ];
    const gate = evaluateGroundingGate(weakChunks);
    expect(gate.grounded).toBe(false);
    expect(gate.allowedChunks).toEqual([]);
  });

  it("passes when top score meets threshold and filters low-noise chunks", () => {
    const chunks: RetrievedChunk[] = [
      {
        id: "c1",
        materialId: "m1",
        sectionLabel: "Chapter 1 > Photosynthesis, p.2",
        page: 2,
        content: "Chlorophyll absorbs light in thylakoids.",
        idx: 1,
        score: 0.72,
      },
      {
        id: "c2",
        materialId: "m1",
        sectionLabel: "Chapter 2, p.4",
        page: 4,
        content: "Very weak match.",
        idx: 8,
        score: 0.02,
      },
    ];
    const gate = evaluateGroundingGate(chunks);
    expect(gate.grounded).toBe(true);
    expect(gate.topScore).toBe(0.72);
    expect(gate.allowedChunks.map((c) => c.id)).toEqual(["c1"]);
  });
});
