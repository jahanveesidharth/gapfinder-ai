import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { SAMPLE_CLASS10_BIOLOGY_MATERIALS } from "@/lib/sample-data/class10-biology";
import {
  chunkMaterialText,
  sanitizeMaterialText,
} from "@/server/retrieval/chunker";

export const maxDuration = 30;

export async function POST() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { supabase, user } = auth;

  const { data: existing } = await supabase
    .from("materials")
    .select("title")
    .eq("user_id", user.id);

  const existingTitles = new Set((existing ?? []).map((m) => m.title));
  const toInsert = SAMPLE_CLASS10_BIOLOGY_MATERIALS.filter(
    (item) => !existingTitles.has(item.title)
  );

  if (toInsert.length === 0) {
    return NextResponse.json({
      alreadyLoaded: true,
      insertedMaterials: 0,
      insertedChunks: 0,
      message: "Class 10 Biology sample materials are already loaded.",
    });
  }

  let insertedChunks = 0;

  for (const item of toInsert) {
    const cleanText = sanitizeMaterialText(item.rawText);
    const { data: material, error: matErr } = await supabase
      .from("materials")
      .insert({
        user_id: user.id,
        type: item.type,
        title: item.title,
        raw_text: cleanText,
      })
      .select("id")
      .single();

    if (matErr || !material) {
      return NextResponse.json(
        { error: matErr?.message ?? "Failed to insert sample material." },
        { status: 500 }
      );
    }

    const chunks = chunkMaterialText({
      materialTitle: item.title,
      rawText: cleanText,
    });

    if (chunks.length > 0) {
      const { error: chunkErr } = await supabase.from("chunks").insert(
        chunks.map((c) => ({
          user_id: user.id,
          material_id: material.id,
          section_label: c.sectionLabel,
          page: c.page,
          content: c.content,
          idx: c.idx,
        }))
      );
      if (chunkErr) {
        return NextResponse.json({ error: chunkErr.message }, { status: 500 });
      }
      insertedChunks += chunks.length;
    }
  }

  return NextResponse.json(
    {
      alreadyLoaded: false,
      insertedMaterials: toInsert.length,
      insertedChunks,
      message: `Loaded ${toInsert.length} Class 10 Biology materials and indexed ${insertedChunks} chunks.`,
    },
    { status: 201 }
  );
}
