import { supabaseEnv } from "@/lib/supabase/env";
import { protectedResource, siteOrigin } from "@/mcp/site";

// Where an agent looks first: which service gives out tokens for this site's MCP server. Agents
// ask with or without the server's own path on the end.
export function GET(request: Request): Response {
  return Response.json(protectedResource(siteOrigin(request), supabaseEnv().url), {
    headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" },
  });
}
