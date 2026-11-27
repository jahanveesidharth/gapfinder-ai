import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { ProfileUpdateSchema } from "@/lib/schemas";

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const [{ data: profile, error }, { data: role }] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, display_name, exam_name, exam_date, default_days, default_hours_per_day"
      )
      .eq("id", user.id)
      .single(),
    supabase.rpc("get_user_role", { target_user_id: user.id }),
  ]);

  if (error && error.code !== "PGRST116") {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    profile: profile
      ? {
          id: profile.id,
          email: user.email ?? "",
          displayName: profile.display_name,
          examName: profile.exam_name,
          examDate: profile.exam_date,
          defaultDays: profile.default_days,
          defaultHoursPerDay: Number(profile.default_hours_per_day),
          role: role ?? "student",
        }
      : {
          id: user.id,
          email: user.email ?? "",
          displayName: user.email?.split("@")[0] ?? "Student",
          examName: "Class 10 Biology",
          examDate: null,
          defaultDays: 7,
          defaultHoursPerDay: 2,
          role: role ?? "student",
        },
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("profiles")
    .upsert({
      id: user.id,
      display_name: parsed.data.displayName,
      exam_name: parsed.data.examName,
      exam_date: parsed.data.examDate || null,
      default_days: parsed.data.defaultDays,
      default_hours_per_day: parsed.data.defaultHoursPerDay,
    })
    .select(
      "id, display_name, exam_name, exam_date, default_days, default_hours_per_day"
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update profile." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    profile: {
      id: data.id,
      email: user.email ?? "",
      displayName: data.display_name,
      examName: data.exam_name,
      examDate: data.exam_date,
      defaultDays: data.default_days,
      defaultHoursPerDay: Number(data.default_hours_per_day),
    },
  });
}
