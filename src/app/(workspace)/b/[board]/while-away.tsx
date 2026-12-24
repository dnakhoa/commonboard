"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { FIELD } from "@/components/drawer";
import { Face } from "@/components/face";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { type AwayCard, awayLines } from "@/lib/cards/while-away";
import { type OnBoard, shortNames } from "@/lib/people/on-board";
import { whileAwayAction } from "./while-away-action";

/** A board out of sight for less than this wasn't left. */
export const AWAY_MS = 60_000;
/** The most cards it lists. */
const SHOWN = 12;

/** Until when this person has seen a board's news, on this device. Nobody else can tell. */
const seenKey = (boardId: string) => `cb-seen:${boardId}`;

/**
 * On a board shared with others, what they did since this person last had it open: how many cards,
 * and on asking, what happened to each. It stays until it is read or put away, however often they
 * come and go. With nothing new, or when it can't be read, there is nothing to see.
 */
export function WhileAway({
  boardId,
  read: lastRead,
  people,
  onOpen,
}: {
  boardId: string;
  /** What the server last said is on the board: another object each time the page is read. */
  read: object;
  people: OnBoard[];
  onOpen: (cardId: string) => void;
}) {
  const [news, setNews] = useState<{ now: string; cards: AwayCard[] } | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // Whether everything up to this moment has been seen. Not while news waits, or is still being read.
  const isUpToDate = useRef(false);
  // An open page nobody touches stops being read, so what is on it can be older than now.
  const readAt = useRef(0);
  useEffect(() => {
    readAt.current = Date.now();
  }, [lastRead]);

  useEffect(() => {
    const key = seenKey(boardId);
    let isGone = false;
    let leftAt = 0;
    // How far this device's clock is from the server's, whose times the history has.
    let ahead = 0;
    const seenNow = () => localStorage.setItem(key, new Date(readAt.current - ahead).toISOString());

    async function look() {
      const since = localStorage.getItem(key);
      if (!since) {
        isUpToDate.current = true;
        return seenNow();
      }
      isUpToDate.current = false;
      try {
        const found = await whileAwayAction(boardId, since);
        if (isGone) return;
        ahead = Date.now() - Date.parse(found.now);
        isUpToDate.current = found.cards.length === 0;
        setNews(found.cards.length > 0 ? found : null);
      } catch {
        // Nobody asked for it, so nobody is told it failed: the next visit asks again, from as far back.
      }
    }
    function leave() {
      leftAt = Date.now();
      if (isUpToDate.current) seenNow();
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") leave();
      else if (Date.now() - leftAt > AWAY_MS) void look();
    }

    void look();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      isGone = true;
      leave();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [boardId]);

  if (!news) return null;

  function read() {
    if (!news) return;
    localStorage.setItem(seenKey(boardId), news.now);
    isUpToDate.current = true;
  }

  const { cards } = news;
  const short = shortNames(people);
  const nameOf = (id: string) => (people.find((person) => person.id === id)?.isMe ? "You" : (short.get(id) ?? null));
  const fullName = (id: string) => people.find((person) => person.id === id)?.name ?? null;
  return (
    <section
      aria-label="While you were away"
      className="zr-in mx-4 mt-4 flex flex-col rounded-[14px] bg-accent-soft text-[14px] text-accent-ink md:mx-8 md:mt-6 print:hidden"
    >
      <div className="flex items-center gap-x-3 py-[6px] pr-[6px] pl-[14px]">
        <PixelIcon name="tea" scale={2} />
        <span role="status" className="min-w-0 flex-1">
          <b className="font-semibold">While you were away,</b> {cards.length === 1 ? "1\u00a0card" : `${cards.length}\u00a0cards`} changed
        </span>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => {
            read();
            setIsOpen(!isOpen);
          }}
          className="h-11 flex-none rounded-[10px] bg-surface px-3 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] md:pointer-fine:h-8"
        >
          {isOpen ? "Fold" : "See what"}
        </button>
        <button
          type="button"
          aria-label="Put away"
          onClick={() => {
            read();
            setNews(null);
            setIsOpen(false);
          }}
          className={`${FIELD.iconButton} text-accent-ink`}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {isOpen && (
        <ul className="m-0 grid max-h-[42vh] list-none grid-cols-1 gap-x-6 overflow-y-auto overscroll-contain px-[6px] pt-0 pb-[6px] lg:grid-cols-2">
          {cards.slice(0, SHOWN).map((card, i) => {
            const last = card.entries.at(-1);
            const actor = people.find((person) => person.id === (last ? last.actorId : card.commenters.at(-1)));
            return (
              <li key={card.id} className="zr-in" style={{ animationDelay: `${i * 0.03}s` }}>
                <Row onOpen={card.isArchived ? null : () => onOpen(card.id)}>
                  <span aria-hidden="true" className="flex w-[22px] flex-none justify-center">
                    {last?.appName ? (
                      <PixelIcon name="crane-mini" scale={2} />
                    ) : actor ? (
                      <Face id={actor.id} label={actor.name} size={22} />
                    ) : (
                      <span className="mt-2 size-[7px] rounded-full bg-field-line" />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[14px] leading-[22px] font-semibold text-ink">{card.title}</span>
                    {awayLines(card, nameOf, fullName).map((line, n) => (
                      <span key={n} className="text-[13px] leading-[18px] text-ink-soft [overflow-wrap:anywhere]">
                        {line}
                      </span>
                    ))}
                  </span>
                </Row>
              </li>
            );
          })}
          {cards.length > SHOWN && (
            <li className="self-center p-2 text-[13px] text-ink-muted">and {cards.length - SHOWN} more</li>
          )}
        </ul>
      )}
    </section>
  );
}

/** A card's line, which opens it; one that has been archived is no longer on the board to open. */
function Row({ onOpen, children }: { onOpen: (() => void) | null; children: ReactNode }) {
  const look = "flex w-full items-start gap-[10px] rounded-[10px] p-2 text-left";
  if (!onOpen) return <div className={look}>{children}</div>;
  return (
    <button type="button" onClick={onOpen} className={`${look} hover:bg-surface/70`}>
      {children}
    </button>
  );
}
