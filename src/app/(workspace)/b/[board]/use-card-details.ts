"use client";

import { startTransition, useEffect, useOptimistic, useState } from "react";
import { toast } from "sonner";
import { answered } from "@/lib/answered";
import type { Card, CardDetails } from "@/server/cards";
import { type ActionResult, cardDetailsAction } from "../../card-actions";

/** What the open card shows beyond its tile, and when it was read: what "Today" on a file means. */
type Read = { details: CardDetails; at: Date };

/**
 * Saves a change to the open card. What it `shows` is there at once, on the board's tile (`face`)
 * and in the panel (`details`), and is taken back, with the reason, if it is refused. True when it
 * went through.
 */
export type SaveCard = (
  change: () => Promise<ActionResult>,
  shows?: { face?: Partial<Card>; details?: (now: CardDetails) => CardDetails },
) => Promise<boolean>;

/**
 * Everything on the open card beyond its tile. Null until it has been read; "failed" when it
 * couldn't be, and `readAgain` tries once more; "gone" when it isn't there any more.
 */
export function useCardDetails(
  card: Card,
  onFace: (face: Partial<Card>) => void,
): { read: Read | "failed" | "gone" | null; readAgain: () => Promise<void>; save: SaveCard } {
  const [saved, setSaved] = useState<Read | "failed" | "gone" | null>(null);
  const [read, show] = useOptimistic(saved, (current, edit: (now: CardDetails) => CardDetails) =>
    current && typeof current === "object" ? { ...current, details: edit(current.details) } : current,
  );

  function keep(found: CardDetails | null | undefined) {
    if (found) setSaved({ details: found, at: new Date() });
    else setSaved((current) => (found === null ? "gone" : (current ?? "failed")));
  }

  // Read again whenever the card changes here or elsewhere, so the history stays true.
  useEffect(() => {
    let stale = false;
    cardDetailsAction(card.id).then(
      (found) => !stale && keep(found),
      () => !stale && keep(undefined),
    );
    return () => {
      stale = true;
    };
  }, [card.id, card.columnId, card.dueOn, card.estimateMinutes, card.startOn, card.title, card.repeats, card.assigneeId]);

  async function readAgain() {
    const found = await cardDetailsAction(card.id).catch(() => undefined);
    startTransition(() => keep(found));
  }

  function save(...[change, shows]: Parameters<SaveCard>): Promise<boolean> {
    return new Promise((resolve) => {
      startTransition(async () => {
        if (shows?.face) onFace(shows.face);
        if (shows?.details) show(shows.details);
        const { reason } = await answered(change());
        if (reason) toast.error(reason);
        // What was shown stays until the card has been read back, so nothing flickers.
        await readAgain();
        resolve(!reason);
      });
    });
  }

  return { read, readAgain, save };
}
