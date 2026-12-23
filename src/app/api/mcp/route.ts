// The hosted MCP server: an agent connects to <site>/api/mcp, is sent to sign in and allow it,
// and then works as that person. Every request stands alone; nothing is kept between them.

import { createMcpHandler, requireBearerAuth } from "@modelcontextprotocol/server";
import { dbForToken, verifyAgentToken } from "@/mcp/agent-token";
import { AgentContext } from "@/mcp/context";
import { createAgentServer } from "@/mcp/server";
import { resourceMetadataUrl, siteOrigin } from "@/mcp/site";

const handler = createMcpHandler(({ authInfo, requestInfo }) => {
  // The gate below lets nothing through without a checked token.
  if (!authInfo || !requestInfo) throw new Error("An agent request reached the server without a token.");
  return createAgentServer(new AgentContext(dbForToken(authInfo.token), siteOrigin(requestInfo)));
});

async function serve(request: Request): Promise<Response> {
  const gate = requireBearerAuth({
    verifier: { verifyAccessToken: verifyAgentToken },
    resourceMetadataUrl: resourceMetadataUrl(siteOrigin(request)),
  });
  const passed = await gate(request);
  if (passed instanceof Response) return passed;
  return handler.fetch(request, { authInfo: passed });
}

export { serve as DELETE, serve as GET, serve as POST };
