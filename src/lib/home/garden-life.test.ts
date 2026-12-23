import { describe, expect, it } from "vitest";
import { chance, type Garden, gardenAt, nextQuarter, type Visitor, weatherOn } from "./garden-life";
import type { Season } from "./season";

const ZONE = "Pacific/Auckland";
const QUARTER = 15 * 60_000;
const DAY = 96;

/** The garden at every quarter hour of `days` days, from an instant. */
function through(from: string, days: number): Garden[] {
  return Array.from({ length: days * DAY }, (_, n) => gardenAt(new Date(Date.parse(from) + n * QUARTER), ZONE));
}
// Midnight in Auckland (UTC+13 in summer, UTC+12 in winter), four weeks of each season.
const WEEKS: Record<Season, Garden[]> = {
  summer: through("2027-01-09T11:00:00Z", 28),
  autumn: through("2027-04-09T12:00:00Z", 28),
  winter: through("2027-07-09T12:00:00Z", 28),
  spring: through("2027-10-09T11:00:00Z", 28),
};
const visitorsIn = (season: Season) => new Set(WEEKS[season].flatMap(({ visitor }) => visitor ?? []));
const hourOf = ({ quarter }: Garden) => Number(quarter.split(" ")[1]) / 4;

describe("chance", () => {
  it("is the same for the same words, and spread out for others", () => {
    expect(chance("2026-12-24", "air")).toBe(chance("2026-12-24", "air"));
    const rolls = Array.from({ length: 1000 }, (_, n) => chance("day", n));
    expect(Math.min(...rolls)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...rolls)).toBeLessThan(1);
    const mean = rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });
});

describe("gardenAt", () => {
  it.each(Object.keys(WEEKS) as Season[])("knows %s when it is there", (season) => {
    expect(new Set(WEEKS[season].map((garden) => garden.season))).toEqual(new Set([season]));
  });

  it("turns with the workspace's own day, not the server's", () => {
    // Already the first of March in Auckland, still the last of February in London.
    const now = new Date("2027-02-28T18:00:00Z");
    expect(gardenAt(now, ZONE).season).toBe("autumn");
    expect(gardenAt(now, "Europe/London").season).toBe("winter");
  });

  it("says the same thing all through a quarter hour", () => {
    const start = Date.parse("2027-01-10T01:30:00Z");
    expect({ ...gardenAt(new Date(start + QUARTER - 1), ZONE), moon: null }).toEqual({
      ...gardenAt(new Date(start), ZONE),
      moon: null,
    });
  });

  it("brings each visitor in its season", () => {
    const all: Visitor[] = ["tui", "heron", "hedgehog", "dragonfly"];
    expect(visitorsIn("summer")).toEqual(new Set(all));
    expect(visitorsIn("autumn")).toEqual(new Set(all));
    expect(visitorsIn("spring")).toEqual(new Set(["tui", "heron", "hedgehog"]));
    expect(visitorsIn("winter")).toEqual(new Set(["heron"]));
  });

  it("brings the hedgehog from dusk to dawn, and the others by day", () => {
    for (const garden of Object.values(WEEKS).flat()) {
      if (!garden.visitor) continue;
      const daytime = hourOf(garden) >= 5 && hourOf(garden) < 17;
      expect(garden.visitor === "hedgehog").toBe(!daytime);
    }
  });

  it("has nobody there for some of the time", () => {
    const alone = WEEKS.summer.filter(({ visitor }) => !visitor).length / WEEKS.summer.length;
    expect(alone).toBeGreaterThan(0.25);
    expect(alone).toBeLessThan(0.55);
  });

  it("has at most one shower a day, a quarter hour long, and dry days too", () => {
    for (const weeks of Object.values(WEEKS)) {
      const showers = Array.from({ length: 28 }, (_, day) =>
        weeks.slice(day * DAY, (day + 1) * DAY).filter(({ falling }) => falling).length,
      );
      expect(Math.max(...showers)).toBe(1);
      expect(Math.min(...showers)).toBe(0);
    }
  });

  it("snows in winter only, and some winter showers are rain", () => {
    const falls = (season: Season) => new Set(WEEKS[season].flatMap(({ falling }) => falling ?? []));
    expect(falls("winter")).toEqual(new Set(["rain", "snow"]));
    for (const season of ["spring", "summer", "autumn"] as const) expect(falls(season)).toEqual(new Set(["rain"]));
  });

  it("keeps the tūī and the dragonfly in while it rains", () => {
    const wet = Object.values(WEEKS).flat().filter(({ falling }) => falling);
    expect(wet.filter(({ visitor }) => visitor === "tui" || visitor === "dragonfly")).toEqual([]);
  });

  it("has frost on some winter mornings, gone by ten, and mist that lifts by then", () => {
    const frosty = Object.values(WEEKS).flat().filter(({ frost }) => frost);
    const misty = Object.values(WEEKS).flat().filter(({ air }) => air === "mist");
    expect(frosty.length).toBeGreaterThan(0);
    expect(misty.length).toBeGreaterThan(0);
    expect(new Set(frosty.map(({ season }) => season))).toEqual(new Set(["winter"]));
    for (const garden of [...frosty, ...misty]) {
      expect(hourOf(garden)).toBeGreaterThanOrEqual(5);
      expect(hourOf(garden)).toBeLessThan(10);
    }
    expect(frosty.filter(({ air }) => air !== "still")).toEqual([]);
  });
});

describe("weatherOn", () => {
  it("gives a day the weather it had before", () => {
    expect(weatherOn("2027-07-08", "winter")).toEqual(weatherOn("2027-07-08", "winter"));
  });
});

describe("nextQuarter", () => {
  it("is the start of the next quarter hour", () => {
    const quarter = Date.parse("2026-12-24T10:15:00Z");
    expect(nextQuarter(quarter - 1)).toBe(quarter);
    expect(nextQuarter(quarter)).toBe(quarter + QUARTER);
  });
});
