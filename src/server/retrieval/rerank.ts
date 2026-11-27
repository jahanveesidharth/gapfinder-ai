export interface RetrievalCandidate {
  id: string;
  materialId: string;
  sectionLabel: string;
  page: number;
  content: string;
  idx: number;
  ftsRank: number;
}

export interface RetrievedChunk {
  id: string;
  materialId: string;
  sectionLabel: string;
  page: number;
  content: string;
  idx: number;
  score: number;
}

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "do", "does", "for", "from",
  "how", "in", "into", "is", "it", "its", "of", "on", "or", "that", "the",
  "their", "them", "these", "this", "to", "was", "what", "when", "where",
  "which", "who", "why", "will", "with", "explain", "describe", "define",
  "tell", "about", "me", "please", "give", "state", "list", "compare",
]);

const SYNONYM_EXPANSIONS: Record<string, string[]> = {
  photosynthesis: ["chloroplast", "chlorophyll", "thylakoid", "stroma", "calvin", "stomata"],
  chlorophyll: ["photosynthesis", "thylakoid", "grana", "light"],
  calvin: ["stroma", "glucose", "atp", "nadph"],
  light: ["thylakoid", "photolysis", "atp", "nadph"],
  stomata: ["guard", "diffusion", "transpiration", "pore"],
  respiration: ["atp", "glycolysis", "pyruvate", "mitochondria", "aerobic", "anaerobic", "alveoli"],
  aerobic: ["mitochondria", "oxygen", "atp", "pyruvate"],
  anaerobic: ["lactic", "ethanol", "fermentation", "yeast", "muscle"],
  heart: ["ventricle", "atrium", "circulation", "aorta", "pulmonary", "artery", "vein"],
  circulation: ["heart", "ventricle", "atrium", "artery", "vein", "capillary"],
  transport: ["xylem", "phloem", "transpiration", "translocation", "heart"],
  xylem: ["water", "transpiration", "tracheids", "vessels"],
  phloem: ["translocation", "sucrose", "sieve", "atp"],
  excretion: ["nephron", "kidney", "urea", "filtration", "reabsorption", "bowman"],
  nephron: ["glomerulus", "bowman", "ultrafiltration", "reabsorption", "urine"],
  neuron: ["dendrite", "axon", "synapse", "impulse", "cyton"],
  reflex: ["spinal", "sensory", "motor", "effector", "arc"],
  brain: ["forebrain", "cerebrum", "cerebellum", "medulla", "pons", "hindbrain"],
  plant: ["auxin", "gibberellin", "cytokinin", "abscisic", "tropism", "phototropism"],
  auxin: ["phototropism", "elongation", "shoot"],
  hormone: ["endocrine", "insulin", "thyroxine", "adrenaline", "pituitary", "feedback"],
  insulin: ["pancreas", "glucose", "diabetes", "blood"],
  thyroxine: ["thyroid", "iodine", "metabolism", "goitre"],
  adrenaline: ["adrenal", "emergency", "heart"],
  digestion: ["amylase", "pepsin", "bile", "lipase", "trypsin", "villi", "stomach"],
};

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/**
 * Pure lexical query expansion (NO LLM calls).
 * Produces weighted core terms + domain synonyms and a websearch_to_tsquery OR query string.
 */
export function expandQuery(query: string): {
  coreTerms: string[];
  expandedTerms: string[];
  websearchQuery: string;
} {
  const coreTerms = Array.from(new Set(tokenize(query)));
  const expanded = new Set<string>(coreTerms);

  for (const term of coreTerms) {
    const synonyms = SYNONYM_EXPANSIONS[term];
    if (synonyms) {
      for (const syn of synonyms.slice(0, 4)) {
        expanded.add(syn);
      }
    }
    // Simple plural stem normalization
    if (term.endsWith("s") && term.length > 4) {
      expanded.add(term.slice(0, -1));
    }
  }

  const expandedTerms = Array.from(expanded).slice(0, 14);
  const websearchQuery =
    expandedTerms.length > 0 ? expandedTerms.join(" OR ") : query.trim();

  return { coreTerms, expandedTerms, websearchQuery };
}

/**
 * Pure BM25-style lexical reranker combining Postgres FTS rank, BM25 TF-IDF,
 * section_label match bonus, and exact phrase/core term coverage.
 */
export function bm25Rerank(
  query: string,
  candidates: RetrievalCandidate[],
  k: number
): RetrievedChunk[] {
  if (candidates.length === 0) return [];

  const { coreTerms, expandedTerms } = expandQuery(query);
  const normalizedQuery = query.toLowerCase().trim();

  const docs = candidates.map((c) => {
    const bodyTokens = tokenize(c.content);
    const labelTokens = tokenize(c.sectionLabel);
    const tf = new Map<string, number>();
    for (const tok of bodyTokens) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
    }
    return {
      candidate: c,
      bodyTokens,
      labelTokens: new Set(labelTokens),
      tf,
      len: Math.max(1, bodyTokens.length),
    };
  });

  const avgDocLen =
    docs.reduce((sum, d) => sum + d.len, 0) / Math.max(1, docs.length);
  const N = docs.length;
  const k1 = 1.5;
  const b = 0.75;

  // Document frequency across candidate pool
  const df = new Map<string, number>();
  for (const term of expandedTerms) {
    let count = 0;
    for (const d of docs) {
      if (d.tf.has(term) || d.labelTokens.has(term)) count += 1;
    }
    df.set(term, count);
  }

  const maxFts = Math.max(
    1e-6,
    ...candidates.map((c) => (Number.isFinite(c.ftsRank) ? c.ftsRank : 0))
  );

  const scored = docs.map((d) => {
    let bm25 = 0;
    let coreHits = 0;

    for (const term of expandedTerms) {
      const freq = d.tf.get(term) ?? 0;
      const isCore = coreTerms.includes(term);
      if (isCore && (freq > 0 || d.labelTokens.has(term))) {
        coreHits += 1;
      }
      if (freq === 0 && !d.labelTokens.has(term)) continue;

      const docFreq = df.get(term) ?? 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const effectiveTf = freq + (d.labelTokens.has(term) ? 1.5 : 0);
      const numer = effectiveTf * (k1 + 1);
      const denom = effectiveTf + k1 * (1 - b + b * (d.len / avgDocLen));
      const termWeight = isCore ? 1.35 : 0.65;
      bm25 += termWeight * idf * (numer / denom);
    }

    const coreCoverage =
      coreTerms.length > 0 ? coreHits / coreTerms.length : 0;
    const normalizedFts =
      maxFts > 0 ? Math.max(0, d.candidate.ftsRank) / maxFts : 0;
    const phraseBoost =
      normalizedQuery.length >= 6 &&
      d.candidate.content.toLowerCase().includes(normalizedQuery)
        ? 0.25
        : 0;

    // Normalize BM25 roughly to [0, 1] via saturation, blended with FTS & core term coverage
    const bm25Norm = bm25 / (bm25 + 2.2);
    const combinedScore = Number(
      (0.5 * bm25Norm + 0.3 * coreCoverage + 0.2 * normalizedFts + phraseBoost).toFixed(4)
    );

    return {
      id: d.candidate.id,
      materialId: d.candidate.materialId,
      sectionLabel: d.candidate.sectionLabel,
      page: d.candidate.page,
      content: d.candidate.content,
      idx: d.candidate.idx,
      score: combinedScore,
    };
  });

  return scored
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
    .slice(0, Math.max(1, k));
}
