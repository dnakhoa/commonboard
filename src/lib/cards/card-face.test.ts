import { describe, expect, it } from "vitest";
import { cardFace, emptyColumnText } from "./card-face";

const doing = { name: "Doing", type: "doing" } as const;
const done = { name: "Done", type: "done" } as const;

describe("a card's face", () => {
  it("shows open work as it is, with nothing on the meta line yet", () => {
    expect(cardFace({ finishedAt: null }, doing, "UTC")).toEqual({ muted: false, meta: null });
  });

  it("reads a finished card as history, with the day it was finished", () => {
    expect(cardFace({ finishedAt: "2026-12-03T09:30:00Z" }, done, "UTC")).toEqual({
      muted: true,
      meta: { kind: "finished", label: "Done 3 Dec" },
    });
  });

  it("gives the finished day in the board's time zone", () => {
    const lateEvening = "2026-12-02T22:00:00Z";
    expect(cardFace({ finishedAt: lateEvening }, done, "UTC").meta?.label).toBe("Done 2 Dec");
    expect(cardFace({ finishedAt: lateEvening }, done, "Australia/Sydney").meta?.label).toBe("Done 3 Dec");
  });

  it("reads a set-aside card as history, under its column's own name", () => {
    expect(cardFace({ finishedAt: null }, { name: "Parked for good", type: "set_aside" }, "UTC")).toEqual({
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
