"use client";

import React, { useEffect, useRef } from "react";
import { X, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xs transition-colors",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-teal-600 text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 shadow-xs",
    secondary:
      "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]",
    ghost:
      "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
    danger:
      "bg-red-600 text-white hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400",
  };

  const sizes: Record<ButtonSize, string> = {
    sm: "min-h-9 px-3 py-1.5 text-xs rounded-xl",
    md: "min-h-10 px-4 py-2 text-sm rounded-xl",
    lg: "min-h-11 px-5 py-2.5 text-sm rounded-xl",
  };

  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function StatusBadge({
  status,
  className,
  children,
}: {
  status: "weak" | "medium" | "strong" | "neutral" | "teal";
  className?: string;
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    weak: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900",
    medium:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
    strong:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
    teal: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900",
    neutral:
      "bg-[var(--bg-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        styles[status],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-slate-400 dark:placeholder:text-slate-500",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-slate-400 dark:placeholder:text-slate-500",
        className
      )}
      {...props}
    />
  );
}

export interface CitationDrawerData {
  label: string;
  chunkId: string;
  excerpt: string;
  fullPassage?: string;
}

/**
 * Accessible native <dialog> side drawer displaying the exact source passage for a citation.
 */
export function CitationDrawer({
  citation,
  onClose,
}: {
  citation: CitationDrawerData | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (citation && !dialog.open) {
      dialog.showModal();
    } else if (!citation && dialog.open) {
      dialog.close();
    }
  }, [citation]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="citation-drawer-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className="ml-auto mr-0 my-0 h-dvh max-h-dvh w-full max-w-lg border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0 text-[var(--text-primary)] shadow-2xl"
    >
      {citation && (
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                Verified Source Passage
              </p>
              <h1
                id="citation-drawer-title"
                className="mt-1 text-base font-semibold text-[var(--text-primary)]"
              >
                {citation.label}
              </h1>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close source passage drawer"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900 dark:bg-teal-950/30">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-300">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cited Excerpt</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-primary)]">
                &ldquo;{citation.excerpt}&rdquo;
              </p>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Full Indexed Chunk
              </h2>
              <div className="mt-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-4 text-sm leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
                {citation.fullPassage || citation.excerpt}
              </div>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                Chunk ID: <code className="font-mono">{citation.chunkId}</code>
              </p>
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] px-6 py-4 flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
