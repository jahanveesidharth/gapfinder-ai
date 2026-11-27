import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  chunkMaterialText,
  sanitizeMaterialText,
} from "@/server/retrieval/chunker";

describe("chunkMaterialText", () => {
  it("preserves heading hierarchy and page numbers in section_label", () => {
    const sample = `[Page 1]
# Chapter 1: Life Processes
Introductory text about essential life processes in living organisms.

[Page 2]
## 1.1 Photosynthesis
### Light-Dependent Reaction
Chlorophyll in thylakoid membranes captures photons and produces ATP and NADPH while splitting water into oxygen.

### Calvin Cycle
In the stroma, carbon dioxide is fixed into glucose using ATP and NADPH.`;

    const chunks = chunkMaterialText({
      materialTitle: "Biology Notes",
      rawText: sample,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]?.sectionLabel).toBe("Chapter 1: Life Processes, p.1");
    expect(chunks[0]?.page).toBe(1);

    const lightChunk = chunks.find((c) =>
      c.content.includes("thylakoid membranes")
    );
    expect(lightChunk).toBeDefined();
    expect(lightChunk?.sectionLabel).toBe(
      "Chapter 1: Life Processes > 1.1 Photosynthesis > Light-Dependent Reaction, p.2"
    );
    expect(lightChunk?.page).toBe(2);
  });

  it("tracks form-feed (\\f) page breaks from browser pdfjs-dist extraction", () => {
    const pdfText =
      "# Chapter 2: Control\nNeurons transmit impulses across synapses.\f## Reflex Arc\nSpinal cord coordinates rapid reflex actions.";
    const chunks = chunkMaterialText({
      materialTitle: "Chapter 2",
      rawText: pdfText,
    });

    expect(chunks[0]?.page).toBe(1);
    expect(chunks[1]?.page).toBe(2);
    expect(chunks[1]?.sectionLabel).toContain("p.2");
  });

  it("sanitizes null bytes and control characters", () => {
    const dirty = "Hello\0\u0007 world\r\n\r\nLine two";
    expect(sanitizeMaterialText(dirty)).toBe("Hello  world\n\nLine two");
  });

  it("keeps retrieval folder strictly free of LLM imports", () => {
    const retrievalDir = path.resolve(process.cwd(), "src/server/retrieval");
    const files = fs.readdirSync(retrievalDir);
    for (const file of files) {
      const content = fs.readFileSync(path.join(retrievalDir, file), "utf8");
      expect(content).not.toContain("@ai-sdk/");
      expect(content).not.toContain("generateObject");
      expect(content).not.toContain("streamText");
    }
  });
});
