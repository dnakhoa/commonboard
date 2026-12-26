"use client";

import "./letterbox.css";
import { Popover } from "@base-ui/react/popover";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/bottom-sheet";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { MENU_POPUP } from "@/components/ui/styles";
import { answered } from "@/lib/answered";
import { putLetterAwayAction, putLettersAwayAction } from "./card-actions";

export type Letter = {
  id: number;
  /** Who did it. */
  who: string;
  /** What they did: "mentioned you". */
  did: string;
  /** What they wrote, when it is about a comment. */
  text: string | null;
  card: string;
  when: string;
  /** The card, open on its board; null once it has been archived. */
  href: string | null;
};

/**
 * The letterbox in Home's garden. A letter sticks out of its slot when somebody has given this
 * person a card, mentioned them or answered them; there is no number on it, and nothing blinks.
 * Pressing it opens the letters: beside the box on a wide screen, as a sheet on a phone. Opening a
 * letter's card is what reads it.
 */
export function Letterbox({ letters: waiting }: { letters: Letter[] }) {
  const [letters, keep] = useOptimistic(waiting, (current: Letter[], id: number | "none") =>
    id === "none" ? [] : current.filter((letter) => letter.id !== id),
  );
  const [open, setOpen] = useState<"popup" | "sheet" | null>(null);
  const newest = waiting[0]?.id ?? 0;
  const [last, setLast] = useState({ newest, arrived: false });
  // A letter newer than any seen on this visit: the box hops, this once.
  if (newest !== last.newest) setLast({ newest, arrived: newest > last.newest });

  function putAway(id: number) {
    startTransition(async () => {
      keep(id);
      const { reason } = await answered(putLetterAwayAction(id));
      if (reason) toast.error(reason);
    });
  }

  function putAllAway() {
    startTransition(async () => {
      keep("none");
      const { reason } = await answered(putLettersAwayAction(waiting.map((letter) => letter.id)));
      if (reason) toast.error(reason);
    });
  }

  const inside = <Letters letters={letters} onOpen={() => setOpen(null)} onPutAway={putAway} onPutAllAway={putAllAway} />;
  return (
    <div className="lb-place">
      <Popover.Root
        open={open === "popup"}
        onOpenChange={(next) => setOpen(next ? (window.matchMedia("(max-width: 767px)").matches ? "sheet" : "popup") : null)}
      >
        <Popover.Trigger aria-label={letters.length > 0 ? "Letterbox, with letters for you" : "Letterbox, empty"} className="lb-box">
          <PixelIcon
            key={last.newest}
            name={letters.length > 0 ? "letterbox-new" : "letterbox"}
            scale={3}
            className={`size-8 md:size-12 ${last.arrived ? "lb-arrived" : ""}`}
          />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="bottom" align="center" sideOffset={8} collisionPadding={12} className="z-50">
            <Popover.Popup aria-label="Letters" className={`${MENU_POPUP} max-h-[min(480px,70dvh)] w-[360px] overflow-y-auto`}>
              {inside}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <BottomSheet open={open === "sheet"} onOpenChange={(next) => !next && setOpen(null)} title="Letters">
        <div className="-mx-[10px]">{inside}</div>
      </BottomSheet>
    </div>
  );
}

function Letters({
  letters,
  onOpen,
  onPutAway,
  onPutAllAway,
}: {
  letters: Letter[];
  onOpen: () => void;
  onPutAway: (id: number) => void;
  onPutAllAway: () => void;
}) {
  if (letters.length === 0) {
    return (
      <p className="m-0 px-[10px] py-3 text-[14px] leading-5 text-ink-muted">
        No letters. One comes when somebody gives you a card, mentions you, answers you, or a reminder arrives.
      </p>
    );
  }
  return (
    <>
      <ul className="m-0 flex list-none flex-col p-0">
        {letters.map((letter) => {
          const row = "flex w-full items-start gap-3 rounded-lg px-[10px] py-[10px] text-left outline-none hover:bg-soft focus-visible:bg-soft";
          const inside = (
            <>
              <PixelIcon name="letter" scale={2} className="mt-[2px]" />
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <span className="text-[14px] leading-5 font-normal text-ink">
                  <strong className="font-semibold">{letter.who}</strong> {letter.did}
                </span>
                {letter.text && (
                  <span className="line-clamp-3 text-[13px] leading-[18px] font-normal text-ink-soft [overflow-wrap:anywhere]">“{letter.text}”</span>
                )}
                <span className="flex text-[12px] leading-4 font-normal text-ink-muted">
                  <span className="truncate">{letter.card}</span>
                  <span className="flex-none whitespace-pre"> · {letter.href ? letter.when : "archived since"}</span>
                </span>
              </span>
            </>
          );
          return (
            <li key={letter.id}>
              {letter.href ? (
                <Link href={letter.href} onClick={onOpen} className={row}>
                  {inside}
                </Link>
              ) : (
                <button type="button" onClick={() => onPutAway(letter.id)} className={row}>
                  {inside}
                  <span className="sr-only">Put it away</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mx-1 mt-[6px] border-t border-line-soft pt-[6px]">
        <button
          type="button"
          onClick={onPutAllAway}
          className="-ml-1 flex h-11 items-center rounded-lg px-[10px] text-[13px] font-semibold text-ink-muted hover:bg-soft hover:text-ink md:pointer-fine:h-9"
        >
          Put them all away
        </button>
      </div>
    </>
  );
}
