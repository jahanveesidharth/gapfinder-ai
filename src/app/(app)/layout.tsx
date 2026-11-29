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
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, exam_name, exam_date")
    .eq("id", user.id)
    .single();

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
      initialTheme={initialTheme}
    >
      {children}
    </AppShell>
  );
}
