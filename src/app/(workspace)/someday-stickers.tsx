"use client";

import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";
import { SunIcon } from "@/components/card-tile";
import { answered } from "@/lib/answered";
import { cardsText } from "@/lib/cards/card-moves";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { TOAST_MS } from "@/lib/undo-last";
import type { SomedayCard } from "@/server/someday";
import { bringToTodayAction, undoBringToTodayAction } from "./someday-actions";

/**
 * The Someday cards as stickers in a row: the board's colour as a dot, the title (cut short with an
 * ellipsis) and a sun. The sun puts the card in today's My Day and moves it to its board's first
 * to-do column; the sticker leaves at once and comes back if My Day is full.
 */
export function SomedayStickers({ cards }: { cards: SomedayCard[] }) {
  const [gone, leave] = useOptimistic<string[], string>([], (current, id) => [...current, id]);

  function bring(card: SomedayCard) {
    startTransition(async () => {
      leave(card.id);
      const { reason, moveId } = await answered(bringToTodayAction(card.id), { moveId: null });
      if (reason) toast(reason);
      else
        toast(`${cardsText([card.title])} is in My Day`, {
          duration: TOAST_MS,
          action: moveId === null ? undefined : { label: "Undo", onClick: () => putBack(card.id, moveId) },
        });
    });
  }

  function putBack(cardId: string, moveId: number) {
    startTransition(async () => {
      const { reason } = await answered(undoBringToTodayAction(cardId, moveId));
      if (reason) toast.error(reason);
    });
  }

  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-2 gap-y-[10px] px-[2px] py-1">
      {cards
        .filter((card) => !gone.includes(card.id))
        .map((card) => (
          <li
            key={card.id}
            title={`${card.title} · ${card.board.name}`}
            className="inline-flex h-[42px] max-w-full min-w-0 items-center gap-2 rounded-full bg-surface pr-[6px] pl-[14px] text-[13px] font-medium whitespace-nowrap shadow-sticker"
          >
            <span aria-hidden="true" className={`size-2 flex-none rounded-[3px] ${BOARD_COLOUR_CLASSES[card.board.colour].mark}`} />
            <span className="min-w-0 truncate">
              {card.title}
              <span className="sr-only">, on {card.board.name}</span>
            </span>
            <button
              type="button"
              onClick={() => bring(card)}
              aria-label={`Bring “${card.title}” to today`}
              className="group -my-px -mr-[7px] flex size-11 flex-none items-center justify-center rounded-full focus-visible:outline-none"
            >
              <span className="flex size-[30px] items-center justify-center rounded-full bg-sticker-sun text-sticker-sun-ink group-hover:brightness-95 group-focus-visible:shadow-[0_0_0_3px_var(--color-accent-ring)]">
                <SunIcon size={15} />
              </span>
            </button>
          </li>
        ))}
    </ul>
  );
}
