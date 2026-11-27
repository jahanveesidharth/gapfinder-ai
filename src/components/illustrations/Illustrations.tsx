import React from "react";

export function LoginHeroIllustration() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 340"
      className="w-full max-w-md h-auto"
      fill="none"
    >
      <rect
        x="16"
        y="24"
        width="388"
        height="292"
        rx="28"
        className="fill-teal-50 dark:fill-teal-950/30 stroke-teal-200 dark:stroke-teal-800"
        strokeWidth="1.5"
      />
      {/* Diagnostic ring card */}
      <rect
        x="44"
        y="52"
        width="180"
        height="132"
        rx="18"
        className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700"
        strokeWidth="1.5"
      />
      <circle
        cx="96"
        cy="118"
        r="34"
        className="stroke-slate-200 dark:stroke-slate-700"
        strokeWidth="10"
      />
      <circle
        cx="96"
        cy="118"
        r="34"
        className="stroke-teal-500"
        strokeWidth="10"
        strokeDasharray="152 214"
        strokeLinecap="round"
        transform="rotate(-90 96 118)"
      />
      <text
        x="96"
        y="123"
        textAnchor="middle"
        className="fill-slate-800 dark:fill-slate-100 text-[14px] font-bold"
      >
        72%
      </text>
      <rect x="142" y="88" width="60" height="10" rx="5" className="fill-red-400/80" />
      <rect x="142" y="108" width="48" height="10" rx="5" className="fill-amber-400/80" />
      <rect x="142" y="128" width="64" height="10" rx="5" className="fill-emerald-500/80" />

      {/* Prescription / Revision Plan card */}
      <rect
        x="196"
        y="156"
        width="180"
        height="132"
        rx="18"
        className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700"
        strokeWidth="1.5"
      />
      <circle cx="222" cy="186" r="10" className="fill-teal-500/20 stroke-teal-600" strokeWidth="1.5" />
      <path d="M218 186l3 3 5-6" className="stroke-teal-600 dark:stroke-teal-400" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="240" y="181" width="112" height="10" rx="5" className="fill-slate-200 dark:fill-slate-700" />
      <rect x="214" y="212" width="140" height="10" rx="5" className="fill-teal-500/30" />
      <rect x="214" y="232" width="124" height="10" rx="5" className="fill-amber-400/35" />
      <rect x="214" y="252" width="96" height="10" rx="5" className="fill-emerald-500/35" />

      {/* Connector pulse line */}
      <path
        d="M150 232 H196"
        className="stroke-teal-500"
        strokeWidth="2"
        strokeDasharray="4 4"
      />
      <circle cx="136" cy="232" r="16" className="fill-teal-600/15 stroke-teal-600" strokeWidth="1.5" />
      <path
        d="M127 232h5l3-6 4 12 3-6h5"
        className="stroke-teal-600 dark:stroke-teal-400"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EmptyStateIllustration({
  variant,
}: {
  variant: "upload" | "topics" | "quiz" | "report" | "plan" | "explain" | "progress";
}) {
  const accentColor =
    variant === "report"
      ? "stroke-teal-600 dark:stroke-teal-400"
      : variant === "quiz"
      ? "stroke-amber-500"
      : "stroke-teal-500";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 120"
      className="w-40 h-28 mx-auto"
      fill="none"
    >
      <rect
        x="24"
        y="16"
        width="132"
        height="88"
        rx="20"
        className="fill-[var(--bg-muted)] stroke-[var(--border-subtle)]"
        strokeWidth="1.5"
      />
      <rect
        x="44"
        y="34"
        width="92"
        height="14"
        rx="7"
        className="fill-white dark:fill-slate-800"
      />
      <rect
        x="44"
        y="56"
        width="68"
        height="10"
        rx="5"
        className="fill-slate-300/60 dark:fill-slate-700"
      />
      <rect
        x="44"
        y="74"
        width="52"
        height="10"
        rx="5"
        className="fill-slate-300/60 dark:fill-slate-700"
      />
      <circle
        cx="132"
        cy="74"
        r="18"
        className="fill-white dark:fill-slate-900 stroke-[var(--border-subtle)]"
        strokeWidth="1.5"
      />
      <path
        d="M124 74h16M132 66v16"
        className={accentColor}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HowItWorksDiagram() {
  return (
    <svg
      role="img"
      aria-label="GapFinder AI architecture showing strict separation between Retrieval and Generation"
      viewBox="0 0 920 430"
      className="w-full h-auto"
      fill="none"
    >
      <title>
        GapFinder AI Architecture: Retrieval Layer (No LLM) vs Generation Layer (Grounded Only) vs Deterministic Scoring
      </title>

      {/* Left Zone: RETRIEVAL (NO LLM) */}
      <rect
        x="16"
        y="16"
        width="280"
        height="398"
        rx="20"
        className="fill-teal-50/70 dark:fill-teal-950/25 stroke-teal-300 dark:stroke-teal-800"
        strokeWidth="2"
      />
      <text x="36" y="48" className="fill-teal-800 dark:fill-teal-300 text-[13px] font-bold">
        1. RETRIEVAL LAYER (NO LLM)
      </text>
      <text x="36" y="68" className="fill-slate-600 dark:fill-slate-400 text-[11px]">
        src/server/retrieval/
      </text>

      <rect x="36" y="90" width="240" height="68" rx="14" className="fill-white dark:fill-slate-900 stroke-teal-200 dark:stroke-teal-800" strokeWidth="1.5" />
      <text x="52" y="116" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Browser PDF &amp; Text Chunker
      </text>
      <text x="52" y="136" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Heading + page labels (p.1, p.2...)
      </text>

      <rect x="36" y="180" width="240" height="74" rx="14" className="fill-white dark:fill-slate-900 stroke-teal-200 dark:stroke-teal-800" strokeWidth="1.5" />
      <text x="52" y="206" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Postgres Full-Text Search
      </text>
      <text x="52" y="226" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        GIN tsvector + search_chunks RPC
      </text>
      <text x="52" y="242" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Scoped strictly by auth.uid() RLS
      </text>

      <rect x="36" y="276" width="240" height="74" rx="14" className="fill-white dark:fill-slate-900 stroke-teal-200 dark:stroke-teal-800" strokeWidth="1.5" />
      <text x="52" y="302" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Query Expansion + BM25 Rerank
      </text>
      <text x="52" y="322" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Top-k chunks with score &amp; label
      </text>

      <rect x="36" y="366" width="240" height="32" rx="10" className="fill-amber-100 dark:fill-amber-950/60 stroke-amber-400 dark:stroke-amber-700" strokeWidth="1.2" />
      <text x="156" y="386" textAnchor="middle" className="fill-amber-900 dark:fill-amber-200 text-[11px] font-semibold">
        Grounding Gate: score &lt; 0.22 → Stop
      </text>

      {/* Center Zone: GENERATION (GROQ + VALIDATORS) */}
      <rect
        x="320"
        y="16"
        width="280"
        height="398"
        rx="20"
        className="fill-slate-100/80 dark:fill-slate-900/50 stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="2"
      />
      <text x="340" y="48" className="fill-slate-800 dark:fill-slate-200 text-[13px] font-bold">
        2. GENERATION LAYER (GROQ)
      </text>
      <text x="340" y="68" className="fill-slate-600 dark:fill-slate-400 text-[11px]">
        src/server/generation/
      </text>

      <rect x="340" y="90" width="240" height="76" rx="14" className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700" strokeWidth="1.5" />
      <text x="356" y="116" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Context-As-Data Prompts
      </text>
      <text x="356" y="135" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Receives ONLY retrieved chunks
      </text>
      <text x="356" y="151" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Returns NOT_FOUND if unsupported
      </text>

      <rect x="340" y="184" width="240" height="76" rx="14" className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700" strokeWidth="1.5" />
      <text x="356" y="210" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Groq Quality → Fast Fallback
      </text>
      <text x="356" y="229" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        70B versatile → 8B instant + backoff
      </text>
      <text x="356" y="245" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Zod schema + 1 auto-repair retry
      </text>

      <rect x="340" y="278" width="240" height="118" rx="14" className="fill-white dark:fill-slate-900 stroke-teal-300 dark:stroke-teal-700" strokeWidth="1.5" />
      <text x="356" y="304" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Strict Citation Validator
      </text>
      <text x="356" y="324" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        • Topic Tree Extraction
      </text>
      <text x="356" y="342" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        • Grounded Quiz + Short Grading
      </text>
      <text x="356" y="360" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        • Gap Reason &amp; Plan Copy
      </text>
      <text x="356" y="378" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        • Grounded Streaming Tutor
      </text>

      {/* Right Zone: DETERMINISTIC CODE */}
      <rect
        x="624"
        y="16"
        width="280"
        height="398"
        rx="20"
        className="fill-emerald-50/70 dark:fill-emerald-950/25 stroke-emerald-300 dark:stroke-emerald-800"
        strokeWidth="2"
      />
      <text x="644" y="48" className="fill-emerald-800 dark:fill-emerald-300 text-[13px] font-bold">
        3. DETERMINISTIC ENGINE (CODE)
      </text>
      <text x="644" y="68" className="fill-slate-600 dark:fill-slate-400 text-[11px]">
        src/server/domain/ (NO LLM)
      </text>

      <rect x="644" y="90" width="240" height="68" rx="14" className="fill-white dark:fill-slate-900 stroke-emerald-200 dark:stroke-emerald-800" strokeWidth="1.5" />
      <text x="660" y="116" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Exam Weight Calculator
      </text>
      <text x="660" y="136" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Topic past-paper freq / total
      </text>

      <rect x="644" y="180" width="240" height="84" rx="14" className="fill-white dark:fill-slate-900 stroke-emerald-200 dark:stroke-emerald-800" strokeWidth="1.5" />
      <text x="660" y="206" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Mastery &amp; Diagnosis Engine
      </text>
      <text x="660" y="226" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Recency-weighted accuracy
      </text>
      <text x="660" y="244" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Weak &lt;50% | Med 50-75% | Strong &gt;75%
      </text>

      <rect x="644" y="286" width="240" height="110" rx="14" className="fill-white dark:fill-slate-900 stroke-emerald-200 dark:stroke-emerald-800" strokeWidth="1.5" />
      <text x="660" y="312" className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold">
        Revision Plan Allocator + Diff
      </text>
      <text x="660" y="332" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        priority = (1 - mastery) × weight
      </text>
      <text x="660" y="350" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Spaced revisits + plan diff banner
      </text>
      <text x="660" y="368" className="fill-slate-500 dark:fill-slate-400 text-[11px]">
        Updates automatically on re-test
      </text>

      {/* Connecting Arrows */}
      <path d="M296 215 H320" className="stroke-teal-600 dark:stroke-teal-400" strokeWidth="2.5" markerEnd="url(#arrow)" />
      <path d="M600 215 H624" className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth="2.5" markerEnd="url(#arrow)" />

      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" className="fill-slate-600 dark:fill-slate-300" />
        </marker>
      </defs>
    </svg>
  );
}
