/** A focus is twenty-five minutes; a break, five. */
export const FOCUS_MINUTES = 25;
const BREAK_MINUTES = 5;

/** What a focus is on. `href` opens it, on its board. */
export type FocusCard = { id: string; title: string; href?: string };

/**
 * The focus timer, as this browser keeps it. `endsAt` is when a running timer ends; a paused one
 * keeps `leftMs` instead. `finished` is set when it runs out.
 */
export type Timer = {
  kind: "focus" | "break";
  /** Null for time on nothing in particular. */
  card: FocusCard | null;
  endsAt: number | null;
  leftMs: number | null;
  totalMs: number;
  finished: boolean;
};

export function startTimer(kind: Timer["kind"], card: FocusCard | null, now: number): Timer {
  const totalMs = (kind === "focus" ? FOCUS_MINUTES : BREAK_MINUTES) * 60_000;
  return { kind, card, endsAt: now + totalMs, leftMs: null, totalMs, finished: false };
}

export function pauseTimer(timer: Timer, now: number): Timer {
  return timer.endsAt === null ? timer : { ...timer, endsAt: null, leftMs: Math.max(0, timer.endsAt - now) };
}

export function resumeTimer(timer: Timer, now: number): Timer {
  return timer.leftMs === null || timer.finished ? timer : { ...timer, endsAt: now + timer.leftMs, leftMs: null };
}

export function finishTimer(timer: Timer): Timer {
  return { ...timer, finished: true, endsAt: null, leftMs: 0 };
}

/** What is left of it. `now` is null before the clock has been read: all of it, for that moment. */
export function timeLeft(timer: Timer, now: number | null): number {
  if (timer.endsAt === null) return timer.leftMs ?? 0;
  return now === null ? timer.totalMs : Math.min(timer.totalMs, Math.max(0, timer.endsAt - now));
}

/** The timer as it was kept, or null when there is none that can be read. */
export function readTimer(kept: string | null): Timer | null {
  if (!kept) return null;
  try {
    const timer = JSON.parse(kept) as Timer | null;
    return typeof timer?.totalMs === "number" ? timer : null;
  } catch {
    return null;
  }
}

/** "24:59". */
export function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
