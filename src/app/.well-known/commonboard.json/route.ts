import { connection } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";
import type { SiteCard } from "@/mcp/site";

// Lets the command-line sign-in work with any CommonBoard site from its address alone.
export async function GET(): Promise<Response> {
  // Read the site's settings when asked, not when it is built.
  await connection();
  const { url, publishableKey } = supabaseEnv();
  const card: SiteCard = { name: "CommonBoard", supabase_url: url, publishable_key: publishableKey };
  return Response.json(card);
}
