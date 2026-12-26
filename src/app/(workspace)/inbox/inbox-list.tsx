"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { answered } from "@/lib/answered";
import { shortDay } from "@/lib/calendar/calendar";
import type { AddTarget } from "@/server/work";
import type { InboxCard } from "@/server/inbox";
import { triageInboxCardAction } from "./actions";

export function InboxList({ cards, targets }: { cards: InboxCard[]; targets: AddTarget[] }) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [, startTransition] = useTransition();

  function triage(card: InboxCard) {
    const columnId = chosen[card.id] ?? targets[0]?.columnId;
    if (!columnId) return;
    startTransition(async () => {
      const { reason } = await answered(triageInboxCardAction(card.id, columnId), { cardId: null });
      if (reason) toast.error(reason);
      else toast(`Moved “${card.title}” to its board`);
    });
  }

  if (cards.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-field-line p-6 text-center">
        <p className="m-0 text-[15px] text-ink-muted">Your inbox is empty. Quick add can save something here for later.</p>
        <Link href="/" className="self-center text-[14px] font-semibold text-accent-ink hover:underline">
          Go to Home
        </Link>
      </div>
    );
  }

  if (targets.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <p className="m-0 text-[15px] text-ink-soft">Make a board before triaging these cards.</p>
        <Link href="/boards/new" className="self-start text-[14px] font-semibold text-accent-ink hover:underline">
          Make a board
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {cards.map((card) => {
        const selected = chosen[card.id] ?? targets[0].columnId;
        return (
          <article key={card.id} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-col gap-2">
              <h2 className="m-0 text-[16px] leading-6 font-semibold">{card.title}</h2>
              {card.note && <p className="m-0 whitespace-pre-wrap text-[14px] leading-5 text-ink-soft">{card.note}</p>}
              {card.link && (
                <a href={card.link} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-accent-ink hover:underline">
                  {card.linkTitle || card.link}
                </a>
              )}
              <div className="flex flex-wrap gap-2 text-[12px] text-ink-muted">
                {card.dueOn && <span>Due {shortDay(card.dueOn)}</span>}
                {card.repeats && <span>Repeats {card.repeats}</span>}
                {card.pickFor && <span>{card.pickFor === "day" ? "My Day" : "This evening"}</span>}
                {card.someday && <span>Someday</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-[13px] font-medium text-ink-muted">
                Move to
                <select
                  value={selected}
                  onChange={(event) => setChosen((current) => ({ ...current, [card.id]: event.target.value }))}
                  className="h-11 rounded-[10px] border border-field-line bg-surface px-3 text-[15px] text-ink"
                >
                  {targets.map((target) => (
                    <option key={target.columnId} value={target.columnId}>
                      {target.board.name} · {target.columnName}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => triage(card)}
                className="flex h-11 items-center rounded-[10px] bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover"
              >
                Move to board
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
