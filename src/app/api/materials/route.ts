import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth";
import { CreateMaterialRequestSchema } from "@/lib/schemas";
import {
  chunkMaterialText,
  sanitizeMaterialText,
} from "@/server/retrieval/chunker";

export const maxDuration = 30;

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { searchParams } = new URL(request.url);
  const chunksOf = searchParams.get("chunksOf");

  if (chunksOf) {
    if (!z.string().uuid().safeParse(chunksOf).success) {
      return NextResponse.json({ error: "Invalid material id." }, { status: 400 });
    }
    const { data: matChunks, error: chunkErr } = await supabase
      .from("chunks")
      .select("id, section_label, page, content, idx")
      .eq("user_id", user.id)
      .eq("material_id", chunksOf)
      .order("idx", { ascending: true })
      .limit(80);

    if (chunkErr) {
      return NextResponse.json({ error: chunkErr.message }, { status: 500 });
    }

    return NextResponse.json({
      chunks: (matChunks ?? []).map((c) => ({
        id: c.id,
        sectionLabel: c.section_label,
        page: c.page,
        content: c.content,
        idx: c.idx,
      })),
    });
  }

  const [{ data: materials, error: matErr }, { data: chunks }] =
    await Promise.all([
      supabase
        .from("materials")
        .select("id, type, title, created_at, raw_text")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("chunks")
        .select("id, material_id")
        .eq("user_id", user.id),
    ]);

  if (matErr) {
    return NextResponse.json({ error: matErr.message }, { status: 500 });
  }

  const chunkCountByMaterial = new Map<string, number>();
  for (const c of chunks ?? []) {
    chunkCountByMaterial.set(
      c.material_id,
      (chunkCountByMaterial.get(c.material_id) ?? 0) + 1
    );
  }

  const formatted = (materials ?? []).map((m) => ({
    id: m.id,
    type: m.type,
    title: m.title,
    createdAt: m.created_at,
    charCount: m.raw_text.length,
    chunkCount: chunkCountByMaterial.get(m.id) ?? 0,
  }));

  return NextResponse.json({ materials: formatted });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CreateMaterialRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const cleanText = sanitizeMaterialText(parsed.data.rawText);
  if (cleanText.length < 40) {
    return NextResponse.json(
      { error: "Material text is too short after sanitization." },
      { status: 400 }
    );
  }

  // Insert material
  const { data: material, error: insertMatErr } = await supabase
    .from("materials")
    .insert({
      user_id: user.id,
      type: parsed.data.type,
      title: parsed.data.title,
      raw_text: cleanText,
    })
    .select("id, type, title, created_at")
    .single();

  if (insertMatErr || !material) {
    return NextResponse.json(
      { error: insertMatErr?.message ?? "Failed to save material." },
      { status: 500 }
    );
  }

  // Pure retrieval chunking (NO LLM calls)
  const rawChunks = chunkMaterialText({
    materialTitle: parsed.data.title,
    rawText: cleanText,
  });

  if (rawChunks.length > 0) {
    const { error: chunkErr } = await supabase.from("chunks").insert(
      rawChunks.map((c) => ({
        user_id: user.id,
        material_id: material.id,
        section_label: c.sectionLabel,
        page: c.page,
        content: c.content,
        idx: c.idx,
      }))
    );

    if (chunkErr) {
      return NextResponse.json(
        { error: `Saved material but chunk indexing failed: ${chunkErr.message}` },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(
    {
      material: {
        id: material.id,
        type: material.type,
        title: material.title,
        createdAt: material.created_at,
        charCount: cleanText.length,
        chunkCount: rawChunks.length,
      },
    },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Missing material id." }, { status: 400 });
  }

  const { error } = await supabase
    .from("materials")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
