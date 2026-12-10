import { describe, expect, it } from "vitest";
import { NUDGE_CHOICES, nudgeSaid, nudgeShows, nudgeTitle } from "./nudge";

// Melbourne is eleven hours ahead of UTC in December, so 21:30 there is 10:30 UTC.
const MELBOURNE = "Australia/Melbourne";
const at = (melbourne: string) => {
  const [hour, minute] = melbourne.split(":").map(Number);
  return new Date(Date.UTC(2026, 11, 9, hour - 11, minute));
};

describe("The nudge to close the day", () => {
  it.each([
    ["20:30", "20:29", "20:30"],
    ["21:00", "20:59", "21:00"],
    ["21:30", "21:29", "21:30"],
    ["22:00", "21:59", "22:00"],
  ] as const)("shows from %s on the workspace's clock, not a minute before", (nudgeAt, before, from) => {
    expect(nudgeShows(at(before), MELBOURNE, nudgeAt, false, false)).toBe(false);
    expect(nudgeShows(at(from), MELBOURNE, nudgeAt, false, false)).toBe(true);
  });

  it("stays away once the day is closed, after Not tonight, and when it is off", () => {
    expect(nudgeShows(at("22:15"), MELBOURNE, "21:30", true, false)).toBe(false);
    expect(nudgeShows(at("22:15"), MELBOURNE, "21:30", false, true)).toBe(false);
    expect(nudgeShows(at("22:15"), MELBOURNE, null, false, false)).toBe(false);
  });

  it("lasts until midnight and starts over with the next day", () => {
    expect(nudgeShows(at("23:59"), MELBOURNE, "21:30", false, false)).toBe(true);
    expect(nudgeShows(at("24:10"), MELBOURNE, "21:30", false, false)).toBe(false);
  });

  it("reads the time where the workspace is, not where the computer is", () => {
    // 21:30 in Melbourne is 10:30 in London: a London workspace's nudge is hours away.
    expect(nudgeShows(at("21:30"), "Europe/London", "21:30", false, false)).toBe(false);
  });
});

describe("The nudge's words", () => {
  it("offers no nudge and four evening times, as the select lists them", () => {
    expect(NUDGE_CHOICES.map((c) => [c.value, c.label])).toEqual([
      [null, "No nudge"],
      ["20:30", "8:30 pm"],
      ["21:00", "9:00 pm"],
      ["21:30", "9:30 pm"],
      ["22:00", "10:00 pm"],
    ]);
  });

  it("confirms a new time, and turning it off, in a toast", () => {
    expect(nudgeSaid("22:00")).toBe("Home will nudge you at 10:00 pm.");
    expect(nudgeSaid(null)).toBe("No nudge. Close the day whenever you like.");
  });

  it("says the time it is now on the workspace's clock", () => {
    expect(nudgeTitle(at("21:30"), MELBOURNE)).toBe("It\u2019s 9:30 pm");
    expect(nudgeTitle(at("22:05"), MELBOURNE)).toBe("It\u2019s 10:05 pm");
  });
});
