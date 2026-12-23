"use client";

import { Check, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FIELD } from "@/components/drawer";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { shortDay } from "@/lib/calendar/calendar";
import { AFTER_DAYS, AFTER_QUICK_PICKS, afterNext } from "@/lib/cards/repeats";

/**
 * An "after it's done" card's days: a stepper with quick picks, when it is next back, and the
 * last days it was done. Steps save once they settle, so a run of taps is one change.
 */
export function AfterDone({
  days,
  comesBackOn,
  lastDone,
  today,
  onDays,
}: {
  days: number;
  comesBackOn: string | null;
  lastDone: string[];
  today: string;
  onDays: (days: number) => void;
}) {
  const [shown, setShown] = useState(days);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; days: number } | null>(null);
  const save = useRef(onDays);
  const next = afterNext({ days: shown, comesBackOn }, today);

  useEffect(() => {
    save.current = onDays;
  });

  // A step still waiting when the panel closes is saved then.
  useEffect(
    () => () => {
      const waiting = pending.current;
      if (!waiting) return;
      clearTimeout(waiting.timer);
      save.current(waiting.days);
    },
    [],
  );

  function pick(value: number, settle: boolean) {
    const clamped = Math.min(AFTER_DAYS.max, Math.max(AFTER_DAYS.min, value));
    setShown(clamped);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
    if (clamped === days) return;
    if (!settle) return save.current(clamped);
    pending.current = {
      days: clamped,
      timer: setTimeout(() => {
        pending.current = null;
        save.current(clamped);
      }, 600),
    };
  }

  const step =
    "flex size-11 items-center justify-center text-ink-soft disabled:text-ink-faint enabled:hover:text-ink";
  return (
    <>
      <div className="mt-[2px] rounded-2xl bg-linear-160 from-after-from to-after-to p-4">
        <div className="flex flex-wrap items-center gap-[10px] text-[14px] font-semibold text-ink lg:gap-3 lg:text-[15px]">
          Comes back
          <span className="inline-flex h-11 items-center rounded-[14px] bg-surface shadow-[inset_0_0_0_1px_var(--color-line)]">
            <button
              type="button"
              aria-label="One day sooner"
              disabled={shown <= AFTER_DAYS.min}
              onClick={() => pick(shown - 1, true)}
              className={step}
            >
              <Minus size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
            <output aria-live="polite" className="min-w-10 text-center font-display text-[20px] font-semibold">
              {shown}
            </output>
            <button
              type="button"
              aria-label="One day later"
              disabled={shown >= AFTER_DAYS.max}
              onClick={() => pick(shown + 1, true)}
              className={step}
            >
              <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </span>
          {shown === 1 ? "day" : "days"} after<span className="max-lg:hidden"> you tick it</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-[6px]">
          {AFTER_QUICK_PICKS.map((quick) => (
            <button
              key={quick.days}
              type="button"
              aria-pressed={shown === quick.days}
              onClick={() => pick(quick.days, false)}
              className={`relative flex h-8 items-center rounded-full px-3 text-[12px] font-semibold before:absolute before:inset-x-0 before:-inset-y-[6px] ${shown === quick.days ? "bg-ink text-surface" : "bg-surface/75 text-ink-soft hover:text-ink"}`}
            >
              {quick.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] font-normal text-after-hint">Miss a week and it just waits. It never piles up.</p>
      </div>
      <div className="mt-1 flex items-center gap-3 rounded-xl bg-next px-4 py-[14px] text-[14px] font-medium text-next-ink lg:mt-[10px]">
        <PixelIcon name="sprout" scale={2} />
        {next.ready ? (
          <p>
            <span className="max-lg:hidden">Ready now. </span>Tick it and it&rsquo;s back <b>{next.back}</b>.
          </p>
        ) : (
          <p>
            <b>{next.back}</b>.
          </p>
        )}
      </div>
      {lastDone.length > 0 && (
        <div className="mt-[14px] flex flex-col gap-3">
          <span className={FIELD.label}>Last done</span>
          <ul className="flex flex-col gap-2">
            {lastDone.map((day) => (
              <li key={day} className="flex items-center gap-[10px] text-[14px] font-medium text-ink-soft">
                <span className="flex size-[22px] flex-none items-center justify-center rounded-full bg-done-fill text-surface">
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                </span>
                {shortDay(day)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
