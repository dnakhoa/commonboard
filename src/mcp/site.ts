// What a CommonBoard site says about itself to agents, all of it public: where to sign in, and
// the Supabase project behind it. The publishable key is public by design; it opens nothing
// without a person signed in.

import { getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/server";

export const MCP_PATH = "/api/mcp";

/** The site's own origin as the caller reached it, behind a host that ends TLS in front of the app. */
export function siteOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${protocol}://${host}`;
}

/** Where the document below is, for the challenge a request without a token gets. */
export function resourceMetadataUrl(origin: string): string {
  return getOAuthProtectedResourceMetadataUrl(new URL(MCP_PATH, origin));
}

/** RFC 9728: tells an agent that Supabase Auth is where it gets a token for this server. */
export function protectedResource(origin: string, supabaseUrl: string) {
  return {
    resource: `${origin}${MCP_PATH}`,
    authorization_servers: [`${supabaseUrl.replace(/\/+$/, "")}/auth/v1`],
    bearer_methods_supported: ["header"],
    resource_name: "CommonBoard",
  };
}

/** What the command-line sign-in needs to know about a site, at /.well-known/commonboard.json. */
export type SiteCard = { name: "CommonBoard"; supabase_url: string; publishable_key: string };
