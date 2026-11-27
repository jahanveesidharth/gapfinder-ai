import { describe, expect, it } from "vitest";
import {
  validateCitation,
  validateCitations,
} from "@/server/generation/grounding";
import type { RetrievedChunk } from "@/server/retrieval/rerank";

const RETRIEVED: RetrievedChunk[] = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    materialId: "m1",
    sectionLabel: "Chapter 1 > Light-Dependent Reaction, p.2",
    page: 2,
    content:
      "The light-dependent reaction occurs in the thylakoid membranes of the grana and produces ATP and NADPH.",
    idx: 1,
    score: 0.88,
  },
];

describe("citation validator", () => {
  it("drops citations whose chunkId was not in the retrieved set", () => {
    const result = validateCitation(
      {
        chunkId: "99999999-9999-9999-9999-999999999999",
        excerpt: "Invented passage",
      },
      RETRIEVED
    );
    expect(result).toBeNull();
  });

  it("uses the authoritative section_label from the retrieved chunk and replaces hallucinated excerpts", () => {
    const valid = validateCitation(
      {
        chunkId: "11111111-1111-1111-1111-111111111111",
        excerpt: "Completely fabricated unrelated sentence about black holes.",
      },
      RETRIEVED
    );

    expect(valid).not.toBeNull();
    expect(valid?.label).toBe("Chapter 1 > Light-Dependent Reaction, p.2");
    expect(valid?.excerpt).toContain("thylakoid membranes");
  });

  it("deduplicates repeated citations across a batch", () => {
    const list = validateCitations(
      [
        {
          chunkId: "11111111-1111-1111-1111-111111111111",
          excerpt: "thylakoid membranes of the grana",
        },
        {
          chunkId: "11111111-1111-1111-1111-111111111111",
          excerpt: "produces ATP and NADPH",
        },
        {
          chunkId: "00000000-0000-0000-0000-000000000000",
          excerpt: "hallucinated",
        },
      ],
      RETRIEVED
    );

    expect(list).toHaveLength(1);
    expect(list[0]?.chunkId).toBe("11111111-1111-1111-1111-111111111111");
  });
});
