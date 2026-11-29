import { z } from "zod";

export const MaterialTypeSchema = z.enum(["syllabus", "notes", "past_paper"]);
export type MaterialType = z.infer<typeof MaterialTypeSchema>;

export const QuestionTypeSchema = z.enum(["mcq", "short"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const DifficultySchema = z.enum(["easy", "medium", "hard"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const MasteryStatusSchema = z.enum(["weak", "medium", "strong"]);
export type MasteryStatus = z.infer<typeof MasteryStatusSchema>;

export const CreateMaterialRequestSchema = z.object({
  type: MaterialTypeSchema,
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160),
  rawText: z
    .string()
    .trim()
    .min(40, "Material text must be at least 40 characters")
    .max(250_000, "Material text exceeds 250,000 character limit"),
});

export const TopicTreeItemSchema: z.ZodType<{
  name: string;
  subtopics: Array<{ name: string }>;
}> = z.object({
  name: z.string().trim().min(2).max(120),
  subtopics: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(120),
      })
    )
    .max(12)
    .default([]),
});

export const ExtractedTopicMapSchema = z.object({
  topics: z.array(TopicTreeItemSchema).min(1).max(20),
});

export const PastQuestionClassificationSchema = z.object({
  mappings: z
    .array(
      z.object({
        questionIndex: z.number().int().min(0),
        topicName: z.string().trim().min(1),
      })
    )
    .min(1),
});

export const CitationSchema = z.object({
  label: z.string().trim().min(1),
  chunkId: z.string().uuid(),
  excerpt: z.string().trim().min(1).max(600),
});
export type Citation = z.infer<typeof CitationSchema>;

export const GenerateQuizRequestSchema = z.object({
  topicIds: z.array(z.string().uuid()).min(1).max(15).optional(),
  count: z.number().int().min(1).max(20).default(8),
  includeExisting: z.boolean().optional().default(false),
});

export const GeneratedQuestionRawSchema = z.object({
  type: QuestionTypeSchema,
  question: z.string().trim().min(10).max(500),
  options: z.array(z.string().trim().min(1)).length(4).nullable(),
  correctAnswer: z.string().trim().min(1).max(400),
  explanation: z.string().trim().min(10).max(600),
  difficulty: DifficultySchema,
  chunkIndex: z.number().int().min(1).max(20).optional(),
  chunkId: z.string().trim().optional(),
  excerpt: z.string().trim().min(10).max(400),
});

export const GeneratedQuestionsBatchSchema = z.object({
  questions: z.array(GeneratedQuestionRawSchema).min(1).max(8),
});

export const GenerateFlashcardsRequestSchema = z.object({
  topicIds: z.array(z.string().uuid()).min(1).max(15).optional(),
  count: z.number().int().min(2).max(16).default(6),
  weakOnly: z.boolean().optional().default(true),
});

export const GeneratedFlashcardRawSchema = z.object({
  front: z.string().trim().min(8).max(360),
  back: z.string().trim().min(6).max(450),
  explanation: z.string().trim().min(8).max(500),
  difficulty: DifficultySchema,
  chunkIndex: z.number().int().min(1).max(20).optional(),
  chunkId: z.string().trim().optional(),
  excerpt: z.string().trim().min(10).max(400),
});

export const GeneratedFlashcardsBatchSchema = z.object({
  cards: z.array(GeneratedFlashcardRawSchema).min(1).max(8),
});

export const EvaluateQuizRequestSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        userAnswer: z.string().max(2000),
      })
    )
    .min(1)
    .max(30),
});

export const ShortAnswerGradeSchema = z.object({
  isCorrect: z.boolean(),
  why: z.string().trim().min(5).max(500),
  chunkIndex: z.number().int().min(1).max(20).optional(),
  chunkId: z.string().trim().optional(),
  excerpt: z.string().trim().min(5).max(300),
});

export const TopicReasonSchema = z.object({
  reason: z.string().trim().min(8).max(260),
});

export const GeneratePlanRequestSchema = z.object({
  days: z.number().int().min(1).max(60),
  hoursPerDay: z.number().min(0.5).max(16),
});

export const TogglePlanSlotSchema = z.object({
  planId: z.string().uuid(),
  slotId: z.string().min(1),
  completed: z.boolean(),
});

export const PlanSlotDescriptionSchema = z.object({
  task: z.string().trim().min(8).max(260),
  rationale: z.string().trim().min(8).max(260),
});

export const PlanSlotSchema = z.object({
  id: z.string(),
  day: z.number().int().min(1),
  topicId: z.string().uuid(),
  topicName: z.string(),
  minutes: z.number().int().min(5),
  priorityScore: z.number(),
  priorityTier: z.enum(["critical", "high", "medium", "maintenance"]),
  isRevisit: z.boolean(),
  task: z.string(),
  rationale: z.string(),
  citation: CitationSchema.nullable(),
  completed: z.boolean().default(false),
});
export type PlanSlot = z.infer<typeof PlanSlotSchema>;

export const PlanDaySchema = z.object({
  day: z.number().int().min(1),
  totalMinutes: z.number().int().min(0),
  slots: z.array(PlanSlotSchema),
});
export type PlanDay = z.infer<typeof PlanDaySchema>;

export const PlanJsonSchema = z.object({
  days: z.number().int().min(1),
  hoursPerDay: z.number().positive(),
  totalMinutes: z.number().int().min(0),
  schedule: z.array(PlanDaySchema),
});
export type RevisionPlanJson = z.infer<typeof PlanJsonSchema>;

export const PlanDiffItemSchema = z.object({
  topicId: z.string(),
  topicName: z.string(),
  previousMinutes: z.number().int(),
  newMinutes: z.number().int(),
  deltaMinutes: z.number().int(),
  direction: z.enum(["increased", "decreased", "added", "removed", "unchanged"]),
});

export const PlanDiffSchema = z.object({
  summary: z.string(),
  changes: z.array(PlanDiffItemSchema),
});
export type PlanDiffJson = z.infer<typeof PlanDiffSchema>;

export const ChatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        id: z.string().optional(),
        role: z.enum(["user", "assistant", "system"]),
        content: z.string().optional(),
        parts: z
          .array(
            z.object({
              type: z.string(),
              text: z.string().optional(),
            })
          )
          .optional(),
      })
    )
    .min(1)
    .max(40),
  topicFilter: z.string().max(120).optional(),
});

export const ProfileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  examName: z.string().trim().min(2).max(120),
  examDate: z.string().nullable().optional(),
  defaultDays: z.number().int().min(1).max(60),
  defaultHoursPerDay: z.number().min(0.5).max(16),
});
