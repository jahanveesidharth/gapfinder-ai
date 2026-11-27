"use client";

export interface ExtractedPdfResult {
  text: string;
  pageCount: number;
}

/**
 * Extracts text from a PDF file page-by-page in the browser using pdfjs-dist.
 * Pages are joined with form-feed (\f) so server-side chunking preserves exact page numbers.
 */
export async function extractTextFromPdfFile(
  file: File
): Promise<ExtractedPdfResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
  });

  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = "";

    for (const item of content.items) {
      if (!("str" in item)) continue;
      const textItem = item as { str: string; transform?: number[] };
      const y = textItem.transform?.[5] ?? null;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = textItem.str;
      } else {
        currentLine += (currentLine && textItem.str ? " " : "") + textItem.str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    pageTexts.push(lines.join("\n"));
  }

  const combined = pageTexts.join("\f").trim();
  if (!combined || combined.replace(/\f/g, "").trim().length < 20) {
    throw new Error(
      "No selectable text was found in this PDF (scanned image PDFs are not supported without OCR). Try pasting the chapter text instead."
    );
  }

  return {
    text: combined,
    pageCount,
  };
}
