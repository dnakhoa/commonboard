import { describe, expect, it } from "vitest";
import { weekdayName } from "@/lib/calendar/calendar";
import { gardenDay, MATARIKI } from "./garden-days";
import { moonAngle } from "./moon";

describe("gardenDay", () => {
  it.each([
    ["2026-12-23", null],
    ["2026-12-24", "pohutukawa"],
    ["2026-12-30", "pohutukawa"],
    ["2026-12-31", "new-year"],
    ["2027-01-01", "new-year"],
    ["2027-01-02", null],
    ["2027-06-24", null],
    ["2027-06-25", "matariki"],
    ["2027-06-27", "matariki"],
    ["2027-06-28", null],
    ["2026-10-28", null],
    ["2026-10-29", "pumpkin"],
    ["2026-10-31", "pumpkin"],
    ["2026-11-01", null],
  ])("on %s it is %s", (day, what) => expect(gardenDay(day)).toBe(what));

  it("leaves nearly every day of a year alone", () => {
    const days = Array.from({ length: 365 }, (_, n) => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10));
    expect(days.filter((day) => gardenDay(day))).toHaveLength(15);
  });
});

// A slip in a typed date shows up here: every one is a Friday in the waning half of a moon.
describe("the dates of Matariki", () => {
  it.each(MATARIKI)("%s is a Friday after the full moon", (day) => {
    expect(weekdayName(day)).toBe("Friday");
    expect(moonAngle(new Date(`${day}T00:00:00Z`))).toBeGreaterThan(180);
  });
  it("has one for every year", () => {
    expect(MATARIKI.map((day) => Number(day.slice(0, 4)))).toEqual(MATARIKI.map((_, n) => 2026 + n));
  });
});
