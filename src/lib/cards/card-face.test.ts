import { describe, expect, it } from "vitest";
import { cardFace, emptyColumnText } from "./card-face";

describe("a card's face", () => {
  it("shows open work as it is, with nothing on the meta line yet", () => {
    expect(cardFace({ state: "open", finishedAt: null }, "UTC")).toEqual({
      history: false,
      metaLabel: null,
    });
  });

  it("reads a finished card as history, with the day it was finished", () => {
    expect(cardFace({ state: "done", finishedAt: "2026-12-03T09:30:00Z" }, "UTC")).toEqual({
      history: true,
      metaLabel: "Done 3 Dec",
    });
  });

  it("gives the finished day in the board's time zone", () => {
    const lateEvening = "2026-12-02T22:00:00Z";
    expect(cardFace({ state: "done", finishedAt: lateEvening }, "UTC").metaLabel).toBe("Done 2 Dec");
    expect(cardFace({ state: "done", finishedAt: lateEvening }, "Australia/Sydney").metaLabel).toBe(
      "Done 3 Dec",
    );
  });

  it("reads a set-aside card as history that isn't being done", () => {
    expect(cardFace({ state: "set_aside", finishedAt: null }, "UTC")).toEqual({
      history: true,
      metaLabel: "Not doing",
    });
  });
});

describe("an empty column", () => {
  it("says there is nothing in it, by name", () => {
    expect(emptyColumnText("Doing")).toBe("Nothing in Doing");
  });
});
