"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { extractTextFromPdfFile } from "@/lib/pdf/extract-pdf";
import { Button, Card, Input, StatusBadge, Textarea } from "@/components/ui/primitives";
import { EmptyStateIllustration } from "@/components/illustrations/Illustrations";

type MaterialType = "syllabus" | "notes" | "past_paper";

interface MaterialItem {
  id: string;
  type: MaterialType;
  title: string;
  createdAt: string;
  charCount: number;
  chunkCount: number;
}

const ZONES: Array<{
  type: MaterialType;
  label: string;
  description: string;
  placeholderTitle: string;
  placeholderText: string;
}> = [
  {
    type: "syllabus",
    label: "Syllabus",
    description:
      "Course outline or exam blueprint used to build your topic > subtopic hierarchy.",
    placeholderTitle: "e.g. Class 10 Biology Syllabus",
    placeholderText: "Paste syllabus headings and bullet points, or drop a PDF...",
  },
  {
    type: "notes",
    label: "Notes / Chapters",
    description:
      "Textbook chapters or lecture notes indexed into cited chunks for quizzes and explanations.",
    placeholderTitle: "e.g. Chapter 1: Life Processes",
    placeholderText:
      "Paste chapter text (headings like # Chapter / ## Section improve citations), or drop a PDF...",
  },
  {
    type: "past_paper",
    label: "Past Papers",
    description:
      "Previous exam questions mapped to topics to compute objective exam weights.",
    placeholderTitle: "e.g. Board Questions 2021–2025",
    placeholderText: "Paste numbered past exam questions (1. ... 2. ...), or drop a PDF...",
  },
];

export default function UploadMaterialsPage() {
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [submittingType, setSubmittingType] = useState<MaterialType | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewMaterial, setPreviewMaterial] = useState<{
    title: string;
    chunks: Array<{ id: string; sectionLabel: string; page: number; content: string; idx: number }>;
  } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [drafts, setDrafts] = useState<
    Record<MaterialType, { title: string; rawText: string; fileInfo: string | null }>
  >({
    syllabus: { title: "", rawText: "", fileInfo: null },
    notes: { title: "", rawText: "", fileInfo: null },
    past_paper: { title: "", rawText: "", fileInfo: null },
  });

  const loadMaterials = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/materials");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load materials.");
      setMaterials(json.materials ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load materials.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/materials")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load materials.");
        return json;
      })
      .then((json) => {
        if (active) setMaterials(json.materials ?? []);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to load materials.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleFileSelect = async (type: MaterialType, file: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const baseTitle = file.name.replace(/\.[^.]+$/, "");

    try {
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        setStatusMsg(`Parsing "${file.name}" page by page in browser...`);
        const extracted = await extractTextFromPdfFile(file);
        setDrafts((prev) => ({
          ...prev,
          [type]: {
            title: prev[type].title || baseTitle,
            rawText: extracted.text,
            fileInfo: `Parsed ${extracted.pageCount} PDF page(s)`,
          },
        }));
        setStatusMsg(
          `Extracted ${extracted.pageCount} page(s) from "${file.name}". Review and click Upload & Index.`
        );
      } else {
        const text = await file.text();
        setDrafts((prev) => ({
          ...prev,
          [type]: {
            title: prev[type].title || baseTitle,
            rawText: text,
            fileInfo: `Loaded ${file.name}`,
          },
        }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to read file.");
      setStatusMsg(null);
    }
  };

  const handleUploadSubmit = async (type: MaterialType, e: React.FormEvent) => {
    e.preventDefault();
    const draft = drafts[type];
    setSubmittingType(type);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title: draft.title.trim(),
          rawText: draft.rawText,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed.");

      setDrafts((prev) => ({
        ...prev,
        [type]: { title: "", rawText: "", fileInfo: null },
      }));
      setStatusMsg(
        `Indexed "${json.material.title}" into ${json.material.chunkCount} searchable chunks.`
      );
      await loadMaterials();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to upload material.");
    } finally {
      setSubmittingType(null);
    }
  };

  const handleLoadSample = async () => {
    setSeeding(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/sample-data", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load sample material.");
      setStatusMsg(json.message);
      await loadMaterials();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load sample material.");
    } finally {
      setSeeding(false);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/materials?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Delete failed.");
      }
      await loadMaterials();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handlePreviewChunks = async (m: MaterialItem) => {
    setLoadingPreview(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/materials?chunksOf=${encodeURIComponent(m.id)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load chunks.");
      setPreviewMaterial({ title: m.title, chunks: json.chunks ?? [] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load chunks.");
    } finally {
      setLoadingPreview(false);
    }
  };

  const totalChunksCount = materials.reduce((s, m) => s + m.chunkCount, 0);
  const totalCharsCount = materials.reduce((s, m) => s + m.charCount, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Upload Study Materials
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            PDFs are parsed page-by-page locally in your browser, then chunked
            and indexed for strict citation-backed retrieval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="primary"
            onClick={handleLoadSample}
            disabled={seeding}
          >
            {seeding ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Load sample material (Class 10 Biology)</span>
          </Button>

          {materials.length > 0 && (
            <Link href="/topics">
              <Button variant="secondary">
                <span>Build Topic Map</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300"
        >
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {/* Three Material Drop Zones */}
      <div className="grid gap-6 lg:grid-cols-3">
        {ZONES.map((zone) => {
          const countForType = materials.filter((m) => m.type === zone.type).length;
          const draft = drafts[zone.type];
          const isSubmitting = submittingType === zone.type;

          return (
            <Card key={zone.type} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    {zone.label}
                  </h2>
                  <StatusBadge status={countForType > 0 ? "strong" : "neutral"}>
                    {countForType > 0 ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>{countForType} indexed</span>
                      </>
                    ) : (
                      <span>Empty</span>
                    )}
                  </StatusBadge>
                </div>

                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {zone.description}
                </p>

                {/* File drop / picker */}
                <label
                  htmlFor={`file-${zone.type}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0] ?? null;
                    handleFileSelect(zone.type, f);
                  }}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-teal-300 bg-teal-50/40 px-4 py-5 text-center transition-colors hover:bg-teal-50 dark:border-teal-800 dark:bg-teal-950/20 dark:hover:bg-teal-950/40 cursor-pointer"
                >
                  <FileUp className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    Drop PDF or .txt/.md, or click to browse
                  </span>
                  {draft.fileInfo && (
                    <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                      {draft.fileInfo}
                    </span>
                  )}
                  <input
                    id={`file-${zone.type}`}
                    type="file"
                    accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                    className="sr-only"
                    onChange={(e) =>
                      handleFileSelect(zone.type, e.target.files?.[0] ?? null)
                    }
                  />
                </label>
              </div>

              <form
                onSubmit={(e) => handleUploadSubmit(zone.type, e)}
                className="space-y-3 pt-2 border-t border-[var(--border-subtle)]"
              >
                <div>
                  <label
                    htmlFor={`title-${zone.type}`}
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Document title
                  </label>
                  <Input
                    id={`title-${zone.type}`}
                    name="title"
                    placeholder={zone.placeholderTitle}
                    value={draft.title}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [zone.type]: { ...prev[zone.type], title: e.target.value },
                      }))
                    }
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor={`text-${zone.type}`}
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Extracted or pasted text
                  </label>
                  <Textarea
                    id={`text-${zone.type}`}
                    name="rawText"
                    rows={4}
                    placeholder={zone.placeholderText}
                    value={draft.rawText}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [zone.type]: { ...prev[zone.type], rawText: e.target.value },
                      }))
                    }
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="secondary"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Upload &amp; Index {zone.label}</span>
                </Button>
              </form>
            </Card>
          );
        })}
      </div>

      {/* Indexed Materials List */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Indexed Library ({materials.length})
          </h2>
          {materials.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status="teal">{totalChunksCount} total chunks</StatusBadge>
              <StatusBadge status="neutral">
                {totalCharsCount.toLocaleString()} chars indexed
              </StatusBadge>
            </div>
          )}
        </div>

        {loading ? (
          <Card className="py-8 text-center text-sm text-[var(--text-secondary)]">
            Loading indexed materials...
          </Card>
        ) : materials.length === 0 ? (
          <Card className="py-10 text-center">
            <EmptyStateIllustration variant="upload" />
            <p className="mt-3 text-sm text-[var(--text-secondary)]">
              No materials uploaded yet. Click{" "}
              <strong>Load sample material</strong> above to seed Class 10
              Biology in one click.
            </p>
          </Card>
        ) : (
          <div className="grid gap-3">
            {materials.map((m) => (
              <Card
                key={m.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-teal-600 dark:text-teal-400">
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {m.title}
                      </h3>
                      <StatusBadge status="teal">
                        {m.type.replace("_", " ")}
                      </StatusBadge>
                      <StatusBadge status="strong">
                        {m.chunkCount} chunks
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {m.charCount.toLocaleString()} characters indexed
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePreviewChunks(m)}
                    disabled={loadingPreview}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Preview chunks</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(m.id)}
                    aria-label={`Delete ${m.title}`}
                    className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Remove</span>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {previewMaterial && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Indexed chunks for ${previewMaterial.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewMaterial(null);
          }}
        >
          <Card className="flex max-h-[82vh] w-full max-w-2xl flex-col p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                  Indexed Retrieval Chunks ({previewMaterial.chunks.length})
                </p>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  {previewMaterial.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMaterial(null)}
                aria-label="Close chunk preview"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {previewMaterial.chunks.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status="teal">{c.sectionLabel}</StatusBadge>
                    <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                      #{c.idx + 1} • p.{c.page}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
                    {c.content}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
