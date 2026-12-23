"use client";

import type { PointerEvent } from "react";
import { CardTile } from "@/components/card-tile";
import { cardPath } from "@/lib/boards/board-link";
import { dueChoices, isOverdue, shortDay } from "@/lib/calendar/calendar";
import { cardFace } from "@/lib/cards/card-face";
import type { WorkCard } from "@/server/work";

/** One still being added: it has no page to open and no day to change yet. */
export const isNew = (card: WorkCard) => card.id.startsWith("new-");

/**
 * A card on the calendar: the app's one tile. Pressing it opens the card on its board; dragging it
 * gives it another day, and so does its ⋯ menu.
 */
export function CalendarCard({
  card,
  today,
  timeZone,
  compact = false,
  named = "board",
  isChanging = false,
  onDue,
  onPress,
  className = "",
}: {
  card: WorkCard;
  today: string;
  timeZone: string;
  compact?: boolean;
  /** What its chip says: only the column, where there is little room, or the board with it. */
  named?: "column" | "board";
  isChanging?: boolean;
  onDue?: (card: WorkCard, day: string | null) => void;
  onPress?: (event: PointerEvent<HTMLElement>, cardId: string) => void;
  className?: string;
}) {
  const fixed = isNew(card);
  const isDone = card.column.type === "done";
  const plain = cardFace(card, card.column, timeZone);
  // On the calendar the day is the place, so an open card's line only says that it's late.
  const late = isOverdue(card, today) ? ({ kind: "overdue", label: `Was due ${shortDay(card.dueOn!)}` } as const) : null;
  const face = plain.meta?.kind === "due" ? { ...plain, meta: late } : plain;
  const { icon, colour, name } = card.board;

  return (
    <div
      data-card-id={card.id}
      onPointerDown={fixed || !onPress ? undefined : (event) => onPress(event, card.id)}
      className={`cal-card ${className}`}
    >
      <CardTile
        compact={compact}
        title={card.title}
        face={face}
        href={fixed ? undefined : cardPath(card.board, card.id)}
        pending={fixed}
        moving={isChanging}
        where={
          named === "board"
            ? { icon, colour, label: isDone ? name : `${name} · ${card.column.name}` }
            : isDone
              ? undefined
              : { icon, colour, label: card.column.name }
        }
        dueTo={
          fixed || !onDue
            ? undefined
            : {
                choices: dueChoices(today)
                  .filter((choice) => choice.day !== card.dueOn)
                  .map((choice) => ({ ...choice, hint: choice.day ? shortDay(choice.day) : "" })),
                onPick: (day) => onDue(card, day),
              }
        }
      />
    </div>
  );
}
