// Letting an agent in, and showing it out again, the whole way a real one goes.

import { afterEach, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { askToBeLetIn } from "../../test/db/allowed-app";
import { seedPerson } from "../../test/db/harness";
import { verifyAgentToken } from "@/mcp/agent-token";
import { answerApp, disconnectAgent, listAgents, readAskingApp } from "./agents";

beforeEach(() => {
  const { url, publishableKey } = inject("supabase");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", publishableKey);
});
afterEach(() => vi.unstubAllEnvs());

describe("an agent that asks to be let in", () => {
  it("works once allowed, is listed, and is refused as soon as it is disconnected", async () => {
    const { db } = await seedPerson("host");
    const { authorizationId, tokenFrom } = await askToBeLetIn("Claude");
    expect(await readAskingApp(db, authorizationId)).toEqual({
      state: "asking",
      app: { id: authorizationId, name: "Claude", place: "the app on this computer" },
    });
    expect(await listAgents(db)).toEqual([]);

    const token = await tokenFrom((await answerApp(db, authorizationId, true))!);

    expect(await verifyAgentToken(token)).toMatchObject({ token });
    const [agent, ...others] = (await listAgents(db))!;
    expect(agent.name).toBe("Claude");
    expect(others).toEqual([]);

    await disconnectAgent(db, agent.id);

    expect(await listAgents(db)).toEqual([]);
    await expect(verifyAgentToken(token)).rejects.toThrow("This sign-in has ended.");
    await disconnectAgent(db, agent.id); // twice is no fault
  });

  it("is told when it is turned away, and gets nothing", async () => {
    const { db } = await seedPerson("host");
    const { authorizationId } = await askToBeLetIn();
    await readAskingApp(db, authorizationId);

    const sentBackTo = new URL((await answerApp(db, authorizationId, false))!);

    expect(sentBackTo.searchParams.get("error")).toBe("access_denied");
    expect(sentBackTo.searchParams.get("code")).toBeNull();
    expect(await listAgents(db)).toEqual([]);
  });

  it("has run out when the request is used, someone else's or made up", async () => {
    const { db } = await seedPerson("host");
    const { authorizationId } = await askToBeLetIn();
    await readAskingApp(db, authorizationId);
    expect(await readAskingApp((await seedPerson("other")).db, authorizationId)).toEqual({ state: "gone" });
    await answerApp(db, authorizationId, false);
    expect(await readAskingApp(db, authorizationId)).toEqual({ state: "gone" });
    expect(await answerApp(db, authorizationId, true)).toBeNull();
    for (const none of ["", "nope"]) expect(await readAskingApp(db, none)).toEqual({ state: "gone" });
  });
});
