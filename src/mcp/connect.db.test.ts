// How an agent gets in: on this computer with a saved sign-in, and to the hosted server with a
// token the person allowed. Both go the whole way, as a real agent would.

import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterEach, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { agentOver } from "../../test/db/agent";
import { type Person, seedPerson } from "../../test/db/harness";
import { GET as protectedResource } from "@/app/.well-known/oauth-protected-resource/[[...path]]/route";
import { POST } from "@/app/api/mcp/route";
import { writeSession } from "./session-file";

const SITE = "https://commonboard.example";
const CALLBACK = "http://127.0.0.1:43210/callback";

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
  async function start(session: string, ...args: string[]) {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [resolve("scripts/agent.mjs"), ...args],
      cwd: folder,
      env: { COMMONBOARD_SESSION: session, PATH: process.env.PATH ?? "" },
      stderr: "pipe",
    });
    let said = "";
    transport.stderr?.on("data", (chunk: Buffer) => (said += chunk.toString()));
    const client = new Client({ name: "test-agent", version: "1.0.0" });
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
    await agent.call("add_card", { board: "Office move", title: "Book the movers", due: "2030-01-15" });
    expect(await agent.call("search_cards", { text: "movers" })).toMatchObject({ found: 1, cards: [{ due: "2030-01-15" }] });
    await agent.client.close();
  });

  it("only looks when started with --read-only", async () => {
    const agent = await start(await savedSession(await seedPerson("local")), "serve", "--read-only");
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

/** Registers an app with local Supabase Auth, has `person` allow it, and returns its access token. */
async function allowApp(person: Person): Promise<string> {
  const { url } = inject("supabase");
  // One of the addresses an agent tries, and one both a local and a hosted project answer at.
  const metadata = await answer<{
    registration_endpoint: string;
    authorization_endpoint: string;
    token_endpoint: string;
  }>(await fetch(`${url}/auth/v1/.well-known/openid-configuration`));

  const registered = await fetch(metadata.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Test agent",
      redirect_uris: [CALLBACK],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  const { client_id } = await answer<{ client_id: string }>(registered);

  const verifier = randomBytes(32).toString("base64url");
  const authorize = new URL(metadata.authorization_endpoint);
  authorize.search = new URLSearchParams({
    response_type: "code",
    client_id,
    redirect_uri: CALLBACK,
    state: "state",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  const sentTo = (await fetch(authorize, { redirect: "manual" })).headers.get("location");
  const authorizationId = sentTo && new URL(sentTo).searchParams.get("authorization_id");
  if (!authorizationId) throw new Error(`Authorizing went to ${sentTo}, not the consent page.`);

  const details = await person.db.auth.oauth.getAuthorizationDetails(authorizationId);
  if (details.error) throw details.error;
  const allowed = await person.db.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true });
  if (allowed.error) throw allowed.error;
  const code = new URL(allowed.data.redirect_url).searchParams.get("code");

  const exchanged = await fetch(metadata.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code: code ?? "", redirect_uri: CALLBACK, client_id, code_verifier: verifier }),
  });
  return (await answer<{ access_token: string }>(exchanged)).access_token;
}

async function answer<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.url} answered ${response.status}: ${text}`);
  return JSON.parse(text) as T;
}
