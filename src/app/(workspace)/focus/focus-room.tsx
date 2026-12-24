"use client";

import { ArrowLeft, Check, Pause, Play, Square } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent } from "react";
import { toast } from "sonner";
import { placeBefore } from "@/components/focus/focus-place";
import { useFocus } from "@/components/focus/focus-provider";
import { useSoundChoice } from "@/components/focus/use-garden-sounds";
import { answered } from "@/lib/answered";
import type { BoardColour } from "@/lib/boards/colours";
import { isDialogOpen } from "@/lib/dialogs";
import { clock, FOCUS_MINUTES, type FocusCard } from "@/lib/focus/timer";
import { TOAST_MS } from "@/lib/undo-last";
import { finishCardAction } from "../card-actions";
import { Downpour } from "../garden-weather";
import { LivingGarden } from "../living-garden";
import { BoardIcon } from "../workspace-nav";
import { RoomSounds } from "./room-sounds";
import { RoomSpout } from "./room-spout";
import { RoomSteps } from "./room-steps";
import "./focus-room.css";

export type Offered = Required<FocusCard> & { icon: string | null; colour: BoardColour };

const PLAIN =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-sky-field-line bg-sky-field px-5 text-[15px] font-semibold text-on-sky hover:bg-sky-row-hover";
const MAIN =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-on-sky px-6 text-[15px] font-semibold text-[var(--fr-on-ink)] hover:opacity-90";

/**
 * The focus room. One brush stroke goes round as the time passes, with the time in it; under it,
 * the card in hand and its next steps. The garden's sounds change the garden too: it rains, the
 * wind gets up, the bamboo spout fills. Space pauses, Esc leaves; the timer goes on without the
 * room.
 */
export function FocusRoom({
  served,
  timeZone,
  isPlanned,
  offered,
}: {
  served: number;
  timeZone: string;
  /** The offered cards are today's plan; otherwise they are what is in progress. */
  isPlanned: boolean;
  offered: Offered[];
}) {
  const router = useRouter();
  const { timer, isRead, leftMs, start, pause, resume, stop, takeBreak } = useFocus();
  const [{ on, hushed }] = useSoundChoice();
  const heard = hushed ? [] : on;
  const isRunning = Boolean(timer?.endsAt);
  const leave = () => router.push(placeBefore());

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isDialogOpen()) return;
    if (event.key === "Escape") leave();
    if (event.key === " " && event.target === document.body && timer && !timer.finished) {
      event.preventDefault();
      if (isRunning) pause();
      else resume();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  useScreenAwake(isRunning);

  function finishCard(card: FocusCard) {
    stop();
    startTransition(async () => {
      const { reason } = await answered(finishCardAction(card.id, true));
      if (reason) {
        toast.error(reason);
        return;
      }
      toast(`Done: ${card.title}`, {
        duration: TOAST_MS,
        action: {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const undone = await answered(finishCardAction(card.id, false));
              if (undone.reason) toast.error(undone.reason);
            }),
        },
      });
    });
  }

  const gone = timer ? 1 - leftMs / timer.totalMs : 0;

  return (
    <div data-focus-room data-on-sky className="fr">
      <div aria-hidden="true" className={`fr-garden ${heard.includes("wind") ? "fr-windy" : ""}`}>
        <LivingGarden served={served} timeZone={timeZone} />
        {heard.includes("stream") && <RoomSpout />}
      </div>
      {heard.includes("rain") && <Downpour />}

      <header className="flex items-start gap-3">
        <button
          type="button"
          onClick={leave}
          aria-label="Leave the focus room"
          className="flex size-11 flex-none items-center justify-center rounded-full text-on-sky hover:bg-sky-row-hover"
        >
          <ArrowLeft size={22} strokeWidth={2} aria-hidden="true" />
        </button>
        <RoomSounds />
      </header>

      <div className="fr-middle">
        <div className={`fr-enso ${timer?.kind === "break" ? "fr-break" : ""}`}>
          <i className="fr-track" />
          {/* A break takes the stroke back up, so the page is clean for the next one. */}
          <i className="fr-ink" style={{ "--drawn": timer?.kind === "break" ? 1 - gone : gone } as React.CSSProperties} />
          <div className="flex flex-col items-center">
            <span role="timer" aria-live="off" className="font-display text-[56px] leading-[60px] font-semibold tracking-[-0.03em] tabular-nums md:text-[68px] md:leading-[72px]">
              {isRead ? clock(timer ? leftMs : FOCUS_MINUTES * 60_000) : "\u00a0"}
            </span>
            <span role="status" className="text-[14px] leading-5 font-medium text-on-sky-soft">
              {!timer
                ? isRead && "Ready"
                : timer.finished
                  ? timer.kind === "break" ? "Break over" : "Time’s up"
                  : timer.kind === "break"
                    ? isRunning ? "Break" : "Break, paused"
                    : isRunning ? "Focusing" : "Paused"}
            </span>
          </div>
        </div>

        {!isRead ? null : !timer ? (
          <Choosing offered={offered} isPlanned={isPlanned} onStart={start} />
        ) : (
          <div key={`${timer.card?.id}-${timer.finished}`} className="arrive-soft flex w-full flex-col items-center gap-5">
            {timer.card && (
              <h1 className="m-0 max-w-[560px] text-center font-display text-[22px] leading-7 font-semibold tracking-[-0.01em] text-balance md:text-[26px] md:leading-8">
                {timer.card.href ? (
                  <Link href={timer.card.href} className="rounded-md hover:underline hover:underline-offset-4">
                    {timer.card.title}
                  </Link>
                ) : (
                  timer.card.title
                )}
              </h1>
            )}
            {timer.finished && timer.kind === "focus" && timer.card && (
              <p className="m-0 -mt-3 text-[14px] text-on-sky-soft">{FOCUS_MINUTES} minutes added to the card.</p>
            )}
            {timer.kind === "focus" && !timer.finished && timer.card && <RoomSteps key={timer.card.id} cardId={timer.card.id} />}
            <div className="flex flex-wrap items-center justify-center gap-[10px]">
              {timer.finished ? (
                <>
                  <button type="button" className={MAIN} onClick={timer.kind === "focus" ? takeBreak : () => start(timer.card)}>
                    {timer.kind === "focus" ? "5-minute break" : `Another ${FOCUS_MINUTES}`}
                  </button>
                  {timer.kind === "focus" && (
                    <button type="button" className={PLAIN} onClick={() => start(timer.card)}>
                      Another {FOCUS_MINUTES}
                    </button>
                  )}
                </>
              ) : (
                <button type="button" className={MAIN} onClick={isRunning ? pause : resume}>
                  {isRunning ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
                  {isRunning ? "Pause" : "Resume"}
                </button>
              )}
              {timer.card && timer.kind === "focus" && (
                <button type="button" className={PLAIN} onClick={() => finishCard(timer.card!)}>
                  <Check size={18} strokeWidth={2.4} aria-hidden="true" />
                  Card done
                </button>
              )}
              <button type="button" className={PLAIN} onClick={stop}>
                {!timer.finished && <Square size={15} fill="currentColor" aria-hidden="true" />}
                {timer.finished ? "Something else" : "Stop"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** What to spend the next twenty-five minutes on. */
function Choosing({
  offered,
  isPlanned,
  onStart,
}: {
  offered: Offered[];
  isPlanned: boolean;
  onStart: (card: FocusCard | null) => void;
}) {
  return (
    <section className="arrive-soft flex w-full max-w-[440px] flex-col items-center gap-4">
      <h1 className="m-0 text-center font-display text-[22px] leading-7 font-semibold tracking-[-0.01em] md:text-[26px] md:leading-8">
        What are the next {FOCUS_MINUTES} minutes for?
      </h1>
      {offered.length > 0 && (
        <ul aria-label={isPlanned ? "Today’s cards" : "Cards in progress"} className="m-0 flex w-full list-none flex-col gap-2 p-0">
          {offered.map(({ icon, colour, ...card }) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => onStart(card)}
                className="group/offer flex min-h-12 w-full items-center gap-[10px] rounded-2xl border border-sky-field-line bg-sky-field px-4 py-2 text-left text-[15px] font-medium text-on-sky backdrop-blur-md hover:bg-sky-row-current"
              >
                <BoardIcon icon={icon} colour={colour} />
                <span className="line-clamp-2 min-w-0 flex-1">{card.title}</span>
                <Play
                  size={14}
                  fill="currentColor"
                  aria-hidden="true"
                  className="flex-none opacity-0 transition-opacity group-hover/offer:opacity-100 group-focus-visible/offer:opacity-100"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={offered.length > 0 ? PLAIN : MAIN} onClick={() => onStart(null)}>
        {offered.length > 0 ? "Something not on a card" : "Start"}
      </button>
    </section>
  );
}

/** Keeps a phone on a desk from going dark while the time runs. */
function useScreenAwake(isRunning: boolean) {
  useEffect(() => {
    if (!isRunning || !("wakeLock" in navigator)) return;
    let isOver = false;
    let held: WakeLockSentinel | null = null;
    // A browser lets go whenever the page is hidden, so it is asked again on the way back.
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      // Refused on a low battery, which is the device's call.
      const lock = await navigator.wakeLock.request("screen").catch(() => null);
      if (isOver) void lock?.release();
      else held = lock;
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      isOver = true;
      document.removeEventListener("visibilitychange", ask);
      void held?.release();
    };
  }, [isRunning]);
}
