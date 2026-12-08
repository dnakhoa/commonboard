// On this day: what the person finished on today's date a year ago, shown on Home as a postcard.
// Days are "YYYY-MM-DD" strings, as in the calendar.

/** The same date one year before `day`; 29 Feb goes to 28 Feb when that year has no 29 Feb. */
export function yearAgo(day: string): string {
  const year = Number(day.slice(0, 4)) - 1;
  const monthDay = day.slice(5);
  if (monthDay === "02-29" && !isLeapYear(year)) return `${year}-02-28`;
  return `${year}-${monthDay}`;
}

/**
 * The days a year before `day` whose finishes Home shows today. Usually just `yearAgo(day)`, but
 * on 28 Feb in a year without a 29 Feb, last year's 29 Feb comes along, so it is never skipped.
 */
export function yearAgoDays(day: string): string[] {
  const back = yearAgo(day);
  const year = Number(back.slice(0, 4));
  if (back.endsWith("-02-28") && isLeapYear(year)) {
    return [back, `${year}-02-29`];
  }
  return [back];
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The postcard's small line under the title: "Finished 9 Dec 2025 · Personal to-dos", ending in
 * "· and 2 more" when `total` cards were finished that day.
 */
export function postcardLine(card: { finishedOn: string; boardName: string }, total: number): string {
  const [year, month, date] = card.finishedOn.split("-").map(Number);
  const line = `Finished ${date} ${MONTHS[month - 1]} ${year} · ${card.boardName}`;
  return total > 1 ? `${line} · and ${total - 1} more` : line;
}
