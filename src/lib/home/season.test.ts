import { describe, expect, it } from "vitest";
import { isSouth, seasonAt } from "./season";

const on = (day: string) => new Date(`${day}T12:00:00Z`);

describe("isSouth", () => {
  it.each([
    // Their clocks say so.
    "Pacific/Auckland", "Pacific/Chatham", "Australia/Sydney", "Australia/Lord_Howe", "America/Santiago",
    // They don't change their clocks.
    "Australia/Brisbane", "Australia/Perth", "Africa/Johannesburg", "America/Sao_Paulo", "America/Buenos_Aires",
    "America/Argentina/Ushuaia", "America/Asuncion",
    // It keeps Norway's clock.
    "Antarctica/Troll",
  ])("%s is south", (zone) => expect(isSouth(on("2026-12-24"), zone)).toBe(true));

  it.each([
    "Europe/London", "Europe/Dublin", "America/New_York", "Asia/Tokyo", "Asia/Ho_Chi_Minh", "Africa/Casablanca", "UTC",
    // No four seasons, so they follow the north, whichever side of the equator they are on.
    "Asia/Singapore", "Asia/Jakarta", "America/Lima",
  ])("%s follows the north", (zone) => expect(isSouth(on("2026-12-24"), zone)).toBe(false));
});

describe("seasonAt", () => {
  it.each([
    ["2026-12-23", "summer", "winter"],
    ["2027-02-28", "summer", "winter"],
    ["2027-04-20", "autumn", "spring"],
    ["2027-07-08", "winter", "summer"],
    ["2027-10-04", "spring", "autumn"],
  ])("on %s it is %s in Auckland and %s in London", (day, south, north) => {
    expect(seasonAt(on(day), "Pacific/Auckland")).toBe(south);
    expect(seasonAt(on(day), "Europe/London")).toBe(north);
  });

  it("turns with the workspace's own day, not the server's", () => {
    // Already the first of March in Auckland, still the last of February in London.
    const now = new Date("2027-02-28T18:00:00Z");
    expect(seasonAt(now, "Pacific/Auckland")).toBe("autumn");
    expect(seasonAt(now, "Europe/London")).toBe("winter");
  });
});
