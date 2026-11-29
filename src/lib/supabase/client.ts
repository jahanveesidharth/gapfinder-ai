"use client";

import { createBrowserClient } from "@supabase/ssr";

export function createClient(urlOverride?: string, anonKeyOverride?: string) {
  const url = (urlOverride || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const anonKey = (anonKeyOverride || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY"
    );
  }

  return createBrowserClient(url, anonKey);
}
