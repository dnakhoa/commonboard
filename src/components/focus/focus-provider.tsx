"use client";

import { usePathname } from "next/navigation";
import { createContext, startTransition, Suspense, use, useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { logFocusAction } from "@/app/(workspace)/card-actions";
import { answered } from "@/lib/answered";
import {
  finishTimer,
  FOCUS_MINUTES,
  type FocusCard,
  pauseTimer,
  readTimer,
  resumeTimer,
  startTimer,
  type Timer,
  timeLeft,
} from "@/lib/focus/timer";
import { keptHere } from "@/lib/kept-here";
import { useGardenSounds } from "./use-garden-sounds";

type FocusApi = {
  timer: Timer | null;
  /** False on the server and for the page's first moment, before the browser's timer can be known. */
  isRead: boolean;
  /** Milliseconds left, read on each tick. */
  leftMs: number;
  /** Twenty-five minutes on a card, or on nothing in particular. */
  start: (card: FocusCard | null) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  takeBreak: () => void;
};

const FocusContext = createContext<FocusApi | null>(null);

const noChanges = () => () => {};

export function useFocus(): FocusApi {
  const api = use(FocusContext);
  if (!api) throw new Error("useFocus is used outside FocusProvider.");
  // A part of the page that streams in wakes up after the provider has read its timer. It has to
  // begin as the server drew it, which was with none.
  const isRead = useSyncExternalStore(
    noChanges,
    () => true,
    () => false,
  );
  return isRead ? api : { ...api, isRead, timer: null, leftMs: 0 };
}

/** The timer is kept in the browser, so it carries across pages, reloads and tabs. */
const kept = keptHere("commonboard:focus");
const keep = (timer: Timer | null) => kept.write(timer && JSON.stringify(timer));

/**
 * Runs the focus timer for every page in the workspace: twenty-five minutes on a card, then a soft
 * chime, the time written to the card's history, and a choice of another twenty-five or a
 * five-minute break. The garden's sounds play while it runs, and whenever the focus room is open.
 */
export function FocusProvider({ children }: { children: React.ReactNode }) {
  const raw = useSyncExternalStore(kept.subscribe, kept.read, () => null);
  const timer = readTimer(raw);
  // The clock is read on ticks, never while rendering: null until the first tick after a page loads.
  const [now, setNow] = useState<number | null>(null);
  const isRunning = Boolean(timer?.endsAt);

  useEffect(() => {
    if (!isRunning) return;
    const read = () => setNow(Date.now());
    const first = window.setTimeout(read, 0);
    const tick = window.setInterval(read, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
    };
  }, [isRunning]);

  // Time's up: chime, and write a focus's minutes to its card.
  useEffect(() => {
    if (!timer?.endsAt || now === null || timer.endsAt > now) return;
    // Every open tab counts down. The first to get here finishes it; the others only show it.
    if (kept.read() !== raw) return;
    keep(finishTimer(timer));
    chime();
    if (timer.kind === "break" || !timer.card) return;
    const cardId = timer.card.id;
    startTransition(async () => {
      const { reason } = await answered(logFocusAction(cardId, FOCUS_MINUTES));
      if (reason) toast.error(reason);
    });
  }, [timer, now, raw]);

  function set(next: Timer | null) {
    setNow(Date.now());
    keep(next);
  }

  const api: FocusApi = {
    timer,
    isRead: true,
    leftMs: timer ? timeLeft(timer, now) : 0,
    start: (card) => set(startTimer("focus", card, Date.now())),
    pause: () => timer && set(pauseTimer(timer, Date.now())),
    resume: () => timer && set(resumeTimer(timer, Date.now())),
    stop: () => set(null),
    takeBreak: () => set(startTimer("break", timer?.card ?? null, Date.now())),
  };

  return (
    <FocusContext value={api}>
      {/* It reads the address, which a page drawn ahead of time doesn't have yet. */}
      <Suspense>
        <GardenSounds isRunning={isRunning} />
      </Suspense>
      {children}
    </FocusContext>
  );
}

/** Plays the garden's sounds while a timer runs, and whenever the focus room is open. */
function GardenSounds({ isRunning }: { isRunning: boolean }) {
  useGardenSounds(usePathname() === "/focus" || isRunning);
  return null;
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
