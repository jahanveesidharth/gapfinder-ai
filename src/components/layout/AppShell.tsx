"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  CalendarClock,
  ClipboardCheck,
  GitBranch,
  Layers,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Settings,
  Sparkles,
  Stethoscope,
  Sun,
  TrendingUp,
  Upload,
  Workflow,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Gap Report", icon: Activity },
  { href: "/upload", label: "Upload Materials", icon: Upload },
  { href: "/topics", label: "Topic Map", icon: GitBranch },
  { href: "/quiz", label: "Diagnostic Quiz", icon: ClipboardCheck },
  { href: "/flashcards", label: "Flashcards", icon: Layers, badge: "New" },
  { href: "/plan", label: "Revision Plan", icon: CalendarClock },
  { href: "/explain", label: "Explain Topic", icon: MessageSquareText },
  { href: "/progress", label: "Progress", icon: TrendingUp },
  { href: "/how-it-works", label: "How It Works", icon: Workflow },
  { href: "/settings", label: "Settings", icon: Settings },
];

function computeDaysLeft(examDate: string | null | undefined): number | null {
  if (!examDate) return null;
  const target = new Date(examDate);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const diffDays = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 ? diffDays : null;
}

export function AppShell({
  displayName,
  examName,
  examDate,
  supabaseUrl,
  supabaseAnonKey,
  initialTheme,
  children,
}: {
  displayName: string;
  examName: string;
  examDate?: string | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  initialTheme: "light" | "dark" | "system";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark" | "system">(initialTheme);
  const daysLeft = computeDaysLeft(examDate);

  const toggleTheme = () => {
    const root = document.documentElement;
    const isCurrentlyDark =
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    const nextTheme = isCurrentlyDark ? "light" : "dark";
    root.classList.remove("light", "dark");
    root.classList.add(nextTheme);
    document.cookie = `gapfinder_theme=${nextTheme}; path=/; max-age=31536000; SameSite=Lax`;
    setTheme(nextTheme);
  };

  const handleSignOut = async () => {
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      await supabase.auth.signOut();
    } catch {
      // Ignore if client config missing
    }
    router.push("/login");
    router.refresh();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between px-4 py-5">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="btn-aurora flex h-9 w-9 items-center justify-center rounded-xl shadow-xs">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-[var(--text-primary)]">
                GapFinder AI
                <Sparkles className="h-3.5 w-3.5 text-teal-500" aria-hidden="true" />
              </span>
              <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                Study Diagnostics
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary">
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-teal-500/12 text-teal-700 ring-1 ring-teal-500/30 dark:bg-teal-400/12 dark:text-teal-300 dark:ring-teal-400/30"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && (
                      <span className="rounded-full bg-teal-600/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/75 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {displayName}
            </p>
            {daysLeft !== null && (
              <span className="shrink-0 rounded-full bg-teal-600/15 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                {daysLeft}d left
              </span>
            )}
          </div>
          <p className="truncate text-xs text-[var(--text-secondary)]">
            {examName}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light or dark mode"
            className="flex min-h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Sun className="h-3.5 w-3.5 hidden dark:block text-amber-300" aria-hidden="true" />
            <Moon className="h-3.5 w-3.5 block dark:hidden text-slate-600" aria-hidden="true" />
            <span>Theme</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex min-h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-3 backdrop-blur-md lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="btn-aurora flex h-8 w-8 items-center justify-center rounded-xl">
            <Stethoscope className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold text-[var(--text-primary)]">
            GapFinder AI
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="max-w-[120px] truncate text-xs font-medium text-[var(--text-secondary)]">
            {displayName}
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md transition-transform duration-200 lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {sidebarContent}
      </aside>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 px-4 py-6 sm:px-8 lg:px-10 lg:py-8 max-w-6xl w-full mx-auto"
      >
        {children}
      </main>
    </div>
  );
}
