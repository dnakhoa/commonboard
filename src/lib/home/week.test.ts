import { describe, expect, it } from "vitest";
import { isLookBackDay, weekLookBack } from "./week";

describe("the Friday look-back", () => {
  it("shows from Friday through the weekend", () => {
    expect(isLookBackDay("2026-12-10")).toBe(false); // Thursday
    expect(isLookBackDay("2026-12-11")).toBe(true);
    expect(isLookBackDay("2026-12-13")).toBe(true); // Sunday
  });

  it("lists what was finished each day this week, in the workspace's time zone", () => {
    const cards = [
      { id: "a", finishedAt: "2026-12-07T23:30:00Z" }, // Tuesday 8th in Sydney
      { id: "b", finishedAt: "2026-12-10T01:00:00Z" }, // Thursday
      { id: "c", finishedAt: "2026-12-04T01:00:00Z" }, // last week
      { id: "d", finishedAt: null },
    ];
    expect(weekLookBack(cards, "2026-12-11", "Australia/Sydney")).toEqual([
      { day: "2026-12-08", name: "Tuesday", cards: [cards[0]] },
      { day: "2026-12-10", name: "Thursday", cards: [cards[1]] },
    ]);
  });
});
