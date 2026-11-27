export interface RawChunk {
  sectionLabel: string;
  page: number;
  content: string;
  idx: number;
}

export interface ChunkOptions {
  materialTitle: string;
  rawText: string;
  maxChunkChars?: number;
  minChunkChars?: number;
}

/**
 * Strip control characters and normalize line endings while preserving
 * form feeds (\f) used to denote PDF page breaks.
 */
export function sanitizeMaterialText(input: string): string {
  return input
    .replace(/\0/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u0001-\u0008\u000B\u000E-\u001F\u007F]/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

const PAGE_MARKER_REGEX = /^(?:\[(?:Page|page)\s+(\d+)\]|---\s*Page\s+(\d+)\s*---)$/i;
const MARKDOWN_HEADING_REGEX = /^(#{1,3})\s+(.+?)\s*$/;
const NUMBERED_HEADING_REGEX = /^((?:Chapter|Unit|Section)\s+\d+(?:\.\d+)*[:.\-–]?\s+.+|\d+\.\d+(?:\.\d+)*\s+[A-Z].{2,80})$/;

function buildSectionLabel(
  materialTitle: string,
  headings: [string | null, string | null, string | null],
  page: number
): string {
  const parts = headings.filter((h): h is string => Boolean(h && h.trim().length > 0));
  const base = parts.length > 0 ? parts.join(" > ") : materialTitle.trim();
  return `${base}, p.${page}`;
}

function splitLongParagraph(paragraph: string, maxChunkChars: number): string[] {
  if (paragraph.length <= maxChunkChars) return [paragraph];

  const sentences = paragraph.split(/(?<=[.!?])\s+/);
  const parts: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    if (current.length === 0) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChunkChars) {
      current += " " + sentence;
    } else {
      parts.push(current.trim());
      current = sentence;
    }
  }
  if (current.trim()) parts.push(current.trim());

  // Fallback hard split if a single sentence is huge (e.g., dense pasted PDF text)
  const finalParts: string[] = [];
  for (const part of parts) {
    if (part.length <= maxChunkChars) {
      finalParts.push(part);
    } else {
      for (let i = 0; i < part.length; i += maxChunkChars) {
        finalParts.push(part.slice(i, i + maxChunkChars).trim());
      }
    }
  }
  return finalParts;
}

/**
 * Pure, LLM-free structural chunker.
 * Splits study material by page markers (\f or [Page N]) and headings (#, ##, ###, Chapter/1.1),
 * preserving rich section_label citations such as "Chapter 1: Life Processes > Light-Dependent Reaction, p.2".
 */
export function chunkMaterialText(options: ChunkOptions): RawChunk[] {
  const maxChunkChars = options.maxChunkChars ?? 950;
  const minChunkChars = options.minChunkChars ?? 160;
  const cleaned = sanitizeMaterialText(options.rawText);

  if (!cleaned) return [];

  // Split by form feed if present (pdfjs-dist output), otherwise keep single block with inline [Page N] markers
  const formFeedPages = cleaned.split("\f");
  const linesWithPage: Array<{ line: string; page: number }> = [];

  if (formFeedPages.length > 1) {
    formFeedPages.forEach((pageText, pageIdx) => {
      const pageNum = pageIdx + 1;
      for (const line of pageText.split("\n")) {
        linesWithPage.push({ line, page: pageNum });
      }
    });
  } else {
    let currentPage = 1;
    for (const line of cleaned.split("\n")) {
      const pageMatch = line.trim().match(PAGE_MARKER_REGEX);
      if (pageMatch) {
        const parsed = Number(pageMatch[1] ?? pageMatch[2]);
        if (Number.isFinite(parsed) && parsed > 0) {
          currentPage = parsed;
        }
        continue;
      }
      linesWithPage.push({ line, page: currentPage });
    }
  }

  const headings: [string | null, string | null, string | null] = [null, null, null];
  const chunks: RawChunk[] = [];
  let buffer: string[] = [];
  let bufferPage = 1;
  let bufferLabel = buildSectionLabel(options.materialTitle, headings, 1);

  const flushBuffer = () => {
    const joined = buffer.join("\n").trim();
    buffer = [];
    if (!joined) return;

    const paragraphs = joined.split(/\n{2,}/).flatMap((p) => splitLongParagraph(p.trim(), maxChunkChars));
    let currentContent = "";

    for (const para of paragraphs) {
      if (!para) continue;
      if (!currentContent) {
        currentContent = para;
      } else if (currentContent.length + 2 + para.length <= maxChunkChars) {
        currentContent += "\n\n" + para;
      } else {
        chunks.push({
          sectionLabel: bufferLabel,
          page: bufferPage,
          content: currentContent,
          idx: chunks.length,
        });
        currentContent = para;
      }
    }

    if (currentContent) {
      // Merge tiny trailing fragment into previous chunk if same section & under limit
      const prev = chunks[chunks.length - 1];
      if (
        prev &&
        prev.sectionLabel === bufferLabel &&
        currentContent.length < minChunkChars &&
        prev.content.length + 2 + currentContent.length <= maxChunkChars + 150
      ) {
        prev.content = `${prev.content}\n\n${currentContent}`;
      } else {
        chunks.push({
          sectionLabel: bufferLabel,
          page: bufferPage,
          content: currentContent,
          idx: chunks.length,
        });
      }
    }
  };

  for (const { line, page } of linesWithPage) {
    const trimmed = line.trim();

    if (!trimmed) {
      if (buffer.length > 0 && buffer[buffer.length - 1] !== "") {
        buffer.push("");
      }
      continue;
    }

    const mdMatch = trimmed.match(MARKDOWN_HEADING_REGEX);
    if (mdMatch) {
      flushBuffer();
      const level = mdMatch[1]!.length;
      const headingText = mdMatch[2]!.trim();
      if (level === 1) {
        headings[0] = headingText;
        headings[1] = null;
        headings[2] = null;
      } else if (level === 2) {
        headings[1] = headingText;
        headings[2] = null;
      } else {
        headings[2] = headingText;
      }
      bufferPage = page;
      bufferLabel = buildSectionLabel(options.materialTitle, headings, page);
      buffer.push(headingText);
      continue;
    }

    const numMatch = trimmed.match(NUMBERED_HEADING_REGEX);
    if (numMatch && trimmed.length <= 100) {
      flushBuffer();
      const headingText = numMatch[1]!.trim();
      if (/^(?:Chapter|Unit)\s+/i.test(headingText)) {
        headings[0] = headingText;
        headings[1] = null;
        headings[2] = null;
      } else {
        headings[1] = headingText;
        headings[2] = null;
      }
      bufferPage = page;
      bufferLabel = buildSectionLabel(options.materialTitle, headings, page);
      buffer.push(headingText);
      continue;
    }

    if (buffer.length === 0) {
      bufferPage = page;
      bufferLabel = buildSectionLabel(options.materialTitle, headings, page);
    } else if (page !== bufferPage) {
      flushBuffer();
      bufferPage = page;
      bufferLabel = buildSectionLabel(options.materialTitle, headings, page);
    }

    buffer.push(trimmed);
  }

  flushBuffer();

  return chunks.map((c, idx) => ({ ...c, idx }));
}
