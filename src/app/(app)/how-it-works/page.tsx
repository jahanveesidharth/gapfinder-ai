import React from "react";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { HowItWorksDiagram } from "@/components/illustrations/Illustrations";

const ARCHITECTURE_ROWS = [
  {
    feature: "Upload & Indexing (/api/materials)",
    retrieval: "Browser pdfjs-dist extraction + structural heading/page chunker + Postgres tsvector GIN index",
    generation: "None (0 LLM calls)",
    deterministic: "Text sanitization & section_label formatting",
  },
  {
    feature: "Topic Map (/api/topic-map)",
    retrieval: "search_chunks RPC + BM25 rerank per past-paper question",
    generation: "Extract topic > subtopic names; classify past questions",
    deterministic: "exam_weight = topic frequency / total questions",
  },
  {
    feature: "Diagnostic Quiz (/api/quiz/generate & evaluate)",
    retrieval: "Top-k relevant chunks per target topic",
    generation: "Generate MCQ/short questions with citation validation; grade short answers against source chunk",
    deterministic: "MCQ grading, dedupe, citation chunk-ID verification",
  },
  {
    feature: "Gap Report (/api/gap-report)",
    retrieval: "None",
    generation: "Write 1-line human-readable reason from wrong-answer evidence",
    deterministic: "Recency-weighted mastery & Weak (<50%) / Medium / Strong (>75%) thresholds",
  },
  {
    feature: "Revision Plan (/api/plan)",
    retrieval: "Top chunks per scheduled topic",
    generation: "Write grounded task description & rationale per slot",
    deterministic: "priority = (1 - mastery) × examWeight, spaced revisits, plan diff",
  },
  {
    feature: "Explain This Topic (/api/chat)",
    retrieval: "Query expansion + search_chunks + BM25 rerank",
    generation: "Stream grounded explanation if score ≥ 0.22",
    deterministic: "Grounding gate: returns 'Not found in your material' below threshold without calling LLM",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="space-y-8">
      <div>
        <StatusBadge status="teal">Architecture Transparency</StatusBadge>
        <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          How GapFinder AI Works
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Strict architectural separation between Retrieval (zero LLM calls),
          Grounded Generation (Groq + Zod + Citation Validator), and
          Deterministic Scoring.
        </p>
      </div>

      <Card className="overflow-x-auto">
        <HowItWorksDiagram />
      </Card>

      <Card className="overflow-x-auto">
        <h2 className="mb-4 text-lg font-semibold text-[var(--text-primary)]">
          Feature-by-Feature Pipeline Breakdown
        </h2>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Separation of retrieval, generation, and deterministic code across GapFinder AI endpoints
          </caption>
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-xs uppercase text-[var(--text-secondary)]">
              <th scope="col" className="py-3 pr-4">
                Feature / Route
              </th>
              <th scope="col" className="py-3 pr-4">
                Retrieval (No LLM)
              </th>
              <th scope="col" className="py-3 pr-4">
                Generation (Groq)
              </th>
              <th scope="col" className="py-3">
                Deterministic Code
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {ARCHITECTURE_ROWS.map((row) => (
              <tr key={row.feature} className="align-top">
                <th scope="row" className="py-3.5 pr-4 font-semibold text-[var(--text-primary)]">
                  {row.feature}
                </th>
                <td className="py-3.5 pr-4 text-[var(--text-secondary)]">
                  {row.retrieval}
                </td>
                <td className="py-3.5 pr-4 text-[var(--text-secondary)]">
                  {row.generation}
                </td>
                <td className="py-3.5 text-[var(--text-secondary)]">
                  {row.deterministic}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
