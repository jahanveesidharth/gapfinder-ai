import { createGroq } from "@ai-sdk/groq";
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateObject,
  generateText,
  streamText,
  toUIMessageStream,
  type ModelMessage,
} from "ai";
import { z } from "zod";
import type { Citation } from "@/lib/schemas";

export function isAiMockEnabled(): boolean {
  return process.env.AI_MOCK === "true";
}

export function getGroqModels() {
  return {
    quality: process.env.GROQ_MODEL_QUALITY || "llama-3.3-70b-versatile",
    fast: process.env.GROQ_MODEL_FAST || "llama-3.1-8b-instant",
  };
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
 * - Falls back from quality model (llama-3.3-70b-versatile) to fast model (llama-3.1-8b-instant)
 * - Validates output with Zod and runs 1 automatic repair retry on schema failure
 */
export async function generateValidatedObject<T extends z.ZodTypeAny>(
  options: GenerateValidatedOptions<T>
): Promise<z.infer<T>> {
  if (isAiMockEnabled()) {
    return options.schema.parse(options.mockResult());
  }

  const groq = getGroqProvider();
  const models = getGroqModels();
  const temperature = options.temperature ?? 0.2;

  const attemptModel = async (
    modelId: string,
    useJsonPromptFallback: boolean
  ): Promise<z.infer<T>> => {
    let lastError: unknown;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (!useJsonPromptFallback) {
          const res = await generateObject({
            model: groq(modelId),
            schema: options.schema,
            schemaName: options.schemaName,
            system: options.system,
            prompt: options.prompt,
            temperature,
          });
          return options.schema.parse(res.object);
        }

        // Fallback path for models without native jsonSchema support (e.g. llama-3.1-8b-instant)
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
      try {
        const repaired = await generateObject({
          model: groq(modelId),
          schema: options.schema,
          schemaName: options.schemaName,
          system: options.system,
          prompt: repairPrompt,
          temperature: 0.1,
        });
        return options.schema.parse(repaired.object);
      } catch (repairErr) {
        throw repairErr;
      }
    }

    const repairedText = await generateText({
      model: groq(modelId),
      system: options.system,
      prompt: `${repairPrompt}\n\nRespond ONLY with valid JSON.`,
      temperature: 0.1,
    });
    return options.schema.parse(extractJsonObject(repairedText.text));
  };

  try {
    return await attemptModel(models.quality, false);
  } catch (qualityErr) {
    // Fallback to fast model using JSON prompt mode (safe for llama-3.1-8b-instant)
    try {
      return await attemptModel(models.fast, true);
    } catch {
      throw qualityErr;
    }
  }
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
  const models = getGroqModels();

  const runStreamWithModel = (modelId: string) =>
    streamText({
      model: groq(modelId),
      system: params.system,
      messages: params.messages,
      temperature: 0.2,
      maxRetries: 2,
    });

  let result;
  try {
    result = runStreamWithModel(models.quality);
  } catch {
    result = runStreamWithModel(models.fast);
  }

  const uiStream = toUIMessageStream({
    stream: result.stream,
    messageMetadata: ({ part }) => {
      if (part.type === "start" || part.type === "finish") {
        return {
          citations: params.citations,
          grounded: true,
        };
      }
      return undefined;
    },
    onFinish: async ({ responseMessage }) => {
      if (!params.onFinishText) return;
      const text = responseMessage.parts
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join("");
      if (text.trim()) {
        await params.onFinishText(text);
      }
    },
  });

  return createUIMessageStreamResponse({ stream: uiStream });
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
