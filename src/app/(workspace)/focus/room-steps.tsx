"use client";

import { startTransition, useCallback, useEffect, useOptimistic, useState } from "react";
import { toast } from "sonner";
import { answered } from "@/lib/answered";
import type { ChecklistItem } from "@/server/cards";
import { cardDetailsAction, setChecklistItemDoneAction } from "../card-actions";

/** How many steps show at once: enough to see where this is going, few enough to stay on one. */
const SHOWN = 3;

/** The card's next steps, from its checklist. A ticked one is struck through, then makes room. */
export function RoomSteps({ cardId }: { cardId: string }) {
  const [saved, setSaved] = useState<ChecklistItem[] | "failed" | null>(null);
  const [items, tick] = useOptimistic(saved, (now, id: string) =>
    Array.isArray(now) ? now.map((item) => (item.id === id ? { ...item, done: true } : item)) : now,
  );
  // Ticked here, so it stays in its place until it has been seen to be ticked.
  const [leaving, setLeaving] = useState<string[]>([]);

  const read = useCallback(
    () =>
      cardDetailsAction(cardId).then(
        (details) => setSaved(details?.checklist ?? []),
        () => setSaved((now) => now ?? "failed"),
      ),
    [cardId],
  );
  useEffect(() => {
    void read();
  }, [read]);

  if (items === null) return null;
  if (items === "failed") {
    return (
      <p className="m-0 text-[14px] text-on-sky-soft">
        Couldn’t load the card’s steps.{" "}
        <button type="button" onClick={() => void read()} className="min-h-11 font-semibold text-on-sky underline underline-offset-4">
          Try again
        </button>
      </p>
    );
  }

  const next = items.filter((item) => !item.done || leaving.includes(item.id));
  if (next.length === 0) return null;

  function done(item: ChecklistItem) {
    setLeaving((now) => [...now, item.id]);
    window.setTimeout(() => setLeaving((now) => now.filter((id) => id !== item.id)), 900);
    startTransition(async () => {
      tick(item.id);
      const { reason } = await answered(setChecklistItemDoneAction(item.id, true));
      if (reason) toast.error(reason);
      await read();
    });
  }

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-1">
      <ul aria-label="Next steps" className="m-0 flex list-none flex-col gap-2 p-0">
        {next.slice(0, SHOWN).map((item) => (
          <li key={item.id} className="arrive-soft">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.done}
              disabled={item.done}
              onClick={() => done(item)}
              className="flex min-h-11 w-full items-center gap-3 rounded-2xl border border-sky-field-line bg-sky-field px-4 py-2 text-left text-[14px] font-medium text-on-sky backdrop-blur-md not-disabled:hover:bg-sky-row-hover"
            >
              <span
                className={`flex size-5 flex-none items-center justify-center rounded-full border-2 transition-colors ${item.done ? "done-pop border-done-fill bg-done-fill text-surface" : "border-on-sky-faint text-transparent"}`}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${item.done ? "line-through opacity-60" : ""}`}>{item.text}</span>
            </button>
          </li>
        ))}
      </ul>
      {next.length > SHOWN && <p className="m-0 text-center text-[13px] text-on-sky-soft">{next.length - SHOWN} more after these</p>}
    </div>
  );
}
