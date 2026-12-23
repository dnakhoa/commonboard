"use client";

import { useState } from "react";
import { FIELD } from "@/components/drawer";
import { Face } from "@/components/face";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { historyLine, historyWhen } from "@/lib/cards/history-text";
import { type OnBoard, shortNames } from "@/lib/people/on-board";
import type { CardHistoryEntry } from "@/server/cards";

/** How many lines show before "Show all". */
const SHOWN = 8;

/** What has happened to a card, newest first, and who did it: a face, or the crane for an app. */
export function CardHistory({ history, people, timeZone }: { history: CardHistoryEntry[]; people: OnBoard[]; timeZone: string }) {
  const [all, setAll] = useState(false);
  const short = shortNames(people);
  const who = (id: string | null) => people.find((person) => person.id === id);
  const nameOf = (id: string) => (who(id)?.isMe ? "You" : (short.get(id) ?? null));
  return (
    <section className="flex flex-col gap-2 print:hidden">
      <h3 className={`m-0 ${FIELD.label}`}>History</h3>
      <ol className="m-0 flex list-none flex-col p-0">
        {history.toReversed().slice(0, all ? undefined : SHOWN).map((entry, i) => {
          const person = who(entry.actorId);
          return (
            <li key={i} className="flex items-start gap-[10px] py-[6px] text-[13px] leading-[18px] font-normal text-ink-soft">
              <span aria-hidden="true" className="flex h-[18px] w-[22px] flex-none items-center justify-center">
                {entry.appName ? (
                  <PixelIcon name="crane-mini" scale={2} />
                ) : person && entry.event !== "focused" ? (
                  <Face id={person.id} label={person.name} size={18} />
                ) : (
                  <span className="size-[7px] rounded-full bg-field-line" />
                )}
              </span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{historyLine(entry, nameOf, (id) => who(id)?.name ?? null)}</span>
              <time dateTime={entry.at} className="text-[12px] whitespace-nowrap text-ink-muted tabular-nums">
                {historyWhen(entry.at, timeZone)}
              </time>
            </li>
          );
        })}
      </ol>
      {!all && history.length > SHOWN && (
        <button type="button" onClick={() => setAll(true)} className={`${FIELD.ghost} self-start -ml-[10px] font-semibold`}>
          Show all {history.length}
        </button>
      )}
    </section>
  );
}
