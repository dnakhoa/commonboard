// What Close the day and Day closed say: the cards still open on today's My Day and This evening,
// the five feelings, the one line's count, and the words for what tomorrow starts with.

import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import { shortDay } from "@/lib/calendar/calendar";
import type { FluentEmojiName } from "@/lib/fluent-emoji";
import { Constants, type Database } from "@/lib/supabase/database.types";

/** How the day felt, as the database keeps it. */
export type Feeling = Database["public"]["Enums"]["day_feeling"];

const FEELING_LOOKS: Record<Feeling, { word: string; face: FluentEmojiName }> = {
  calm: { word: "Calm", face: "relieved_face" },
  good: { word: "Good", face: "slightly_smiling_face" },
  tired: { word: "Tired", face: "sleeping_face" },
  meh: { word: "Meh", face: "neutral_face" },
  stressed: { word: "Stressed", face: "persevering_face" },
};

/** The five feelings, in the database's order (the order they are offered), each with its word and its face. */
export const FEELINGS: readonly { value: Feeling; word: string; face: FluentEmojiName }[] =
  Constants.public.Enums.day_feeling.map((value) => ({ value, ...FEELING_LOOKS[value] }));

/** "Today felt calm". */
export function feltLine(feeling: Feeling): string {
  const word = FEELINGS.find((f) => f.value === feeling)?.word ?? feeling;
  return `Today felt ${word.toLowerCase()}`;
}

/** The longest the closing line may be. */
export const LINE_MAX = 80;
/** From this many characters the count shows beside the line. */
const COUNT_FROM = 60;

/** "64/80" once the line is near the limit, otherwise null. */
export function lineCount(line: string): string | null {
  return line.length >= COUNT_FROM ? `${line.length}/${LINE_MAX}` : null;
}

/** Day closed's line: what tomorrow starts with, given how many cards wait for it. */
export function closedLine(kept: number): string {
  return kept > 0
    ? "Nothing more tonight. Tomorrow starts with what you kept."
    : "Nothing more tonight. Tomorrow starts fresh.";
}

type OpenCard = {
  id: string;
  title: string;
  dueOn: string | null;
  board: { name: string; colour: BoardColour };
  column: { type: ColumnType };
};

/**
 * The picks still open (not in a done column), My Day first and then This evening, each in the
 * order picked, with the line under its title: its board, then when it is due or that it is for
 * this evening. Picks whose cards aren't in `work` (archived, out of reach) are left out.
 */
export function stillOpen<T extends OpenCard>(work: T[], picks: { day: string[]; evening: string[] }) {
  const byId = new Map(work.map((card) => [card.id, card]));
  const parts = [
    ["day", picks.day],
    ["evening", picks.evening],
  ] as const;
  return parts.flatMap(([part, ids]) =>
    ids.flatMap((id) => {
      const card = byId.get(id);
      if (!card || card.column.type === "done") return [];
      const when = part === "evening" ? "this evening" : card.dueOn ? `due ${shortDay(card.dueOn)}` : null;
      return [{ card, part, meta: when ? `${card.board.name} · ${when}` : card.board.name }];
    }),
  );
}

/** "Wednesday 9 December · 9:30 pm" and "Wed 9 Dec · 9:30 pm", on the workspace's clock. */
export function closingStamp(now: Date, timeZone: string): { long: string; short: string } {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(now);
  const time = clockTime(now, timeZone);
  return {
    long: `${part({ weekday: "long" })} ${part({ day: "numeric", month: "long" })} · ${time}`,
    short: `${part({ weekday: "short" })} ${part({ day: "numeric", month: "short" })} · ${time}`,
  };
}

/** "9:30 pm": the time of `now` on the workspace's clock. */
export function clockTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit", hour12: true, timeZone })
    .format(now)
    .replace(/\s*([ap])\.?m\.?$/i, (_, ap: string) => ` ${ap.toLowerCase()}m`);
}
