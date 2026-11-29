import { NextResponse } from "next/server";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const groqKey = process.env.GROQ_API_KEY?.trim() ?? "";

  return NextResponse.json({
    ok: true,
    env: {
      supabaseUrlValid: supabaseUrl.startsWith("https://") || supabaseUrl.startsWith("http://"),
      supabaseAnonSet: supabaseAnon.length > 10,
      groqConfigured: groqKey.length > 10,
      aiMock: process.env.AI_MOCK === "true",
    },
  });
}
