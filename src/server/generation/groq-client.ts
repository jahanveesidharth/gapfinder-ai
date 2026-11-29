import { createGroq } from "@ai-sdk/groq";
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateText,
  Output,
  streamText,
  toUIMessageStream,
  type ModelMessage,
} from "ai";
import { z } from "zod";
import type { Citation } from "@/lib/schemas";

export function isAiMockEnabled(): boolean {
  return process.env.AI_MOCK === "true";
}

export function toAiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const lower = raw.toLowerCase();
  if (lower.includes("missing groq_api_key")) {
    return "AI service is not configured (missing GROQ_API_KEY).";
  }
  if (lower.includes("401") || lower.includes("invalid api key") || lower.includes("unauthorized")) {
    return "AI provider authentication failed. Check your GROQ_API_KEY.";
  }
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return "AI provider rate limit reached. Please wait a moment and try again.";
  }
  if (lower.includes("model_not_found") || lower.includes("does not exist")) {
    return "Configured Groq model is unavailable. Check GROQ_MODEL_QUALITY / GROQ_MODEL_FAST.";
  }
  return "AI generation failed (Groq service unavailable). Please try again shortly.";
}

export function getGroqModels() {
  return {
    quality: process.env.GROQ_MODEL_QUALITY || "openai/gpt-oss-120b",
    fast: process.env.GROQ_MODEL_FAST || "openai/gpt-oss-20b",
  };
}

export function getCandidateGroqModels(): string[] {
  const { quality, fast } = getGroqModels();
  return Array.from(
    new Set([
      quality,
      fast,
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "qwen/qwen3.8-27b",
    ])
  ).filter(Boolean);
}

function getGroqProvider() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY environment variable.");
  }
  return createGroq({ apiKey });
}

function isRetryableGroqError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const msg = String((err as { message?: unknown }).message ?? "").toLowerCase();
  const status = (err as { statusCode?: number; status?: number }).statusCode ??
    (err as { status?: number }).status;
  if (status === 429 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return (
    msg.includes("rate limit") ||
    msg.includes("429") ||
    msg.includes("too many requests") ||
    msg.includes("temporarily unavailable") ||
    msg.includes("timeout") ||
    msg.includes("overloaded")
  );
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1]!.trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Model response did not contain a JSON object.");
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export interface GenerateValidatedOptions<T extends z.ZodTypeAny> {
  schema: T;
  schemaName: string;
  system: string;
  prompt: string;
  temperature?: number;
  mockResult: () => z.infer<T>;
}

/**
 * Reliable structured generation:
 * - Supports AI_MOCK=true for deterministic local dev without Groq keys
 * - Exponential backoff on Groq rate limits
 * - Automatically cascades across configured & active Groq models (e.g. openai/gpt-oss-120b -> openai/gpt-oss-20b -> qwen/qwen3.8-27b)
 * - Validates output with Zod and runs 1 automatic repair retry on schema failure
 */
export async function generateValidatedObject<T extends z.ZodTypeAny>(
  options: GenerateValidatedOptions<T>
): Promise<z.infer<T>> {
  if (isAiMockEnabled()) {
    return options.schema.parse(options.mockResult());
  }

  const groq = getGroqProvider();
  const candidates = getCandidateGroqModels();
  const temperature = options.temperature ?? 0.2;

  const isModelNotFound = (err: unknown) => {
    const msg = String((err as { message?: unknown })?.message ?? "").toLowerCase();
    return msg.includes("does not exist") || msg.includes("model_not_found");
  };

  const attemptModel = async (
    modelId: string,
    useJsonPromptFallback: boolean
  ): Promise<z.infer<T>> => {
    let lastError: unknown;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (!useJsonPromptFallback) {
          const res = await generateText({
            model: groq(modelId),
            output: Output.object({
              schema: options.schema,
              name: options.schemaName,
            }),
            system: options.system,
            prompt: options.prompt,
            temperature,
          });
          return options.schema.parse(res.output);
        }

        // Fallback path using plain JSON prompt
        const jsonInstruction = `${options.prompt}\n\nRespond ONLY with valid JSON matching the requested fields. Do not include markdown prose outside JSON.`;
        const res = await generateText({
          model: groq(modelId),
          system: options.system,
          prompt: jsonInstruction,
          temperature,
        });
        const parsedJson = extractJsonObject(res.text);
        return options.schema.parse(parsedJson);
      } catch (err) {
        lastError = err;
        if (isModelNotFound(err)) {
          throw err;
        }
        if (isRetryableGroqError(err) && attempt < 2) {
          const backoffMs = 450 * Math.pow(2, attempt) + Math.floor(Math.random() * 200);
          await sleep(backoffMs);
          continue;
        }
        break;
      }
    }

    // One automatic repair retry if validation or JSON extraction failed
    const repairPrompt = [
      options.prompt,
      "",
      `Previous attempt failed validation with error: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`,
      "Fix the structure and return strictly valid JSON that conforms to every schema constraint.",
    ].join("\n");

    if (!useJsonPromptFallback) {
      const repaired = await generateText({
        model: groq(modelId),
        output: Output.object({
          schema: options.schema,
          name: options.schemaName,
        }),
        system: options.system,
        prompt: repairPrompt,
        temperature: 0.1,
      });
      return options.schema.parse(repaired.output);
    }

    const repairedText = await generateText({
      model: groq(modelId),
      system: options.system,
      prompt: `${repairPrompt}\n\nRespond ONLY with valid JSON.`,
      temperature: 0.1,
    });
    return options.schema.parse(extractJsonObject(repairedText.text));
  };

  let firstErr: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const modelId = candidates[i]!;
    // Try structured Output.object first, then plain JSON prompt fallback on the same model
    for (const useJsonFallback of [false, true]) {
      try {
        return await attemptModel(modelId, useJsonFallback);
      } catch (err) {
        if (!firstErr) firstErr = err;
        if (isModelNotFound(err)) break;
      }
    }
  }
  throw firstErr;
}

/**
 * Streams a grounded assistant response as a Vercel AI SDK UIMessageStream Response,
 * attaching verified citations in message metadata and persisting final text via onFinishText.
 */
export async function streamGroundedChatResponse(params: {
  system: string;
  messages: ModelMessage[];
  citations: Citation[];
  mockText: string;
  onFinishText?: (finalText: string) => Promise<void>;
}): Promise<Response> {
  if (isAiMockEnabled()) {
    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
        const textId = "mock-text-1";
        writer.write({ type: "start", messageMetadata: { citations: params.citations, grounded: true } });
        writer.write({ type: "text-start", id: textId });
        const words = params.mockText.split(" ");
        for (let i = 0; i < words.length; i += 6) {
          const slice = words.slice(i, i + 6).join(" ") + (i + 6 < words.length ? " " : "");
          writer.write({ type: "text-delta", id: textId, delta: slice });
        }
        writer.write({ type: "text-end", id: textId });
        writer.write({
          type: "finish",
          finishReason: "stop",
          messageMetadata: { citations: params.citations, grounded: true },
        });
        if (params.onFinishText) {
          await params.onFinishText(params.mockText);
        }
      },
    });
    return createUIMessageStreamResponse({ stream });
  }

  const groq = getGroqProvider();
  const candidates = getCandidateGroqModels();

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      let lastErrorText = "AI generation failed (Groq service unavailable). Please try again shortly.";

      for (const modelId of candidates) {
        let emittedText = false;
        let erroredBeforeText = false;
        let collectedText = "";

        const result = streamText({
          model: groq(modelId),
          system: params.system,
          messages: params.messages,
          temperature: 0.2,
          maxRetries: 1,
        });

        const candidateUiStream = toUIMessageStream({
          stream: result.stream,
          onError: (err) => {
            lastErrorText = toAiErrorMessage(err);
            return lastErrorText;
          },
          messageMetadata: ({ part }) => {
            if (part.type === "start" || part.type === "finish") {
              return {
                citations: params.citations,
                grounded: true,
              };
            }
            return undefined;
          },
        });

        const reader = candidateUiStream.getReader();
        const bufferedPreText: Parameters<typeof writer.write>[0][] = [];

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          if (value.type === "error" && !emittedText) {
            erroredBeforeText = true;
            break;
          }

          if (value.type === "text-delta") {
            if (!emittedText) {
              emittedText = true;
              for (const b of bufferedPreText) {
                writer.write(b);
              }
              bufferedPreText.length = 0;
            }
            collectedText += value.delta;
            writer.write(value);
          } else if (!emittedText) {
            bufferedPreText.push(value);
          } else {
            writer.write(value);
          }
        }

        if (emittedText) {
          if (params.onFinishText && collectedText.trim()) {
            await params.onFinishText(collectedText);
          }
          return;
        }

        if (!erroredBeforeText) {
          for (const b of bufferedPreText) {
            writer.write(b);
          }
          return;
        }
      }

      writer.write({ type: "start", messageMetadata: { citations: [], grounded: false } });
      writer.write({ type: "error", errorText: lastErrorText });
    },
  });

  return createUIMessageStreamResponse({ stream });
}

export function createStaticNotFoundStreamResponse(message: string): Response {
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const textId = "not-found-1";
      writer.write({
        type: "start",
        messageMetadata: { citations: [], grounded: false },
      });
      writer.write({ type: "text-start", id: textId });
      writer.write({ type: "text-delta", id: textId, delta: message });
      writer.write({ type: "text-end", id: textId });
      writer.write({
        type: "finish",
        finishReason: "stop",
        messageMetadata: { citations: [], grounded: false },
      });
    },
  });
  return createUIMessageStreamResponse({ stream });
}
