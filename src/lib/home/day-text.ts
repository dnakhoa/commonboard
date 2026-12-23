// A closed day, in words to paste into a message: what was finished, and what tomorrow starts with.

import { shortDay } from "@/lib/calendar/calendar";

/**
 * The day's text, or null when it would say nothing. How the day felt and the person's own line
 * are theirs, so they are left out.
 */
export function dayText(day: string, done: { title: string }[], tomorrow: { title: string }[]): string | null {
  const part = (heading: string, cards: { title: string }[]) =>
    cards.length > 0 ? [[heading, ...cards.map((card) => `- ${card.title}`)].join("\n")] : [];
  const parts = [...part("Done", done), ...part("Tomorrow", tomorrow)];
  return parts.length > 0 ? [shortDay(day), ...parts].join("\n\n") : null;
}
