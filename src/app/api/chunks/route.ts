import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Missing chunk id." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("chunks")
    .select("id, section_label, page, content")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Chunk not found." }, { status: 404 });
  }

  return NextResponse.json({
    chunk: {
      id: data.id,
      label: data.section_label,
      page: data.page,
      content: data.content,
    },
  });
}
