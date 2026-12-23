import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { answered, NO_ANSWER } from "./answered";

afterEach(() => vi.restoreAllMocks());

describe("answered", () => {
  it("passes an answer through", async () => {
    expect(await answered(Promise.resolve({ reason: "Give the card a title." }))).toEqual({
      reason: "Give the card a title.",
    });
  });

  it("gives a reason when the action failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failed: Promise<{ reason: string | null }> = Promise.reject(new Error("500"));
    expect(await answered(failed)).toEqual({ reason: NO_ANSWER });
  });

  it("fills in the rest of the answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failed: Promise<{ reason: string | null; moveId: number | null }> = Promise.reject(new Error("500"));
    expect(await answered(failed, { moveId: null })).toEqual({ reason: NO_ANSWER, moveId: null });
  });

  it("lets a redirect through", async () => {
    const sent: Promise<{ reason: string | null }> = (async () => redirect("/b/a-board-0a1b2c3d"))();
    await expect(answered(sent)).rejects.toThrow("NEXT_REDIRECT");
  });
});
