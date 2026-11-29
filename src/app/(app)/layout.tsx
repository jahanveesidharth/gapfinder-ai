import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey || !url.startsWith("http")) {
    redirect("/login");
  }

  let user = null;
  let profile: {
    display_name?: string | null;
    exam_name?: string | null;
    exam_date?: string | null;
  } | null = null;

  try {
    const supabase = await createClient();
    const res = await supabase.auth.getUser();
    user = res.data.user;

    if (user) {
      const profileRes = await supabase
        .from("profiles")
        .select("display_name, exam_name, exam_date")
        .eq("id", user.id)
        .single();
      profile = profileRes.data;
    }
  } catch {
    redirect("/login");
  }

  if (!user) {
    redirect("/login");
  }

  const cookieStore = await cookies();
  const themeCookie = cookieStore.get("gapfinder_theme")?.value;
  const initialTheme =
    themeCookie === "dark"
      ? "dark"
      : themeCookie === "light"
      ? "light"
      : "system";

  const displayName =
    profile?.display_name || user.email?.split("@")[0] || "Student";
  const examName = profile?.exam_name || "Class 10 Biology";
  const examDate = profile?.exam_date ?? null;

  return (
    <AppShell
      displayName={displayName}
      examName={examName}
      examDate={examDate}
      supabaseUrl={url}
      supabaseAnonKey={anonKey}
      initialTheme={initialTheme}
    >
      {children}
    </AppShell>
  );
}
