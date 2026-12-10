// Capture with words: what a line typed into Home's quick add means. A few words, each standing
// alone, plan the card ("tonight", "friday", "someday"); they leave the title, and the rest is the
// card's title with its first letter capitalised. A short weekday ("fri", "sun") plans only at the
// end of the line, among plan words, so "sun cream" stays a title.

import { addDays } from "@/lib/calendar/calendar";
import type { PlanPart } from "./evening";

/** What a captured line asks for. */
export type Capture = {
  title: string;
  /** Put the card in today's My Day ("day") or This evening ("evening"), or neither. */
  pickFor: PlanPart | null;
  /** The day the card is due ("2026-12-11"), or none. */
  due: string | null;
  /** Send the card to its board's Someday column. */
  someday: boolean;
};

/** Reads `text` typed on `today` ("2026-12-09", the workspace's day). */
export function parseCapture(text: string, today: string): Capture {
  const capture: Capture = { title: "", pickFor: null, due: null, someday: false };
  const words = text.trim().split(/\s+/);
  const bare = words.map((word) => word.replace(/\p{P}+$/u, "").toLowerCase());
  // Where the line's closing run of plan words starts: short weekdays count only from there.
  let planFrom = bare.length;
  while (planFrom > 0 && planFor(bare[planFrom - 1])) planFrom--;
  const kept: string[] = [];
  words.forEach((word, i) => {
    const plan = SHORT_WEEKDAYS.has(bare[i]) && i < planFrom ? undefined : planFor(bare[i]);
    if (plan) plan(capture, today);
    else kept.push(word);
  });
  if (capture.someday) capture.pickFor = null; // Someday skips My Day and This evening.

  let title = kept.join(" ");
  // "pay rent, tomorrow" leaves "pay rent,": a comma left hanging where a plan word was goes too.
  if (kept.length < words.length) title = title.replace(/[,;:]+$/, "");
  capture.title = capitalise(title);
  return capture;
}

/** What each word does to the capture. */
const PLANS: Record<string, (capture: Capture, today: string) => void> = {
  today: (capture) => {
    capture.pickFor = "day";
  },
  tonight: (capture) => {
    capture.pickFor = "evening";
  },
  evening: (capture) => {
    capture.pickFor = "evening";
  },
  eve: (capture) => {
    capture.pickFor = "evening";
  },
  someday: (capture) => {
    capture.someday = true;
  },
};

for (const word of ["tomorrow", "tmr", "tmrw"]) {
  PLANS[word] = (capture, today) => {
    capture.due = addDays(today, 1);
  };
}

/** Weekday names, full and short, by their number (0 is Sunday, as `getUTCDay`). */
const WEEKDAY_WORDS = [
  ["sunday", "sun"],
  ["monday", "mon"],
  ["tuesday", "tue", "tues"],
  ["wednesday", "wed"],
  ["thursday", "thu", "thur", "thurs"],
  ["friday", "fri"],
  ["saturday", "sat"],
];

/** The short weekday words, which plan only at the end of the line. */
const SHORT_WEEKDAYS = new Set(WEEKDAY_WORDS.flatMap(([, ...short]) => short));

WEEKDAY_WORDS.forEach((words, weekday) => {
  for (const word of words) {
    PLANS[word] = (capture, today) => {
      // The next such day, one to seven days on: today's own name means a week from today.
      const ahead = (weekday - new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7 || 7;
      capture.due = addDays(today, ahead);
    };
  }
});

/** What `word` (bare, in lower case) plans, if it is a plan word. */
function planFor(word: string): ((capture: Capture, today: string) => void) | undefined {
  return Object.hasOwn(PLANS, word) ? PLANS[word] : undefined;
}

/** Capitalises the first letter, unless the first word already has a capital ("iPhone", "eBay"). */
function capitalise(title: string): string {
  const firstWord = title.split(" ", 1)[0];
  if (firstWord !== firstWord.toLocaleLowerCase()) return title;
  return title.charAt(0).toLocaleUpperCase() + title.slice(1);
}
