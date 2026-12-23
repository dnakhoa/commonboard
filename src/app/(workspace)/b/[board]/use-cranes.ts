"use client";

import { useEffect, useRef, useState } from "react";
import { changedCards, type CraneNote, craneNote } from "@/lib/cards/board-changes";
import type { Card } from "@/server/cards";
import { latestChangesAction } from "./actions";

/**
 * Which cards an app such as Claude changed while the board has been open, and what it did. The
 * crane sits on a card until the person opens it, changes it or leaves the board.
 *
 * `cards` is the board as last read; `shown` is what is on the page, with the person's own changes
 * already in it. So a change of theirs that shows at once is never news here, and only what came
 * from elsewhere is asked about.
 */
export function useCranes(cards: Card[], shown: Card[]) {
  const [notes, setNotes] = useState<Record<string, CraneNote>>({});
  const last = useRef<{ cards: Card[]; shown: Card[]; readAt: number } | null>(null);
  const told = useRef(new Set<number>());

  useEffect(() => {
    const before = last.current;
    const isNews = before !== null && before.cards !== cards;
    last.current = { cards, shown, readAt: before && !isNews ? before.readAt : Date.now() };
    if (!isNews) return;
    const changed = changedCards(before.shown, cards);
    if (changed.length === 0) return;
    latestChangesAction(changed).then(
      (changes) => {
        const landed: Record<string, CraneNote> = {};
        for (const change of changes) {
          const note = craneNote(change, before.readAt);
          if (!note || told.current.has(change.id)) continue;
          told.current.add(change.id);
          landed[change.cardId] = note;
        }
        // A crane from before leaves a card that has changed again.
        setNotes((current) => {
          const kept = Object.entries(current).filter(([cardId]) => !changed.includes(cardId));
          if (kept.length === Object.keys(current).length && Object.keys(landed).length === 0) return current;
          return { ...Object.fromEntries(kept), ...landed };
        });
      },
      () => {}, // Nobody asked, so nobody is told. The card's history has it.
    );
  }, [cards, shown]);

  return {
    on: (cardId: string): CraneNote | undefined => notes[cardId],
    leave(cardIds: string[]) {
      setNotes((current) =>
        cardIds.some((id) => id in current)
          ? Object.fromEntries(Object.entries(current).filter(([cardId]) => !cardIds.includes(cardId)))
          : current,
      );
    },
  };
}
