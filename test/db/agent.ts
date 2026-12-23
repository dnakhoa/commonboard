// Connects an agent to CommonBoard's MCP server the way a real one connects, for the database
// tests: the official client, speaking the protocol, as one seeded person.

import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { AgentContext } from "@/mcp/context";
import { createAgentServer } from "@/mcp/server";
import { allowedAppDb } from "./allowed-app";
import type { Person } from "./harness";

export const SITE = "https://commonboard.example";

export type Agent = {
  client: Client;
  /** Calls a tool and returns what it answered. Throws a refusal's words. */
  call(name: string, input?: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Calls a tool that should be refused, and returns the words. Throws when it went through. */
  refused(name: string, input?: Record<string, unknown>): Promise<string>;
};

/** An agent talking through `client`, already connected. */
export function agentOver(client: Client): Agent {
  const ask = async (name: string, input: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: input });
    const [content] = result.content;
    if (content?.type !== "text") throw new Error(`${name} answered without text.`);
    return { failed: result.isError === true, text: content.text };
  };
  return {
    client,
    async call(name, input) {
      const { failed, text } = await ask(name, input);
      if (failed) throw new Error(text);
      return JSON.parse(text) as Record<string, unknown>;
    },
    async refused(name, input) {
      const { failed, text } = await ask(name, input);
      if (!failed) throw new Error(`${name} went through: ${text}`);
      return text;
    },
  };
}

/** An agent working as `person`, in this process, with the token an app they allowed is given. */
export async function agentFor(person: Person, options: { readOnly?: boolean } = {}): Promise<Agent> {
  const server = createAgentServer(new AgentContext(await allowedAppDb(person), SITE), options);
  const [mine, theirs] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-agent", version: "1.0.0" });
  await Promise.all([server.connect(theirs), client.connect(mine)]);
  return agentOver(client);
}
