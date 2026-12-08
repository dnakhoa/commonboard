import { describe, expect, it } from "vitest";
import { cardFace, emptyColumnText } from "./card-face";

const doing = { name: "Doing", type: "doing" } as const;
const done = { name: "Done", type: "done" } as const;

const open = { finishedAt: null, dueOn: null };

describe("a card's face", () => {
  it("shows open work with no due date as it is, with nothing on the meta line", () => {
    expect(cardFace(open, doing, "UTC")).toEqual({ muted: false, meta: null });
  });

  it("shows an open card's due day", () => {
    expect(cardFace({ ...open, dueOn: "2026-12-10" }, doing, "UTC")).toEqual({
      muted: false,
      meta: { kind: "due", label: "Thu 10 Dec" },
    });
  });

  it("shows a due date as the calendar day it is, in any time zone", () => {
    const card = { ...open, dueOn: "2026-12-10" };
    expect(cardFace(card, doing, "Pacific/Auckland").meta?.label).toBe("Thu 10 Dec");
    expect(cardFace(card, doing, "Pacific/Honolulu").meta?.label).toBe("Thu 10 Dec");
  });

  it("shows when a finished card was done rather than when it was due", () => {
    const card = { finishedAt: "2026-12-03T09:30:00Z", dueOn: "2026-12-10" };
    expect(cardFace(card, done, "UTC").meta).toEqual({ kind: "finished", label: "Done 3 Dec" });
  });

  it("reads a finished card as history, with the day it was finished", () => {
    expect(cardFace({ ...open, finishedAt: "2026-12-03T09:30:00Z" }, done, "UTC")).toEqual({
      muted: true,
      meta: { kind: "finished", label: "Done 3 Dec" },
    });
  });

  it("gives the finished day in the board's time zone", () => {
    const card = { ...open, finishedAt: "2026-12-02T22:00:00Z" };
    expect(cardFace(card, done, "UTC").meta?.label).toBe("Done 2 Dec");
    expect(cardFace(card, done, "Australia/Sydney").meta?.label).toBe("Done 3 Dec");
  });

  it("reads a set-aside card as history, under its column's own name", () => {
    expect(cardFace(open, { name: "Parked for good", type: "set_aside" }, "UTC")).toEqual({
      muted: true,
      meta: { kind: "set_aside", label: "Parked for good" },
    });
  });
});

describe("an empty column", () => {
  it("says there is nothing in it, by name", () => {
    expect(emptyColumnText("Doing")).toBe("Nothing in Doing");
  });
});
