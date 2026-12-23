"use client";

import { Pause, Play, Square } from "lucide-react";
import { createContext, startTransition, use, useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { logFocusAction } from "@/app/(workspace)/card-actions";
import { answered } from "@/lib/answered";

/** A focus is twenty-five minutes; a break, five. */
export const FOCUS_MINUTES = 25;
const BREAK_MINUTES = 5;
const STORE_KEY = "commonboard:focus";

/**
 * The timer, kept in localStorage so it carries across pages, reloads and tabs. `endsAt` is when a
 * running timer ends; a paused one keeps `leftMs` instead. `finished` is set when it runs out.
 */
type Timer = {
  kind: "focus" | "break";
  card: { id: string; title: string } | null;
  endsAt: number | null;
  leftMs: number | null;
  totalMs: number;
  finished: boolean;
  /** For a focus: whether its minutes have been written to the card. */
  logged: boolean;
};

type FocusApi = {
  timer: Timer | null;
  /** Milliseconds left, read on each tick. */
  leftMs: number;
  start: (card: { id: string; title: string }) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  takeBreak: () => void;
  again: () => void;
};

const FocusContext = createContext<FocusApi | null>(null);

export function useFocus(): FocusApi {
  const api = use(FocusContext);
  if (!api) throw new Error("useFocus is used outside FocusProvider.");
  return api;
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => event.key === STORE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
function readRaw(): string | null {
  return window.localStorage.getItem(STORE_KEY);
}
function write(timer: Timer | null) {
  if (timer) window.localStorage.setItem(STORE_KEY, JSON.stringify(timer));
  else window.localStorage.removeItem(STORE_KEY);
  for (const listener of listeners) listener();
}

/**
 * Runs the focus timer for every page in the workspace: twenty-five minutes on a card, then a
 * soft chime, the time written to the card's history, and a choice of another twenty-five or a
 * five-minute break.
 */
export function FocusProvider({ children }: { children: React.ReactNode }) {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const timer = parse(raw);
  // The clock is read on ticks, never while rendering: 0 until the first tick after a page loads.
  const [now, setNow] = useState(0);
  const running = Boolean(timer && !timer.finished && timer.endsAt);

  useEffect(() => {
    if (!running) return;
    const read = () => setNow(Date.now());
    const first = window.setTimeout(read, 0);
    const tick = window.setInterval(read, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
    };
  }, [running]);

  const leftMs = !timer
    ? 0
    : timer.endsAt
      ? now
        ? Math.min(timer.totalMs, Math.max(0, timer.endsAt - now))
        : timer.totalMs
      : (timer.leftMs ?? 0);

  // Time's up: chime, and for a focus, write its minutes to the card once.
  useEffect(() => {
    if (!timer || timer.finished || !timer.endsAt || !now || timer.endsAt > now) return;
    // Every open tab counts down. The first to get here finishes it; the others only show it.
    if (readRaw() !== raw) return;
    const finished = { ...timer, finished: true, endsAt: null, leftMs: 0, logged: true };
    write(finished);
    chime();
    if (timer.kind === "focus" && timer.card && !timer.logged) {
      const cardId = timer.card.id;
      startTransition(async () => {
        const { reason } = await answered(logFocusAction(cardId, FOCUS_MINUTES));
        if (reason) toast.error(reason);
      });
    }
  }, [timer, now, raw]);

  const api: FocusApi = {
    timer,
    leftMs,
    start: (card) => {
      const totalMs = FOCUS_MINUTES * 60_000;
      write({ kind: "focus", card, endsAt: Date.now() + totalMs, leftMs: null, totalMs, finished: false, logged: false });
      setNow(Date.now());
    },
    pause: () => timer?.endsAt && write({ ...timer, endsAt: null, leftMs: Math.max(0, timer.endsAt - Date.now()) }),
    resume: () => timer && timer.leftMs !== null && write({ ...timer, endsAt: Date.now() + timer.leftMs, leftMs: null }),
    stop: () => write(null),
    takeBreak: () => {
      const totalMs = BREAK_MINUTES * 60_000;
      write({ kind: "break", card: timer?.card ?? null, endsAt: Date.now() + totalMs, leftMs: null, totalMs, finished: false, logged: true });
      setNow(Date.now());
    },
    again: () => timer?.card && api.start(timer.card),
  };

  return <FocusContext value={api}>{children}</FocusContext>;
}

function parse(raw: string | null): Timer | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Timer;
  } catch {
    return null;
  }
}

/** A soft two-note chime, made in the browser so there's no sound file to load. */
function chime() {
  try {
    const audio = new AudioContext();
    for (const [i, frequency] of [660, 880].entries()) {
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      const at = audio.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.12, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      tone.connect(gain).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 1);
    }
    window.setTimeout(() => void audio.close(), 2000);
  } catch {
    // No sound where the browser has none to give.
  }
}

/** "24:59". */
export function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function Ring({ size, fraction, stroke, track }: { size: number; fraction: number; stroke: string; track: string }) {
  const length = 100.5;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="flex-none -rotate-90">
      <circle cx="20" cy="20" r="16" fill="none" stroke={track} strokeWidth="4" />
      <circle
        cx="20"
        cy="20"
        r="16"
        fill="none"
        stroke={stroke}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={length}
        strokeDashoffset={length * (1 - fraction)}
      />
    </svg>
  );
}

const SMALL_BUTTON =
  "flex h-8 flex-1 items-center justify-center rounded-[10px] border border-line bg-surface px-[10px] text-[12px] font-medium text-ink hover:bg-soft";

/** The timer in the sidebar's foot, on a desktop. */
export function FocusWidget() {
  const { timer, leftMs, pause, resume, stop, again, takeBreak } = useFocus();
  if (!timer) return null;
  const label = timer.kind === "break" ? "Break" : timer.endsAt ? "Focusing" : "Paused";

  if (timer.finished) {
    const isFocus = timer.kind === "focus";
    return (
      <section aria-label="Focus timer" role="status" className="flex flex-col gap-[10px] rounded-xl bg-accent-soft p-3">
        <div className="flex items-center gap-[10px]">
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" className="done-pop flex-none">
            <circle cx="12" cy="12" r="11" className="fill-accent" />
            <path d="M7.5 12.5l3 3 6-6.5" fill="none" className="stroke-on-accent" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">{isFocus ? "Focus done" : "Break over"}</div>
            <div className="text-[12px] leading-4 font-medium text-ink-muted">
              {isFocus ? `${FOCUS_MINUTES} min added to the card` : "Ready for another?"}
            </div>
          </div>
          <button type="button" onClick={stop} aria-label="Close the timer" className="flex size-8 items-center justify-center rounded-lg text-ink-muted hover:bg-ghost-hover">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {timer.card && <div className="line-clamp-2 text-[13px] leading-[18px] font-medium">{timer.card.title}</div>}
        <div className="flex gap-[6px]">
          {timer.card && (
            <button type="button" className={SMALL_BUTTON} onClick={again}>
              Another 25
            </button>
          )}
          {isFocus && (
            <button type="button" className={SMALL_BUTTON} onClick={takeBreak}>
              5-min break
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Focus timer" className="flex flex-col gap-[10px] rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center gap-[10px]">
        <Ring size={40} fraction={leftMs / timer.totalMs} stroke="var(--color-accent)" track="var(--color-column)" />
        <div className="min-w-0 flex-1">
          <div className="text-[12px] leading-4 font-medium text-ink-muted">{label}</div>
          <div role="timer" aria-live="off" className="text-[20px] leading-6 font-semibold tracking-[-0.01em] tabular-nums">
            {clock(leftMs)}
          </div>
        </div>
      </div>
      {timer.card && <div className="line-clamp-2 text-[13px] leading-[18px] font-medium">{timer.card.title}</div>}
      <div className="flex gap-[6px]">
        <button type="button" className={SMALL_BUTTON} onClick={timer.endsAt ? pause : resume}>
          {timer.endsAt ? "Pause" : "Resume"}
        </button>
        <button type="button" className={SMALL_BUTTON} onClick={stop}>
          Stop
        </button>
      </div>
    </section>
  );
}

/** The timer as a pill above the tab bar, on a phone. */
export function FocusPill() {
  const { timer, leftMs, pause, resume, stop, again, takeBreak } = useFocus();
  if (!timer) return null;
  const pill =
    "fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex rounded-2xl bg-ink text-canvas shadow-[0_12px_32px_rgba(16,24,40,0.24)] md:hidden";
  const pillButton = "flex h-11 flex-1 items-center justify-center rounded-xl bg-canvas/20 text-[15px] font-semibold";

  if (timer.finished) {
    const isFocus = timer.kind === "focus";
    return (
      <div role="status" data-focus-pill className={`${pill} flex-wrap items-center gap-2 p-3`}>
        <span className="flex-[1_1_100%] text-[14px] font-semibold">
          {isFocus ? `Focus done · ${FOCUS_MINUTES} min added to the card` : "Break over"}
        </span>
        {timer.card && (
          <button type="button" className={pillButton} onClick={again}>
            Another 25
          </button>
        )}
        {isFocus ? (
          <button type="button" className={pillButton} onClick={takeBreak}>
            5-min break
          </button>
        ) : (
          <button type="button" className={pillButton} onClick={stop}>
            Close
          </button>
        )}
      </div>
    );
  }

  return (
    <div role="timer" aria-label="Focus timer" data-focus-pill className={`${pill} h-14 items-center gap-[10px] pr-1 pl-3`}>
      <Ring size={32} fraction={leftMs / timer.totalMs} stroke="var(--color-accent)" track="rgb(127 127 127 / 0.35)" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[12px] leading-4 opacity-75">{timer.card?.title ?? "Break"}</span>
        <span className="text-[18px] leading-[22px] font-semibold tabular-nums">{clock(leftMs)}</span>
      </div>
      <button
        type="button"
        onClick={timer.endsAt ? pause : resume}
        aria-label={timer.endsAt ? "Pause" : "Resume"}
        className="flex size-11 flex-none items-center justify-center rounded-[10px]"
      >
        {timer.endsAt ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" />}
      </button>
      <button type="button" onClick={stop} aria-label="Stop" className="flex size-11 flex-none items-center justify-center rounded-[10px]">
        <Square size={18} fill="currentColor" aria-hidden="true" />
      </button>
    </div>
  );
}
