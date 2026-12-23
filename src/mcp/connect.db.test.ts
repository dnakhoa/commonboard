// How an agent gets in: on this computer with a saved sign-in, and to the hosted server with a
// token the person allowed. Both go the whole way, as a real agent would.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client, type ClientOptions, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterEach, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { agentOver } from "../../test/db/agent";
import { allowApp } from "../../test/db/allowed-app";
import { type Person, seedPerson } from "../../test/db/harness";
import { GET as protectedResource } from "@/app/.well-known/oauth-protected-resource/[[...path]]/route";
import { POST } from "@/app/api/mcp/route";
import { writeSession } from "./session-file";

const SITE = "https://commonboard.example";

beforeEach(() => {
  const { url, publishableKey } = inject("supabase");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", publishableKey);
});
afterEach(() => vi.unstubAllEnvs());

describe("an agent on this computer", () => {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "commonboard-"));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  /** Starts scripts/agent.mjs as an agent would, from a folder that isn't the app's. */
  async function start(session: string, args: string[] = [], options?: ClientOptions) {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [resolve("scripts/agent.mjs"), ...args],
      cwd: folder,
      env: { COMMONBOARD_SESSION: session, PATH: process.env.PATH ?? "" },
      stderr: "pipe",
    });
    let said = "";
    transport.stderr?.on("data", (chunk: Buffer) => (said += chunk.toString()));
    const client = new Client({ name: "test-agent", version: "1.0.0" }, options);
    try {
      await client.connect(transport);
    } catch (error) {
      throw new Error(`The agent didn't start: ${said || String(error)}`);
    }
    return agentOver(client);
  }

  async function savedSession(person: Person): Promise<string> {
    const { url, publishableKey } = inject("supabase");
    const { data } = await person.db.auth.getSession();
    const path = join(folder, "session.json");
    writeSession(path, { site: SITE, supabaseUrl: url, publishableKey, auth: { commonboard: JSON.stringify(data.session) } });
    return path;
  }

  it("works as the person who signed in", async () => {
    const agent = await start(await savedSession(await seedPerson("local")));
    await agent.call("create_board", { name: "Office move" });
    const { added } = await agent.call("add_card", { board: "Office move", title: "Book the movers", due: "2030-01-15" });
    expect((added as { history: string[] }).history).toEqual([
      expect.stringMatching(/Added to To do \(by test-agent\)$/),
      expect.stringMatching(/Due .* \(by test-agent\)$/),
    ]);
    expect(await agent.call("search_cards", { text: "movers" })).toMatchObject({ found: 1, cards: [{ due: "2030-01-15" }] });
    await agent.client.close();
  });

  it("knows an agent that says its name with every request, not once as it connects", async () => {
    const session = await savedSession(await seedPerson("local"));
    const agent = await start(session, [], { versionNegotiation: { mode: { pin: "2026-07-28" } } });
    await agent.call("create_board", { name: "Office move" });
    const { added } = await agent.call("add_card", { board: "Office move", title: "Book the movers" });
    expect((added as { history: string[] }).history).toEqual([expect.stringMatching(/ \(by test-agent\)$/)]);
    await agent.client.close();
  });

  it("only looks when started with --read-only", async () => {
    const agent = await start(await savedSession(await seedPerson("local")), ["serve", "--read-only"]);
    const { tools } = await agent.client.listTools();
    expect(tools.map((tool) => tool.name)).not.toContain("add_card");
    await agent.client.close();
  });

  it("says how to sign in when nobody has", async () => {
    await expect(start(join(folder, "none.json"))).rejects.toThrow("Nobody is signed in to CommonBoard on this computer. Run login first.");
  });
});

describe("the hosted server", () => {
  const request = (token?: string) =>
    new Request(`${SITE}/api/mcp`, {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });

  it("turns away a request with no token, and says where to get one", async () => {
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      `resource_metadata="${SITE}/.well-known/oauth-protected-resource/api/mcp"`,
    );
    const { url } = inject("supabase");
    expect(await protectedResource(request()).json()).toMatchObject({
      resource: `${SITE}/api/mcp`,
      authorization_servers: [`${url}/auth/v1`],
    });
  });

  it("turns away a made-up token, and a website session nobody allowed an app to have", async () => {
    expect((await POST(request("not.a.token"))).status).toBe(401);
    const person = await seedPerson("session");
    const { data } = await person.db.auth.getSession();
    expect((await POST(request(data.session!.access_token))).status).toBe(401);
  });

  it("lets in an app the person allowed, as that person", async () => {
    const person = await seedPerson("hosted");
    const token = await allowApp(person);

    const client = new Client({ name: "test-agent", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${SITE}/api/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
        fetch: (url, init) => POST(new Request(url, init)),
      }),
    );
    const agent = agentOver(client);
    await agent.call("create_board", { name: "Office move" });
    await agent.call("add_card", { board: "Office move", title: "Book the movers" });
    expect(await agent.call("search_cards", {})).toMatchObject({ found: 1, cards: [{ title: "Book the movers" }] });

    const { data } = await person.db.from("cards").select("title");
    expect(data).toEqual([{ title: "Book the movers" }]);
  });
});
