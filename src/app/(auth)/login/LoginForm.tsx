"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, KeyRound, Loader2, Stethoscope, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, Input } from "@/components/ui/primitives";
import { LoginHeroIllustration } from "@/components/illustrations/Illustrations";

export function LoginForm({
  supabaseUrl,
  supabaseAnonKey,
}: {
  supabaseUrl: string;
  supabaseAnonKey: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const envConfigured = Boolean(supabaseUrl && supabaseAnonKey);

  const fillDemoCredentials = () => {
    setMode("login");
    setEmail("demo@gapfinder.ai");
    setPassword("Demo@1234");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setStatusMessage(null);

    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);

      if (mode === "login") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) {
          setError(signInErr.message);
          return;
        }
        router.push("/");
        router.refresh();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name:
                displayName.trim() || email.trim().split("@")[0] || "Student",
            },
          },
        });
        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }
        if (data.session) {
          router.push("/upload");
          router.refresh();
        } else {
          setStatusMessage(
            "Account created! Check your email if confirmation is enabled, or sign in now."
          );
          setMode("login");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-10">
      <main className="w-full max-w-5xl grid gap-8 lg:grid-cols-2 items-center">
        {/* Clinical Intro & Illustration */}
        <section className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
            <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Diagnostic Study Engine</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Study like a doctor diagnoses: test, pinpoint gaps, prescribe a plan.
          </h1>

          <p className="text-base leading-relaxed text-[var(--text-secondary)]">
            GapFinder AI turns your syllabus, notes, and past papers into an
            exam-weighted diagnostic quiz, builds a live Gap Report, and
            allocates your revision hours where they recover the most marks.
          </p>

          <div className="pt-2">
            <LoginHeroIllustration />
          </div>
        </section>

        {/* Auth Card */}
        <Card className="p-7 sm:p-8 border-teal-500/20">
          {!envConfigured && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">Supabase environment variables not detected</p>
                <p className="mt-1">
                  Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
                  <code className="font-mono">.env.local</code> (or Vercel Project Settings → Environment Variables) and redeploy/restart.
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                {mode === "login" ? "Sign in to GapFinder AI" : "Create your account"}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {mode === "login"
                  ? "Access your diagnostic gap reports and revision plans."
                  : "Auto-confirm is enabled for instant onboarding."}
              </p>
            </div>
          </div>

          <div className="mb-5">
            <Button
              variant="secondary"
              onClick={fillDemoCredentials}
              className="w-full justify-center"
            >
              <KeyRound className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <span>Use demo credentials (demo@gapfinder.ai)</span>
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label
                  htmlFor="display-name"
                  className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                >
                  Display name
                </label>
                <Input
                  id="display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Aarav Sharma"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
              >
                Email address
              </label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
              >
                Password
              </label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                placeholder="••••••••"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300"
              >
                {statusMessage}
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={loading || !envConfigured}
              className="w-full"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : mode === "signup" ? (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              ) : null}
              <span>{mode === "login" ? "Sign in" : "Create account"}</span>
            </Button>
          </form>

          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 text-center text-sm text-[var(--text-secondary)]">
            {mode === "login" ? (
              <>
                New to GapFinder AI?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                  }}
                  className="font-semibold text-teal-600 hover:underline dark:text-teal-400 cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className="font-semibold text-teal-600 hover:underline dark:text-teal-400 cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </Card>
      </main>
    </div>
  );
}
