export interface TopicCountInput {
  id: string;
  name: string;
  parentId: string | null;
}

export interface PastQuestionMappingInput {
  topicId: string | null;
}

/**
 * Computes exam_weight deterministically IN CODE as topic_question_frequency / total_mapped_questions.
 * Never delegates exam_weight estimation to the LLM.
 * Parent topics aggregate the weights of their subtopics plus any direct hits.
 */
export function computeExamWeights(
  topics: TopicCountInput[],
  pastQuestions: PastQuestionMappingInput[]
): Map<string, number> {
  const weights = new Map<string, number>();
  for (const t of topics) weights.set(t.id, 0);

  const mapped = pastQuestions.filter((q) => Boolean(q.topicId));
  const total = mapped.length;
  if (total === 0) return weights;

  const directCounts = new Map<string, number>();
  for (const q of mapped) {
    if (!q.topicId) continue;
    directCounts.set(q.topicId, (directCounts.get(q.topicId) ?? 0) + 1);
  }

  const childrenByParent = new Map<string, string[]>();
  for (const t of topics) {
    if (t.parentId) {
      const arr = childrenByParent.get(t.parentId) ?? [];
      arr.push(t.id);
      childrenByParent.set(t.parentId, arr);
    }
  }

  for (const t of topics) {
    const children = childrenByParent.get(t.id) ?? [];
    if (children.length > 0 && !t.parentId) {
      const childSum = children.reduce(
        (sum, cid) => sum + (directCounts.get(cid) ?? 0),
        0
      );
      const totalForParent = (directCounts.get(t.id) ?? 0) + childSum;
      weights.set(t.id, Number((totalForParent / total).toFixed(4)));
    } else {
      weights.set(t.id, Number(((directCounts.get(t.id) ?? 0) / total).toFixed(4)));
    }
  }

  return weights;
}
