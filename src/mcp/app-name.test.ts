import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAs } from "./app-name";

describe("a request from an agent on this computer", () => {
  const sent = vi.fn<typeof fetch>(async () => new Response());
  const headersOf = (call: number) => new Headers(sent.mock.calls[call][1]?.headers);

  afterEach(() => {
    vi.unstubAllGlobals();
    sent.mockClear();
  });

  it("carries the agent's name beside its own headers, once the agent has said it", async () => {
    vi.stubGlobal("fetch", sent);
    const agent: { name?: string } = {};
    const ask = fetchAs(() => agent.name);

    await ask("https://commonboard.example/rest/v1/cards", { headers: { apikey: "key" } });
    expect(headersOf(0).has("x-app-name")).toBe(false);

    agent.name = "Claude Code";
    await ask("https://commonboard.example/rest/v1/cards", { headers: { apikey: "key" } });
    expect(headersOf(1).get("x-app-name")).toBe("Claude Code");
    expect(headersOf(1).get("apikey")).toBe("key");
  });

  it("keeps a name a header can't hold from stopping it", async () => {
    vi.stubGlobal("fetch", sent);
    await fetchAs(() => "Trợ lý\n🤖")("https://commonboard.example/rest/v1/cards");
    expect(headersOf(0).get("x-app-name")).toBe("Tro ly");
    await fetchAs(() => "🤖")("https://commonboard.example/rest/v1/cards");
    expect(headersOf(1).has("x-app-name")).toBe(false);
  });
});
