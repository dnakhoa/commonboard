// What a tool is: a name, words for the agent, the input it takes and what it does. The same
// tools are served on this computer (cli.ts) and by the app (src/app/api/mcp).

import { type CallToolResult, CLIENT_INFO_META_KEY, type McpServer } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { isRefusal } from "@/lib/supabase/refusal";
import { appNameIn } from "./app-name";
import type { AgentContext } from "./context";

export type Tool = {
  name: string;
  title: string;
  description: string;
  /** Whether it only reads. A server started read-only offers these and nothing else. */
  reads: boolean;
  /** Whether calling it twice with the same input leaves the same thing as calling it once. */
  repeatable: boolean;
  register(server: McpServer, context: AgentContext): void;
};

type ToolSpec<Input extends z.ZodObject> = {
  name: string;
  title: string;
  description: string;
  input: Input;
  reads?: boolean;
  repeatable?: boolean;
  /** Does it, and returns what the agent is told, sent as JSON with the empty parts left out. */
  run(context: AgentContext, input: z.output<Input>): Promise<unknown>;
};

export function tool<Input extends z.ZodObject>(spec: ToolSpec<Input>): Tool {
  const reads = spec.reads ?? false;
  const repeatable = spec.repeatable ?? reads;
  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    reads,
    repeatable,
    register(server, context) {
      server.registerTool(
        spec.name,
        {
          title: spec.title,
          description: spec.description,
          // Every tool's own schema, seen as any object schema: the generic one is not resolved here.
          inputSchema: spec.input as z.ZodObject,
          annotations: {
            title: spec.title,
            readOnlyHint: reads,
            // Nothing here deletes: cards are archived, moves can be undone.
            destructiveHint: false,
            idempotentHint: repeatable,
            // It works on CommonBoard only, never the wider web.
            openWorldHint: false,
          },
        },
        async (input, { mcpReq }): Promise<CallToolResult> => {
          // From MCP's 2026-07-28 version an app says its name with every request; before it, once as it connects.
          const envelope: Record<string, unknown> = { ...mcpReq.envelope };
          context.hearAppName(appNameIn(envelope[CLIENT_INFO_META_KEY] ?? server.server.getClientVersion()));
          try {
            await context.requireSignIn();
            return say(await spec.run(context, input as unknown as z.output<Input>));
          } catch (error) {
            return sayFailed(spec.name, error);
          }
        },
      );
    },
  };
}

function say(result: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(withoutEmpty(result)) }] };
}

/** A refusal's own words, which say what to do differently; anything else is logged and plain. */
function sayFailed(name: string, error: unknown): CallToolResult {
  if (isRefusal(error)) return { isError: true, content: [{ type: "text", text: error.message }] };
  // To stderr: on stdio, stdout carries the protocol.
  console.error(`tool ${name} failed`, error);
  return {
    isError: true,
    content: [{ type: "text", text: "CommonBoard couldn't do that just now. Nothing was confirmed: check before trying again." }],
  };
}

/** `value` without its nulls, undefineds, and empty strings, lists and objects: they only cost the agent reading. */
export function withoutEmpty(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutEmpty);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .map(([key, each]) => [key, withoutEmpty(each)] as const)
      .filter(([, each]) => !isEmpty(each)),
  );
}

function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  return typeof value === "object" && Object.keys(value).length === 0;
}
