// The few days a year on which something quiet stands in Home's garden. The garden is a New
// Zealand one, so it keeps New Zealand's days, the same in every workspace. There are no words
// with them, and nothing to press.

import { addDays } from "@/lib/calendar/calendar";

export type GardenDay = "new-year" | "matariki" | "pumpkin" | "pohutukawa";

/**
 * Matariki, the Māori new year, when the cluster of that name (the Pleiades) rises again before
 * dawn. It follows the moon, so its Fridays are set by law: Te Kāhui o Matariki Public Holiday Act
 * 2022, Schedule 1, which stops at 2052.
 */
export const MATARIKI = [
  "2026-07-10", "2027-06-25", "2028-07-14", "2029-07-06", "2030-06-21", "2031-07-11", "2032-07-02", "2033-06-24",
  "2034-07-07", "2035-06-29", "2036-07-18", "2037-07-10", "2038-06-25", "2039-07-15", "2040-07-06", "2041-07-19",
  "2042-07-11", "2043-07-03", "2044-06-24", "2045-07-07", "2046-06-29", "2047-07-19", "2048-07-03", "2049-06-25",
  "2050-07-15", "2051-06-30", "2052-06-21",
];

/**
 * The first of January. New Zealand is among the first places the new year's light reaches, so its
 * sun is worth watching come up.
 */
export const isNewYearsDay = (day: string) => day.endsWith("-01-01");

/** What stands in the garden on `day` ("YYYY-MM-DD"), if it is one of those days. */
export function gardenDay(day: string): GardenDay | null {
  const date = day.slice(5);
  // Lanterns for the last night of the year and the first.
  if (date === "12-31" || isNewYearsDay(day)) return "new-year";
  // The last week of December, up to the lanterns: a small pōhutukawa, which flowers then and is
  // New Zealand's Christmas tree, dressed.
  if (date >= "12-24" && date <= "12-30") return "pohutukawa";
  if (date >= "10-29" && date <= "10-31") return "pumpkin";
  // The holiday and the weekend it opens.
  if (MATARIKI.some((friday) => day >= friday && day <= addDays(friday, 2))) return "matariki";
  return null;
}
