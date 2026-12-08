// Capture with words: what a line typed into Home's quick add means. A few words, each standing
// alone, plan the card ("tonight", "fri", "someday"); they leave the title, and the rest is the
// card's title with its first letter capitalised.

import { addDays } from "@/lib/calendar/calendar";

/** What a captured line asks for. */
export type Capture = {
  title: string;
  /** Put the card in today's My Day ("day") or This evening ("evening"), or neither. */
  pickFor: "day" | "evening" | null;
  /** The day the card is due ("2026-12-11"), or none. */
  due: string | null;
  /** Send the card to its board's Someday column. */
  someday: boolean;
};

/** Reads `text` typed on `today` ("2026-12-09", the workspace's day). */
export function parseCapture(text: string, today: string): Capture {
  const capture: Capture = { title: "", pickFor: null, due: null, someday: false };
  const words = text.trim().split(/\s+/);
  const kept: string[] = [];
  for (const word of words) {
    const plan = PLANS[word.replace(/\p{P}+$/u, "").toLowerCase()];
    if (plan) plan(capture, today);
    else kept.push(word);
  }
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

WEEKDAY_WORDS.forEach((words, weekday) => {
  for (const word of words) {
    PLANS[word] = (capture, today) => {
      // The next such day, one to seven days on: today's own name means a week from today.
      const ahead = (weekday - new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7 || 7;
      capture.due = addDays(today, ahead);
    };
  }
});

/** Capitalises the first letter, unless the first word already has a capital ("iPhone", "eBay"). */
function capitalise(title: string): string {
  const firstWord = title.split(" ", 1)[0];
  if (firstWord !== firstWord.toLocaleLowerCase()) return title;
  return title.charAt(0).toLocaleUpperCase() + title.slice(1);
}
