"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  CalendarClock,
  ClipboardCheck,
  GitBranch,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Settings,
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
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Gap Report", icon: Activity },
  { href: "/upload", label: "Upload Materials", icon: Upload },
  { href: "/topics", label: "Topic Map", icon: GitBranch },
  { href: "/quiz", label: "Diagnostic Quiz", icon: ClipboardCheck },
  { href: "/plan", label: "Revision Plan", icon: CalendarClock },
  { href: "/explain", label: "Explain Topic", icon: MessageSquareText },
  { href: "/progress", label: "Progress", icon: TrendingUp },
  { href: "/how-it-works", label: "How It Works", icon: Workflow },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  displayName,
  examName,
  initialTheme,
  children,
}: {
  displayName: string;
  examName: string;
  initialTheme: "light" | "dark" | "system";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark" | "system">(initialTheme);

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
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between px-4 py-5">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-bold tracking-tight text-[var(--text-primary)]">
                GapFinder AI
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
                      "flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="rounded-xl bg-[var(--bg-muted)] px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {displayName}
          </p>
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
            <Sun className="h-3.5 w-3.5 hidden dark:block" aria-hidden="true" />
            <Moon className="h-3.5 w-3.5 block dark:hidden" aria-hidden="true" />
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
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
            <Stethoscope className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold text-[var(--text-primary)]">
            GapFinder AI
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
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
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-transform duration-200 lg:static lg:translate-x-0",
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
