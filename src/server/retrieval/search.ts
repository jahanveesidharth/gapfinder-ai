import type { SupabaseClient } from "@supabase/supabase-js";
import {
  bm25Rerank,
  expandQuery,
  type RetrievalCandidate,
  type RetrievedChunk,
} from "@/server/retrieval/rerank";

export interface SearchChunksParams {
  supabase: SupabaseClient;
  userId: string;
  query: string;
  k?: number;
  materialIds?: string[];
}

interface SearchChunksRpcRow {
  id: string;
  material_id: string;
  section_label: string;
  page: number;
  content: string;
  idx: number;
  rank: number;
}

/**
 * Pure retrieval entrypoint (NO LLM calls).
 * 1. Expands query lexically.
 * 2. Calls Postgres FTS RPC `search_chunks(query, k)` scoped to auth.uid().
 * 3. Falls back to scanning user's chunks if FTS yields fewer than k hits (e.g. short/rare queries).
 * 4. Reranks with BM25-style scoring and returns top-k chunks with id, sectionLabel, and score.
 */
export async function retrieveRelevantChunks(
  params: SearchChunksParams
): Promise<RetrievedChunk[]> {
  const k = Math.max(1, Math.min(params.k ?? 6, 20));
  const candidateLimit = Math.min(40, Math.max(k * 4, 18));
  const { websearchQuery, coreTerms } = expandQuery(params.query);

  const candidatesMap = new Map<string, RetrievalCandidate>();

  if (websearchQuery.trim().length > 0) {
    const { data, error } = await params.supabase.rpc("search_chunks", {
      query: websearchQuery,
      k: candidateLimit,
    });

    if (!error && Array.isArray(data)) {
      for (const row of data as SearchChunksRpcRow[]) {
        if (
          params.materialIds &&
          params.materialIds.length > 0 &&
          !params.materialIds.includes(row.material_id)
        ) {
          continue;
        }
        candidatesMap.set(row.id, {
          id: row.id,
          materialId: row.material_id,
          sectionLabel: row.section_label,
          page: row.page,
          content: row.content,
          idx: row.idx,
          ftsRank: Number(row.rank ?? 0),
        });
      }
    }
  }

  // Supplement from user's chunks when FTS misses morphological variants or partial matches
  if (candidatesMap.size < k && coreTerms.length > 0) {
    let queryBuilder = params.supabase
      .from("chunks")
      .select("id, material_id, section_label, page, content, idx")
      .eq("user_id", params.userId)
      .limit(80);

    if (params.materialIds && params.materialIds.length > 0) {
      queryBuilder = queryBuilder.in("material_id", params.materialIds);
    }

    const { data: fallbackRows } = await queryBuilder;
    if (Array.isArray(fallbackRows)) {
      for (const row of fallbackRows) {
        if (candidatesMap.has(row.id)) continue;
        const haystack = `${row.section_label} ${row.content}`.toLowerCase();
        const hasAnyCore = coreTerms.some((term) => haystack.includes(term));
        if (hasAnyCore) {
          candidatesMap.set(row.id, {
            id: row.id,
            materialId: row.material_id,
            sectionLabel: row.section_label,
            page: row.page,
            content: row.content,
            idx: row.idx,
            ftsRank: 0.05,
          });
        }
      }
    }
  }

  const candidates = Array.from(candidatesMap.values());
  if (candidates.length === 0) return [];

  return bm25Rerank(params.query, candidates, k);
}
