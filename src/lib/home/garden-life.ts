// What is going on in Home's garden: its season, who is visiting and the weather. All of it is
// worked out from the clock and the date where the workspace is. Nothing a person does brings a
// visitor or keeps one away, nothing asks a weather service or where anyone is, and everyone in a
// workspace sees the same garden.

import { todayIn } from "@/lib/calendar/calendar";
import { clockIn } from "@/lib/calendar/clock";
import { type Light, lightFor } from "@/lib/theme/sky";
import { type GardenDay, gardenDay, isNewYearsDay } from "./garden-days";
import { type Moon, moonAt } from "./moon";
import { isSouth, type Season, seasonOn } from "./season";

export type Visitor = "tui" | "heron" | "hedgehog" | "dragonfly";

/** When each visitor may come. The hedgehog sleeps through the winter, as hedgehogs do. */
const VISITORS: Record<Visitor, { seasons: Season[]; lights: Light[]; mindsRain: boolean }> = {
  tui: { seasons: ["spring", "summer", "autumn"], lights: ["dawn", "day"], mindsRain: true },
  heron: { seasons: ["spring", "summer", "autumn", "winter"], lights: ["dawn", "day"], mindsRain: false },
  hedgehog: { seasons: ["spring", "summer", "autumn"], lights: ["dusk", "night"], mindsRain: false },
  dragonfly: { seasons: ["summer", "autumn"], lights: ["day"], mindsRain: true },
};
/** How much of the time somebody is about. */
const COMPANY = 0.6;

export type Falling = "rain" | "snow";
export type Air = "still" | "breeze" | "mist";
/** The day's weather: its one short shower, if it has one, and the quarter hour it falls in. */
export type Weather = { air: Air; shower: { falls: Falling; quarter: number } | null };

const SHOWERS: Record<Season, number> = { spring: 0.5, summer: 0.3, autumn: 0.45, winter: 0.5 };
const BREEZES: Record<Season, number> = { spring: 0.3, summer: 0.2, autumn: 0.5, winter: 0.15 };
const MISTS: Record<Season, number> = { spring: 0.1, summer: 0, autumn: 0.2, winter: 0.35 };
/** Showers fall between seven in the morning and nine at night. */
const [FIRST_SHOWER, LAST_SHOWER] = [7 * 4, 21 * 4 - 1];
/** Mist has lifted, and frost has melted, by ten. */
const MORNING_ENDS = 10;

export type Garden = {
  /** The day and quarter hour this is true for; the garden only changes from one to the next. */
  quarter: string;
  season: Season;
  visitor: Visitor | null;
  air: Air;
  falling: Falling | null;
  frost: boolean;
  moon: Moon;
  /** Whether the moon is seen from the south, where it lies the other way round. */
  south: boolean;
  day: GardenDay | null;
  /** Whether this is the first day of a year, which a white heron flies over. */
  firstDay: boolean;
};

/** A number from 0 up to 1 made from words: scattered like a dice roll, and always the same roll. */
export function chance(...words: (string | number)[]): number {
  let hash = 2_166_136_261;
  for (const letter of words.join(" ")) hash = Math.imul(hash ^ letter.charCodeAt(0), 16_777_619);
  // Two days' names differ in one letter, so stir it until that reaches every bit.
  hash = Math.imul(hash ^ (hash >>> 16), 2_246_822_507);
  hash = Math.imul(hash ^ (hash >>> 13), 3_266_489_909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4_294_967_296;
}

/** The weather on `day` ("YYYY-MM-DD"): made up from its date, so a day never changes its mind. */
export function weatherOn(day: string, season: Season): Weather {
  const air = chance(day, "air");
  const rains = chance(day, "shower") < SHOWERS[season];
  return {
    air: air < BREEZES[season] ? "breeze" : air > 1 - MISTS[season] ? "mist" : "still",
    shower: rains
      ? {
          falls: season === "winter" && chance(day, "cold") < 0.5 ? "snow" : "rain",
          quarter: FIRST_SHOWER + Math.floor(chance(day, "when") * (LAST_SHOWER - FIRST_SHOWER + 1)),
        }
      : null,
  };
}

/** Who is about in this quarter hour, if anybody: one at a time, by season and time of day. */
function visitorIn(day: string, quarter: number, season: Season, light: Light, raining: boolean): Visitor | null {
  if (chance(day, quarter, "company") >= COMPANY) return null;
  const about = (Object.keys(VISITORS) as Visitor[]).filter((name) => {
    const { seasons, lights, mindsRain } = VISITORS[name];
    return seasons.includes(season) && lights.includes(light) && !(raining && mindsRain);
  });
  return about[Math.floor(chance(day, quarter, "who") * about.length)] ?? null;
}

/** The garden at `now` where the workspace is. */
export function gardenAt(now: Date, timeZone: string): Garden {
  const today = todayIn(now, timeZone);
  const { hour, minutes } = clockIn(now, timeZone);
  const quarter = Math.floor(minutes / 15);
  const season = seasonOn(today, timeZone);
  const light = lightFor(now, timeZone);
  const { air, shower } = weatherOn(today, season);
  const falling = shower?.quarter === quarter ? shower.falls : null;
  const morning = hour >= 5 && hour < MORNING_ENDS;
  return {
    quarter: `${today} ${quarter}`,
    season,
    visitor: visitorIn(today, quarter, season, light, falling !== null),
    air: air === "mist" && !morning ? "still" : air,
    falling,
    // A frost needs a still, clear night before it.
    frost: season === "winter" && morning && air === "still",
    moon: moonAt(now),
    south: isSouth(today, timeZone),
    day: gardenDay(today),
    firstDay: isNewYearsDay(today),
  };
}

const QUARTER_MS = 15 * 60_000;

/** When the garden may next change. Every zone's clock is a whole number of quarters from UTC. */
export function nextQuarter(now: number): number {
  return (Math.floor(now / QUARTER_MS) + 1) * QUARTER_MS;
}
