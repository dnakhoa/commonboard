"use client";

import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import { shortDay } from "@/lib/calendar/calendar";
import {
  type CardDays,
  daysAfter,
  daysText,
  type Grip,
  sameDays,
  TIMELINE_DAYS,
  timelineMark,
} from "@/lib/timeline/timeline";
import type { Card } from "@/server/cards";
import { followPointer } from "@/components/drag/follow-pointer";

const BAR: Record<ColumnType, { bg: string; ink: string; edge: string }> = {
  todo: { bg: "var(--color-bar-todo)", ink: "var(--color-ink-soft)", edge: "var(--color-line)" },
  doing: { bg: "var(--color-bar-doing)", ink: "var(--color-accent-ink)", edge: "transparent" },
  waiting: { bg: "var(--color-bar-waiting)", ink: "var(--color-ink)", edge: "transparent" },
  done: { bg: "var(--color-bar-done)", ink: "var(--color-done)", edge: "transparent" },
  set_aside: { bg: "var(--color-bar-todo)", ink: "var(--color-ink-muted)", edge: "var(--color-line)" },
};

/** How long after the last arrow key the new days are saved, so a run of presses is one change. */
const SETTLE_MS = 700;

/** Where a run of days sits across the window, in percent. */
export function across(from: number, to: number): { left: string; width: string } {
  return { left: `${(100 * from) / TIMELINE_DAYS}%`, width: `${(100 * (to - from)) / TIMELINE_DAYS}%` };
}

/**
 * A card on the timeline. The mouse moves it along the days, or pulls one of its ends; it snaps to
 * whole days and says what they would be. Pressing it opens the card. With the keyboard the arrows
 * move it a day at a time, Shift and an arrow its due day, Alt and an arrow its start; Esc puts it
 * back. A finger only presses it, since a drag there scrolls the page: the card's own fields change
 * its days.
 */
export function TimelineCard({
  card,
  type,
  start,
  canEdit,
  isBusy,
  hintId,
  onOpen,
  onHold,
  onDays,
}: {
  card: Card;
  type: ColumnType;
  /** The window's first day. */
  start: string;
  canEdit: boolean;
  /** Its new days are on their way to the server. */
  isBusy: boolean;
  /** The words saying which keys move it. */
  hintId: string;
  onOpen: () => void;
  /** The days it is held over, for the timeline to show; null when let go. */
  onHold: (days: CardDays | null) => void;
  onDays: (days: CardDays) => void;
}) {
  const [held, setHeld] = useState<CardDays | null>(null);
  const settling = useRef<number | undefined>(undefined);
  const shown = held ?? card;
  const mark = timelineMark(shown, start);

  useEffect(() => () => window.clearTimeout(settling.current), []);

  /** A card can't be taken out of sight: the timeline's own buttons go to other weeks. */
  const isOutside = (days: CardDays) => timelineMark(days, start)?.kind === "outside";

  function hold(days: CardDays) {
    setHeld(days);
    onHold(days);
  }

  function letGo(days: CardDays | null) {
    window.clearTimeout(settling.current);
    settling.current = undefined;
    setHeld(null);
    onHold(null);
    if (days && !sameDays(days, card)) onDays(days);
  }

  function grab(event: ReactPointerEvent<HTMLElement>, grip: Grip) {
    if (!canEdit || event.pointerType === "touch") return;
    const dayWidth = event.currentTarget.closest("[data-days]")!.getBoundingClientRect().width / TIMELINE_DAYS;
    const from = event.clientX;
    let days: CardDays = card;
    followPointer(event, {
      onMove: ({ clientX }) => {
        const next = daysAfter(card, grip, Math.round((clientX - from) / dayWidth));
        if (sameDays(next, days) || isOutside(next)) return;
        days = next;
        hold(next);
      },
      onDrop: () => letGo(days),
      onCancel: () => letGo(null),
    });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && held) {
      event.stopPropagation();
      return letGo(null);
    }
    if (!canEdit || (event.key !== "ArrowLeft" && event.key !== "ArrowRight") || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const days = daysAfter(shown, event.shiftKey ? "due" : event.altKey ? "start" : "all", event.key === "ArrowLeft" ? -1 : 1);
    if (isOutside(days)) return;
    hold(days);
    window.clearTimeout(settling.current);
    settling.current = window.setTimeout(() => letGo(days), SETTLE_MS);
  }

  if (!mark || mark.kind === "outside") return null;
  const isBar = mark.kind === "bar";
  const [from, to] = isBar ? [mark.from, mark.to] : [mark.at, mark.at + 1];
  const palette = BAR[type];
  const round = (cut: boolean) => (cut ? 2 : 8);
  return (
    <div
      className="tl-mark"
      data-kind={mark.kind}
      data-edit={canEdit || undefined}
      data-held={held ? "" : undefined}
      data-busy={isBusy || undefined}
      style={{ ...across(from, to), color: palette.ink }}
    >
      <button
        type="button"
        aria-label={`${card.title}. ${daysText(shown)}`}
        aria-describedby={canEdit ? hintId : undefined}
        title={held ? undefined : daysText(card)}
        onClick={onOpen}
        onPointerDown={(event) => grab(event, "all")}
        onKeyDown={onKeyDown}
        onBlur={() => held && settling.current && letGo(held)}
        className="tl-body"
        style={
          isBar
            ? {
                background: palette.bg,
                borderColor: palette.edge,
                borderRadius: `${round(mark.cutStart)}px ${round(mark.cutEnd)}px ${round(mark.cutEnd)}px ${round(mark.cutStart)}px`,
              }
            : undefined
        }
      >
        {!isBar && <span className="tl-diamond" style={{ background: COLUMN_TYPES[type].accent }} />}
        {isBar && (
          <span aria-hidden="true" className="tl-text">
            <span className="tl-name">{card.title}</span>
            {shown.dueOn && `due ${shortDay(shown.dueOn).slice(4)}`}
          </span>
        )}
      </button>
      {canEdit && !(isBar && mark.cutStart) && (card.startOn || !isBar) && (
        <span aria-hidden="true" data-end="start" className="tl-grip" onPointerDown={(event) => grab(event, "start")} />
      )}
      {canEdit && isBar && !mark.cutEnd && (
        <span aria-hidden="true" data-end="due" className="tl-grip" onPointerDown={(event) => grab(event, "due")} />
      )}
      {held && <span className="tl-says">{daysText(held)}</span>}
      <span aria-live="polite" className="sr-only">
        {held && daysText(held)}
      </span>
    </div>
  );
}
