"use client";

import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";
import { SunIcon } from "@/components/card-tile";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES, type BoardColour } from "@/lib/boards/colours";
import type { LeftOpenChoice } from "@/server/my-day";
import { settleLeftOpenAction } from "./left-open-actions";
import { useSendToSomeday } from "./someday-question";

export type LeftOpenCard = { id: string; title: string; colour: BoardColour; meta: string };

// Each choice is a button in the grey tray Close the day uses. The tap area reaches 44px tall.
const CHOICE =
  "relative flex h-8 flex-1 cursor-pointer items-center justify-center gap-[5px] rounded-[9px] px-3 text-[12px] font-semibold whitespace-nowrap text-ink-muted outline-offset-1 after:absolute after:inset-x-0 after:-inset-y-1.5 hover:bg-segment-on hover:text-ink hover:shadow-segment-on focus-visible:outline-2 focus-visible:outline-accent";

/**
 * "Still open from yesterday": the picks of a recent day that was not closed and whose cards are
 * still open, right above today's picks. Each card goes back on today's My Day, to its board's
 * Someday column, or is let go (the card stays on its board); Bring all to today picks them in
 * order until My Day is full. Nothing moves until a button is pressed, and the strip goes once
 * nothing is left.
 */
export function LeftOpen({ title, hint, cards }: { title: string; hint: string; cards: LeftOpenCard[] }) {
  const [settled, hide] = useOptimistic<string[], string[]>([], (now, ids) => [...now, ...ids]);
  const { sendToSomeday, question } = useSendToSomeday();
  const shown = cards.filter((card) => !settled.includes(card.id));

  function settle(chosen: LeftOpenCard[], choice: LeftOpenChoice) {
    startTransition(async () => {
      hide(chosen.map((card) => card.id));
      const { reason, didNotFit } = await answered(
        settleLeftOpenAction(chosen.map((card) => ({ card: card.id, choice }))),
        { didNotFit: [] },
      );
      if (reason) toast.error(reason);
      else if (didNotFit.length > 0) toast("My Day holds three. Take one off to add another.");
    });
  }

  // Someday moves the card first (asking for a Someday column when its board has none), then lets
  // the pick go. "Keep it" leaves both where they are.
  function someday(card: LeftOpenCard) {
    void sendToSomeday(card.id, { onSent: () => settle([card], "let_go") });
  }

  if (shown.length === 0) return question;

  return (
    <section aria-labelledby="left-open" className="flex flex-col gap-2 md:gap-[14px]">
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-1">
        <h2 id="left-open" className="m-0 font-display text-[20px] leading-[26px] font-semibold tracking-[-0.02em]">
          {title}
        </h2>
        <span className="text-[13px] font-normal text-ink-muted max-md:hidden">{hint}</span>
        {shown.length > 1 && (
          <button
            type="button"
            onClick={() => settle(shown, "today")}
            aria-label="Bring all to today"
            className="ml-auto flex h-8 items-center gap-[6px] rounded-[9px] border border-line bg-surface px-3 text-[13px] font-semibold text-ink outline-offset-2 hover:bg-soft focus-visible:outline-2 focus-visible:outline-accent"
          >
            <SunIcon size={14} />
            Bring all<span className="max-md:hidden">&nbsp;to today</span>
          </button>
        )}
      </div>
      <ul className="m-0 list-none rounded-xl border border-card-line bg-surface px-[14px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:px-4">
        {shown.map((card) => (
          <li
            key={card.id}
            className="flex flex-wrap items-center gap-[10px] py-3 not-first:shadow-[0_-1px_0_var(--color-line)] md:flex-nowrap md:gap-[14px]"
          >
            <div className="min-w-0 flex-[1_1_100%] md:flex-1">
              <p className="m-0 text-[14px] leading-5 font-medium text-ink [overflow-wrap:anywhere]">{card.title}</p>
              <p className="m-0 mt-[3px] flex items-center gap-[6px] text-[12px] leading-4 font-medium text-ink-muted">
                <span aria-hidden="true" className={`size-2 flex-none rounded-[3px] ${BOARD_COLOUR_CLASSES[card.colour].mark}`} />
                {card.meta}
              </p>
            </div>
            <div
              role="group"
              aria-label={card.title}
              className="flex w-full flex-none gap-[2px] rounded-xl bg-segments p-[3px] md:w-auto"
            >
              <button type="button" className={CHOICE} onClick={() => settle([card], "today")}>
                <SunIcon size={14} />
                Today
              </button>
              <button type="button" className={CHOICE} onClick={() => someday(card)}>
                Someday
              </button>
              <button type="button" className={CHOICE} onClick={() => settle([card], "let_go")}>
                Let it go
              </button>
            </div>
          </li>
        ))}
      </ul>
      {question}
    </section>
  );
}
