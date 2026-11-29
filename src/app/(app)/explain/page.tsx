"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Loader2,
  MessageSquareText,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { Citation } from "@/lib/schemas";
import {
  Button,
  Card,
  CitationDrawer,
  type CitationDrawerData,
  Input,
  StatusBadge,
} from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

interface ChatMessageMetadata {
  citations?: Citation[];
  grounded?: boolean;
}

type GroundedUIMessage = UIMessage<ChatMessageMetadata>;

const SUGGESTED_PROMPTS = [
  "Explain the light-dependent reaction vs the Calvin cycle in chloroplasts.",
  "How do guard cells open and close stomata?",
  "Trace the reflex arc pathway and explain the role of a synapse.",
  "Why does muscle cramping happen during vigorous exercise?",
  "What is quantum entanglement? (test grounding gate)",
];

function ExplainTopicInner() {
  const searchParams = useSearchParams();
  const topicParam = searchParams.get("topic") ?? "";

  const [topicFilter, setTopicFilter] = useState(topicParam);
  const [availableTopics, setAvailableTopics] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [drawerCitation, setDrawerCitation] =
    useState<CitationDrawerData | null>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<GroundedUIMessage>({
        api: "/api/chat",
        body: () => ({
          topicFilter: topicFilter.trim() || undefined,
        }),
      }),
    [topicFilter]
  );

  const {
    messages,
    setMessages,
    sendMessage,
    status,
    error,
  } = useChat<GroundedUIMessage>({
    transport,
  });

  const isStreaming = status === "submitted" || status === "streaming";

  useEffect(() => {
    const loadSavedMessages = async () => {
      setLoadingHistory(true);
      try {
        const res = await fetch("/api/chat");
        const json = await res.json();
        if (res.ok && Array.isArray(json.messages)) {
          const hydrated: GroundedUIMessage[] = json.messages.map(
            (m: {
              id: string;
              role: "user" | "assistant";
              content: string;
              citations?: Citation[];
            }) => ({
              id: m.id,
              role: m.role,
              parts: [{ type: "text" as const, text: m.content }],
              metadata: {
                citations: m.citations ?? [],
                grounded: (m.citations?.length ?? 0) > 0,
              },
            })
          );
          setMessages(hydrated);
        }
      } finally {
        setLoadingHistory(false);
      }
    };
    loadSavedMessages();
  }, [setMessages]);

  useEffect(() => {
    fetch("/api/topic-map")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json && Array.isArray(json.topics)) {
          const leaves = json.topics
            .filter(
              (t: { id: string; parentId: string | null }) =>
                !json.topics.some((o: { parentId: string | null }) => o.parentId === t.id)
            )
            .map((t: { name: string }) => t.name);
          setAvailableTopics(leaves.slice(0, 8));
        }
      })
      .catch(() => null);
  }, []);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSend = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || isStreaming) return;
    setInputText("");
    await sendMessage({ text: clean });
  };

  const handleClearChat = async () => {
    await fetch("/api/chat", { method: "DELETE" });
    setMessages([]);
  };

  const openCitationChunk = async (c: Citation) => {
    setDrawerCitation(c);
    try {
      const res = await fetch(`/api/chunks?id=${encodeURIComponent(c.chunkId)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.chunk?.content) {
          setDrawerCitation({
            label: json.chunk.label || c.label,
            chunkId: c.chunkId,
            excerpt: c.excerpt,
            fullPassage: json.chunk.content,
          });
        }
      }
    } catch {
      // Excerpt fallback already shown
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Explain This Topic
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Strictly grounded in your uploaded materials. Off-material questions
            stop at the grounding gate without calling the LLM.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {topicFilter && (
            <StatusBadge status="teal">
              Focus: {topicFilter}
              <button
                type="button"
                onClick={() => setTopicFilter("")}
                className="ml-1 underline cursor-pointer"
              >
                clear
              </button>
            </StatusBadge>
          )}
          {messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={handleClearChat}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Clear history</span>
            </Button>
          )}
        </div>
      </div>

      {/* Dynamic Topic Focus Chips */}
      {availableTopics.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
            Topic Focus:
          </span>
          {availableTopics.map((name) => {
            const active = topicFilter === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setTopicFilter(active ? "" : name)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-teal-400"
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      {/* Suggested Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={isStreaming}
            onClick={() => handleSend(prompt)}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-teal-400 hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Messages Panel */}
      <Card className="flex flex-col min-h-[420px] max-h-[60vh] p-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loadingHistory ? (
            <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center">
              <EmptyStateIllustration variant="explain" />
              <h2 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
                Ask about any concept in your notes
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
                Every response includes clickable source passage chips. If a
                concept isn&apos;t in your uploaded material, GapFinder AI will
                refuse rather than hallucinate.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const textContent = m.parts
                .filter(
                  (p): p is { type: "text"; text: string } => p.type === "text"
                )
                .map((p) => p.text)
                .join("");

              const citations = m.metadata?.citations ?? [];
              const isNotFound =
                m.role === "assistant" &&
                textContent.toLowerCase().includes("not found in your material");

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "btn-aurora font-medium"
                        : isNotFound
                        ? "border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-primary)]"
                    }`}
                  >
                    {isNotFound && (
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Grounding Gate Triggered</span>
                      </div>
                    )}
                    {!isNotFound && m.role === "assistant" && citations.length > 0 && (
                      <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Grounded in {citations.length} passage{citations.length === 1 ? "" : "s"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(m.id, textContent)}
                          className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                    {textContent}
                  </div>

                  {!isNotFound && citations.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {citations.map((c) => (
                        <button
                          key={c.chunkId}
                          type="button"
                          onClick={() => openCitationChunk(c)}
                          className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300 cursor-pointer"
                        >
                          <BookOpen className="h-3 w-3" aria-hidden="true" />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {error && (
          <div className="mx-6 mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {error.message}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(inputText);
          }}
          className="flex items-center gap-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <label htmlFor="explain-input" className="sr-only">
            Ask a question about your uploaded materials
          </label>
          <Input
            id="explain-input"
            placeholder={
              topicFilter
                ? `Ask about ${topicFilter}...`
                : "Ask a concept question grounded in your notes..."
            }
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={isStreaming}
          />
          <Button type="submit" disabled={isStreaming || !inputText.trim()}>
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Send</span>
          </Button>
        </form>
      </Card>

      <CitationDrawer
        citation={drawerCitation}
        onClose={() => setDrawerCitation(null)}
      />
    </div>
  );
}

export default function ExplainTopicPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
          <MessageSquareText className="mx-auto h-6 w-6 text-teal-600" />
        </div>
      }
    >
      <ExplainTopicInner />
    </Suspense>
  );
}
