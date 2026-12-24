// Capture with words: what a line typed into Home's quick add means. A few words, each standing
// alone, plan the card ("tonight", "friday", "in 2 weeks", "someday"); they leave the title, with
// the small word that led to them ("by friday"), and the rest is the card's title with its first
// letter capitalised. Most of them plan only at the end of the line, among other plan words, so
// "sun cream", "weekend bag" and "3 jan invoice" stay titles.

import type { RepeatRule } from "@/lib/cards/repeats";
import { addDays, addMonths, firstOfMonth, isDay, mondayOf } from "@/lib/calendar/calendar";
import type { PlanPart } from "./evening";

/** How a captured card repeats. The rule that counts days from when it was done needs its panel. */
export type CaptureRepeat = Exclude<RepeatRule, "after">;

/** What a captured line asks for. */
export type Capture = {
  title: string;
  /** Put the card in today's My Day ("day") or This evening ("evening"), or neither. */
  pickFor: PlanPart | null;
  /** The day the card is due ("2026-12-11"), or none. */
  due: string | null;
  repeats: CaptureRepeat | null;
  /** Send the card to its board's Someday column. */
  someday: boolean;
  /** The board named with # ("#office"), when there is one like it. */
  boardId: string | null;
};

type Plan = (capture: Capture, today: string) => void;
/** Some words that plan something: how many there are, and whether they do so anywhere in the line. */
type Phrase = { length: number; plan: Plan; anywhere?: boolean };

/** Reads `text` typed on `today` ("2026-12-09", the workspace's day), for someone with `boards`. */
export function parseCapture(text: string, today: string, boards: { id: string; name: string }[] = []): Capture {
  const capture: Capture = { title: "", pickFor: null, due: null, repeats: null, someday: false, boardId: null };
  const words = text.trim().split(/\s+/);
  const bare = words.map((word) => word.replace(/\p{P}+$/u, "").toLowerCase());
  const phraseAt = (i: number) => boardPhrase(bare[i], boards) ?? readPhrase(bare, i);

  const planFrom = closingRun(bare.length, phraseAt);
  const kept: string[] = [];
  for (let i = 0; i < words.length; ) {
    const phrase = phraseAt(i);
    if (phrase && (phrase.anywhere || i >= planFrom)) {
      phrase.plan(capture, today);
      i += phrase.length;
    } else {
      kept.push(words[i]);
      i++;
    }
  }
  if (capture.someday) capture.pickFor = null; // Someday skips My Day and This evening.

  let title = kept.join(" ");
  // "pay rent, tomorrow" leaves "pay rent,": a comma left hanging where a plan word was goes too.
  if (kept.length < words.length) title = title.replace(/[,;:]+$/, "");
  capture.title = capitalise(title);
  return capture;
}

/** Where the line's closing run of phrases starts: one phrase after another, up to the end. */
function closingRun(end: number, phraseAt: (i: number) => Phrase | null): number {
  for (let i = Math.max(0, end - LONGEST); i < end; i++) {
    if (phraseAt(i)?.length === end - i) return closingRun(i, phraseAt);
  }
  return end;
}

/** The most words a phrase has: "due on the 3rd of january 2027". */
const LONGEST = 7;

/** The phrase that starts with the `i`th of `words` (bare, in lower case), if one does. */
function readPhrase(words: string[], i: number): Phrase | null {
  const word = words[i];
  if (!word) return null;
  if (LEADS.has(word)) {
    // A small word leaves with what it leads to: "by friday", "due in 2 weeks", "this evening".
    const led = readPhrase(words, i + 1);
    return led && { ...led, length: led.length + 1 };
  }
  if (Object.hasOwn(WORDS, word)) return { length: 1, ...WORDS[word] };

  const next = words[i + 1];
  if (word === "next" && next) {
    if (next === "week") return dueOn(2, (today) => addDays(mondayOf(today), 7));
    if (next === "month") return dueOn(2, (today) => addMonths(firstOfMonth(today), 1));
    const weekday = WEEKDAYS.get(next);
    // The one in the week after this one, which starts on a Monday.
    return weekday === undefined ? null : dueOn(2, (today) => addDays(mondayOf(today), 7 + ((weekday + 6) % 7)));
  }
  if (word === "every" && next) {
    const repeats = ({ day: "daily", weekday: "weekdays", week: "weekly" } as const)[next];
    if (repeats) return { length: 2, plan: (capture) => void (capture.repeats = repeats) };
    // "every friday": weekly, due on the first one there is, which may be today.
    const weekday = WEEKDAYS.get(next);
    if (weekday === undefined) return null;
    return {
      length: 2,
      anywhere: next.endsWith("day"), // as "friday" does by itself
      plan: (capture, today) => {
        capture.repeats = "weekly";
        capture.due = addDays(today, daysUntil(weekday, today));
      },
    };
  }
  if (word === "in" && next) {
    const count = next === "a" || next === "an" ? 1 : /^\d{1,3}$/.test(next) ? Number(next) : 0;
    const unit = words[i + 2]?.replace(/s$/, "");
    if (!count) return null;
    if (unit === "day") return dueOn(3, (today) => addDays(today, count));
    if (unit === "week") return dueOn(3, (today) => addDays(today, count * 7));
    if (unit === "month") return dueOn(3, (today) => sameDayAfter(today, count));
    return null;
  }
  return readDate(words, i);
}

/** "3 jan", "3rd of january", "jan 3", with or without a year. */
function readDate(words: string[], i: number): Phrase | null {
  const at = words[i] === "the" ? i + 1 : i;
  const dayFirst = dayOfMonth(words[at]);
  const ofAt = dayFirst && words[at + 1] === "of" ? at + 2 : at + 1;
  const month = monthOf(words[dayFirst ? ofAt : at]);
  const day = dayFirst ?? dayOfMonth(words[at + 1]);
  if (!month || !day) return null;
  const after = dayFirst ? ofAt + 1 : at + 2;
  const year = /^20\d\d$/.test(words[after] ?? "") ? Number(words[after]) : null;
  const on = (inYear: number) => `${inYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  // 29 February is a day only in some years, and is read as one in those.
  if (!isDay(on(year ?? 2028))) return null;
  return {
    length: (year ? after + 1 : after) - i,
    plan: (capture, today) => {
      const thisYear = Number(today.slice(0, 4));
      const years = year ? [year] : [thisYear, thisYear + 1, thisYear + 2, thisYear + 3, thisYear + 4];
      capture.due = years.map(on).find((each) => isDay(each) && (year || each >= today)) ?? null;
    },
  };
}

function dayOfMonth(word: string | undefined): number | null {
  const day = Number(/^(\d{1,2})(?:st|nd|rd|th)?$/.exec(word ?? "")?.[1]);
  return day >= 1 && day <= 31 ? day : null;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function monthOf(word: string | undefined): number | null {
  if (!word || word.length < 3) return null;
  const found = MONTHS.findIndex((month) => month === word || month.slice(0, 3) === word || (month === "september" && word === "sept"));
  return found < 0 ? null : found + 1;
}

/** The same day of the month, `months` on; the month's last day when it is shorter. */
function sameDayAfter(today: string, months: number): string {
  const first = addMonths(today, months);
  const last = addDays(addMonths(first, 1), -1);
  const day = `${first.slice(0, 8)}${today.slice(8)}`;
  return day < last ? day : last;
}

function dueOn(length: number, day: (today: string) => string): Phrase {
  return { length, plan: (capture, today) => void (capture.due = day(today)) };
}

/** "#office" sends the card to the board whose name, or a word of it, starts so: the shortest such name. */
function boardPhrase(word: string | undefined, boards: { id: string; name: string }[]): Phrase | null {
  if (!word?.startsWith("#") || word.length < 2) return null;
  const asked = word.slice(1);
  const wordsOf = (name: string) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const byLength = boards.toSorted((a, b) => a.name.length - b.name.length);
  const found =
    byLength.find((board) => wordsOf(board.name).join("").startsWith(asked)) ??
    byLength.find((board) => wordsOf(board.name).some((each) => each.startsWith(asked)));
  return found ? { length: 1, anywhere: true, plan: (capture) => void (capture.boardId = found.id) } : null;
}

/** How many days from `today` to the next `weekday`: 0 when it is one. */
function daysUntil(weekday: number, today: string): number {
  return (weekday - new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7;
}

/** Small words that lead to a day. */
const LEADS = new Set(["on", "by", "due", "for", "this"]);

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
const WEEKDAYS = new Map(WEEKDAY_WORDS.flatMap((words, weekday) => words.map((word) => [word, weekday] as const)));

/** The words that plan something by themselves. */
const WORDS: Record<string, Omit<Phrase, "length">> = {
  today: { anywhere: true, plan: (capture) => void (capture.pickFor = "day") },
  someday: { anywhere: true, plan: (capture) => void (capture.someday = true) },
  daily: { plan: (capture) => void (capture.repeats = "daily") },
  weekly: { plan: (capture) => void (capture.repeats = "weekly") },
  weekend: {
    plan: (capture, today) => {
      const saturday = addDays(mondayOf(today), 5);
      capture.due = saturday < today ? today : saturday; // on Sunday, what is left of it
    },
  },
};
for (const word of ["tonight", "evening"]) {
  WORDS[word] = { anywhere: true, plan: (capture) => void (capture.pickFor = "evening") };
}
for (const word of ["tomorrow", "tmr", "tmrw"]) {
  WORDS[word] = { anywhere: true, plan: (capture, today) => void (capture.due = addDays(today, 1)) };
}
for (const [word, weekday] of WEEKDAYS) {
  WORDS[word] = {
    anywhere: word.endsWith("day"),
    plan: (capture, today) => {
      // The next such day, one to seven days on: today's own name means a week from today.
      capture.due = addDays(today, daysUntil(weekday, today) || 7);
    },
  };
}

/** Capitalises the first letter, unless the first word already has a capital ("iPhone", "eBay"). */
function capitalise(title: string): string {
  const firstWord = title.split(" ", 1)[0];
  if (firstWord !== firstWord.toLocaleLowerCase()) return title;
  return title.charAt(0).toLocaleUpperCase() + title.slice(1);
}
