import { describe, expect, it } from "vitest";
import { cardFace } from "./card-face";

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

  it("says which year when the day is most of a year from today", () => {
    const label = (dueOn: string) => cardFace({ ...open, dueOn }, doing, "UTC", "2026-12-24").meta?.label;
    expect(label("2027-01-03")).toBe("Sun 3 Jan");
    expect(label("2027-12-10")).toBe("Fri 10 Dec 2027");
    const finished = { ...open, finishedAt: "2025-12-03T09:30:00Z" };
    expect(cardFace(finished, done, "UTC", "2026-12-24").meta?.label).toBe("Done 3 Dec 2025");
  });

  it("says a day that has passed is late, and not on the day itself", () => {
    const meta = (column: Parameters<typeof cardFace>[1]) =>
      cardFace({ ...open, dueOn: "2026-12-22" }, column, "UTC", "2026-12-24").meta;
    expect(meta(doing)).toEqual({ kind: "overdue", label: "Was due Tue 22 Dec" });
    expect(meta({ name: "Parked", type: "set_aside" })).toEqual({ kind: "set_aside", label: "Parked" });
    expect(cardFace({ ...open, dueOn: "2026-12-24" }, doing, "UTC", "2026-12-24").meta?.kind).toBe("due");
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
