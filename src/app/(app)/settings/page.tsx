"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Save } from "lucide-react";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";

export default function SettingsPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [examName, setExamName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [defaultDays, setDefaultDays] = useState(7);
  const [defaultHoursPerDay, setDefaultHoursPerDay] = useState(2);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("student");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/profile");
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load profile.");
        const p = json.profile;
        setDisplayName(p.displayName ?? "");
        setExamName(p.examName ?? "");
        setExamDate(p.examDate ?? "");
        setDefaultDays(p.defaultDays ?? 7);
        setDefaultHoursPerDay(p.defaultHoursPerDay ?? 2);
        setEmail(p.email ?? "");
        setRole(p.role ?? "student");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load profile.");
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          examName,
          examDate: examDate || null,
          defaultDays,
          defaultHoursPerDay,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings.");
      setSavedMsg("Profile settings saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Settings
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Customize your student profile, target exam, and default revision
            budget.
          </p>
        </div>
        <StatusBadge status="teal">Role: {role}</StatusBadge>
      </div>

      {loading ? (
        <Card className="py-10 text-center text-sm text-[var(--text-secondary)]">
          Loading profile...
        </Card>
      ) : (
        <Card>
          <form onSubmit={handleSave} className="space-y-5">
            <div>
              <label
                htmlFor="settings-email"
                className="block text-sm font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Account email
              </label>
              <Input id="settings-email" value={email} disabled />
            </div>

            <div>
              <label
                htmlFor="settings-display-name"
                className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
              >
                Display name (shown in sidebar)
              </label>
              <Input
                id="settings-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                minLength={2}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-exam-name"
                  className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                >
                  Target exam
                </label>
                <Input
                  id="settings-exam-name"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="settings-exam-date"
                  className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                >
                  Exam date (optional)
                </label>
                <Input
                  id="settings-exam-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-days"
                  className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                >
                  Default plan days
                </label>
                <Input
                  id="settings-days"
                  type="number"
                  min={1}
                  max={60}
                  value={defaultDays}
                  onChange={(e) =>
                    setDefaultDays(Math.max(1, Number(e.target.value)))
                  }
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="settings-hours"
                  className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                >
                  Default hours per day
                </label>
                <Input
                  id="settings-hours"
                  type="number"
                  min={0.5}
                  max={16}
                  step={0.5}
                  value={defaultHoursPerDay}
                  onChange={(e) =>
                    setDefaultHoursPerDay(Math.max(0.5, Number(e.target.value)))
                  }
                  required
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {savedMsg && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{savedMsg}</span>
              </div>
            )}

            <div className="pt-2">
              <Button type="submit" size="lg" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Save settings</span>
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
