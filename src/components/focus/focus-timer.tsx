"use client";

import { Maximize2, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { clock, FOCUS_MINUTES, type Timer } from "@/lib/focus/timer";
import { rememberPlace } from "./focus-place";
import { useFocus } from "./focus-provider";
import { useSoundChoice } from "./use-garden-sounds";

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

const ICON_BUTTON =
  "flex size-8 flex-none items-center justify-center rounded-lg text-ink-muted hover:bg-ghost-hover hover:text-ink";

/** What a finished timer says under its heading. */
function outcome(timer: Timer): string {
  if (timer.kind === "break") return "Ready for another?";
  return timer.card ? `${FOCUS_MINUTES} min added to the card` : `${FOCUS_MINUTES} quiet minutes`;
}

/** Hushes the garden's sounds and brings them back, wherever the timer shows. */
function HushButton() {
  const [choice, setChoice] = useSoundChoice();
  if (choice.on.length === 0) return null;
  return (
    <button
      type="button"
      aria-label={choice.hushed ? "Play the sounds" : "Hush the sounds"}
      onClick={() => setChoice((now) => ({ ...now, hushed: !now.hushed }))}
      className={ICON_BUTTON}
    >
      {choice.hushed ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
    </button>
  );
}

/** The timer in the sidebar's foot, on a desktop. */
export function FocusWidget() {
  const { timer, leftMs, start, pause, resume, stop, takeBreak } = useFocus();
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
            <div className="text-[12px] leading-4 font-medium text-ink-muted">{outcome(timer)}</div>
          </div>
          <button type="button" onClick={stop} aria-label="Close the timer" className={ICON_BUTTON}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {timer.card && <div className="line-clamp-2 text-[13px] leading-[18px] font-medium">{timer.card.title}</div>}
        <div className="flex gap-[6px]">
          <button type="button" className={SMALL_BUTTON} onClick={() => start(timer.card)}>
            Another {FOCUS_MINUTES}
          </button>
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
        <div className="-mr-1 flex self-start">
          <HushButton />
          <Link href="/focus" onClick={rememberPlace} aria-label="Open the focus room" title="Open the focus room" className={ICON_BUTTON}>
            <Maximize2 size={15} aria-hidden="true" />
          </Link>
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
  const { timer, leftMs, start, pause, resume, stop, takeBreak } = useFocus();
  if (!timer) return null;
  const pill =
    "steps-aside fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex rounded-2xl bg-ink text-canvas shadow-[0_12px_32px_rgba(16,24,40,0.24)] md:hidden";
  const pillButton = "flex h-11 flex-1 items-center justify-center rounded-xl bg-canvas/20 text-[15px] font-semibold";

  if (timer.finished) {
    const isFocus = timer.kind === "focus";
    return (
      <div role="status" data-focus-pill className={`${pill} flex-wrap items-center gap-2 p-3`}>
        <span className="flex-[1_1_100%] text-[14px] font-semibold">
          {isFocus ? `Focus done · ${outcome(timer)}` : "Break over"}
        </span>
        <button type="button" className={pillButton} onClick={() => start(timer.card)}>
          Another {FOCUS_MINUTES}
        </button>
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
    <div role="group" aria-label="Focus timer" data-focus-pill className={`${pill} h-14 items-center pr-1`}>
      <Link href="/focus" onClick={rememberPlace} aria-label="Open the focus room" className="flex h-full min-w-0 flex-1 items-center gap-[10px] rounded-2xl pl-3">
        <Ring size={32} fraction={leftMs / timer.totalMs} stroke="var(--color-accent)" track="rgb(127 127 127 / 0.35)" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[12px] leading-4 opacity-75">{timer.card?.title ?? (timer.kind === "break" ? "Break" : "Focus")}</span>
          <span role="timer" aria-live="off" className="text-[18px] leading-[22px] font-semibold tabular-nums">{clock(leftMs)}</span>
        </span>
      </Link>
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
