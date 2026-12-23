"use client";

import { Moon, Plus, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createContext, startTransition, use, useOptimistic, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { CardTile, SunIcon } from "@/components/card-tile";
import { DoneRipple } from "@/components/done-ripple";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { answered } from "@/lib/answered";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { cardFace } from "@/lib/cards/card-face";
import type { PlanPart } from "@/lib/home/evening";
import type { WorkCard } from "@/server/work";
import { finishCardAction, pickForMyDayAction, unpickFromMyDayAction } from "./card-actions";

const SIZE: Record<PlanPart, number> = { day: 3, evening: 2 };
// The line a full part shows under its heading. A refusal to pick into a full part is the
// server's own message, never these.
const FULL: Record<PlanPart, string> = {
  day: "My Day holds three. Take one off to add another.",
  evening: "Two is plenty. Evenings are for resting.",
};

type Picks = Record<PlanPart, string[]>;
type MyDayApi = {
  picks: Picks;
  /** ☀ on a card: into My Day, or off today's plan if it is already in either part. */
  toggle: (card: WorkCard) => void;
  /** Across to the other part, or off today's plan with null. */
  move: (card: WorkCard, part: PlanPart | null) => void;
};
const MyDayContext = createContext<MyDayApi | null>(null);

function useMyDay(): MyDayApi {
  const api = use(MyDayContext);
  if (!api) throw new Error("useMyDay is used outside MyDayProvider.");
  return api;
}

/** Today's My Day and This evening picks, shared by both sections and every card on Home. */
export function MyDayProvider({ picked, children }: { picked: Picks; children: React.ReactNode }) {
  const [picks, showPick] = useOptimistic(picked, (current: Picks, change: { cardId: string; part: PlanPart | null }) => {
    const next = {
      day: current.day.filter((id) => id !== change.cardId),
      evening: current.evening.filter((id) => id !== change.cardId),
    };
    if (change.part) next[change.part] = [...next[change.part], change.cardId];
    return next;
  });

  function move(card: WorkCard, part: PlanPart | null) {
    // A full part isn't shown as picked meanwhile. The server refuses it and says why, so the
    // words live in one place; that refusal is a quiet note rather than an error.
    const full = part !== null && picks[part].length >= SIZE[part];
    startTransition(async () => {
      if (!full) showPick({ cardId: card.id, part });
      const { reason } = await answered(part ? pickForMyDayAction(card.id, part) : unpickFromMyDayAction(card.id));
      if (!reason) return;
      if (full) toast(reason);
      else toast.error(reason);
    });
  }

  function toggle(card: WorkCard) {
    move(card, isPicked(picks, card.id) ? null : "day");
  }

  return <MyDayContext value={{ picks, toggle, move }}>{children}</MyDayContext>;
}

function isPicked(picks: Picks, cardId: string) {
  return picks.day.includes(cardId) || picks.evening.includes(cardId);
}

/** The picked cards of one part, in the order picked, as far as Home has them. */
function usePicked(part: PlanPart, work: WorkCard[]) {
  const { picks } = useMyDay();
  return picks[part].map((id) => work.find((card) => card.id === id)).filter((card) => card !== undefined);
}

/** The round tick: finishes a card (it moves to its board's Done column), or reopens it. */
function useFinish() {
  const [burst, setBurst] = useState<string | null>(null);

  function check(card: WorkCard) {
    const done = card.column.type !== "done";
    if (done) {
      setBurst(card.id);
      window.setTimeout(() => setBurst((current) => (current === card.id ? null : current)), 1200);
    }
    startTransition(async () => {
      const { reason } = await answered(finishCardAction(card.id, done));
      if (reason) toast.error(reason);
    });
  }

  return { burst, check };
}

/** Where a card is: the board, and the column unless the card is simply still to do. */
function whereIs(card: WorkCard) {
  return card.column.type === "todo" ? card.board.name : `${card.board.name} · ${card.column.name}`;
}

/**
 * Up to three cards for today, each in its board's pastel with the board on a chip, the title
 * large and a round tick that finishes it (it moves to its board's Done column); × takes it off,
 * the moon moves it to This evening. Side by side on wide screens, a row to swipe through on
 * phones. It clears each morning.
 */
export function MyDaySection({ work, timeZone }: { work: WorkCard[]; timeZone: string }) {
  const { toggle, move } = useMyDay();
  const { burst, check } = useFinish();
  const cards = usePicked("day", work);
  const full = cards.length >= SIZE.day;

  return (
    <section aria-labelledby="my-day" style={{ animationDelay: "0.12s" }} className="zen-rise flex flex-col gap-[10px] md:gap-[14px]">
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-1">
        <h2 id="my-day" className="m-0 font-display text-[20px] leading-[26px] font-semibold tracking-[-0.02em]">
          My Day
        </h2>
        <span className="text-[13px] font-normal text-ink-muted max-md:ml-auto">
          {full ? (
            FULL.day
          ) : (
            <>
              <span className="md:hidden">Up to three</span>
              <span className="max-md:hidden">Up to three. It clears each morning.</span>
            </>
          )}
        </span>
        <Lanterns lit={cards.length} />
      </div>
      <div className="relative flex snap-x gap-[10px] overflow-x-auto pb-1 md:grid md:grid-cols-3 md:gap-[14px] md:overflow-visible md:pb-0">
        {cards.map((card) => (
          <MyDayCard
            key={card.id}
            card={card}
            timeZone={timeZone}
            burst={burst === card.id}
            onCheck={() => check(card)}
            onEvening={() => move(card, "evening")}
            onRemove={() => toggle(card)}
          />
        ))}
        {cards.length === 0 ? (
          <Slot wide>
            <b className="font-medium text-ink-soft">Nothing for today yet</b>
            <span>
              Press <span className="inline-block align-[-2px]"><SunIcon size={12} /></span> on up to three cards below. It clears each morning.
            </span>
            <Image
              src="/art/zen/garden/vignette.svg"
              width={96}
              height={40}
              alt=""
              unoptimized
              draggable={false}
              className="zen-path"
            />
          </Slot>
        ) : (
          Array.from({ length: SIZE.day - cards.length }, (_, i) => (
            <Slot key={i}>
              <b className="font-medium text-ink-soft">Room for one more</b>
              <span>
                Press <span className="inline-block align-[-2px]"><SunIcon size={12} /></span> on any card
              </span>
            </Slot>
          ))
        )}
      </div>
    </section>
  );
}

/** One of today's cards: the board's pastel, a chip naming the board, a bold title, a round tick. */
function MyDayCard({
  card,
  timeZone,
  burst,
  onCheck,
  onEvening,
  onRemove,
}: {
  card: WorkCard;
  timeZone: string;
  burst: boolean;
  onCheck: () => void;
  onEvening: () => void;
  onRemove: () => void;
}) {
  const done = card.column.type === "done";
  const face = cardFace(card, card.column, timeZone);
  const colour = BOARD_COLOUR_CLASSES[card.board.colour];
  const corner = `flex size-7 items-center justify-center rounded-full opacity-70 hover:bg-surface/60 hover:opacity-100 pointer-coarse:size-11 ${colour.ink}`;

  return (
    <article
      className={`card-arrive relative flex min-h-[150px] flex-[0_0_232px] snap-start flex-col rounded-2xl py-[14px] pr-[14px] pl-4 md:min-h-[172px] ${colour.fill}`}
    >
      <span className={`flex h-6 max-w-[calc(100%-64px)] items-center self-start rounded-full bg-surface/60 px-[9px] text-[11px] font-medium pointer-coarse:max-w-[calc(100%-84px)] ${colour.ink}`}>
        <span className="truncate">{whereIs(card)}</span>
      </span>
      <h3
        className={`m-0 mt-3 line-clamp-3 text-[16px] leading-[22px] font-semibold [overflow-wrap:anywhere] ${done ? "text-ink-soft" : "text-ink"}`}
      >
        {card.title}
      </h3>
      <div className={`mt-auto flex items-center gap-2 pt-3 text-[12px] leading-4 font-medium ${colour.ink}`}>
        {face.meta && <span className="min-w-0 truncate">{face.meta.label}</span>}
        <button
          type="button"
          onClick={onCheck}
          aria-pressed={done}
          aria-label={done ? `Not done yet: ${card.title}` : `Done: ${card.title}`}
          className="group/check -m-1 ml-auto flex size-11 flex-none items-center justify-center rounded-full"
        >
          <span
            className={`relative flex size-9 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none ${done ? "bg-done-fill text-surface" : "bg-surface text-transparent shadow-[inset_0_0_0_2px_var(--color-field-line)] group-hover/check:text-done-fill group-hover/check:shadow-[inset_0_0_0_2px_var(--color-done-fill)]"} ${burst ? "done-settle" : ""}`}
          >
            <TickMark size={18} />
            {burst && <DoneRipple />}
          </span>
        </button>
      </div>
      <div className="absolute top-[10px] right-[10px] flex pointer-coarse:top-1 pointer-coarse:right-1">
        {!done && (
          <button type="button" onClick={onEvening} aria-label={`Move “${card.title}” to This evening`} className={corner}>
            <Moon size={13} strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={onRemove} aria-label={`Take “${card.title}” off My Day`} className={corner}>
          <X size={14} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function TickMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Slot({ wide = false, children }: { wide?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`flex min-h-[150px] flex-col items-start justify-end gap-1 rounded-2xl border border-dashed border-field-line p-4 text-[13px] leading-[18px] text-ink-muted md:min-h-[172px] ${wide ? "relative flex-1 overflow-hidden md:col-span-3" : "max-md:hidden"}`}
    >
      <span aria-hidden="true" className="mb-auto flex size-[34px] items-center justify-center rounded-full bg-surface/80 text-ink-soft">
        <Plus size={16} strokeWidth={2.4} />
      </span>
      {children}
    </div>
  );
}

/**
 * My Day's lanterns (prototype approved 15 Dec 2026): one small stone lantern for each of the
 * three places, lit for each card picked for today. A lantern that lights flickers once, in whole
 * steps (globals.css, .lantern-light); its key changes with it, so it plays each time.
 */
function Lanterns({ lit }: { lit: number }) {
  return (
    <span aria-hidden="true" className="flex items-center gap-[6px]">
      {Array.from({ length: SIZE.day }, (_, i) =>
        i < lit ? (
          <PixelIcon key={`lit-${i}`} name="lantern-small-lit" scale={2} className="lantern-light" />
        ) : (
          <PixelIcon key={`out-${i}`} name="lantern-small" scale={2} />
        ),
      )}
    </span>
  );
}

/** The night card's pixel stars: how far from its right edge and top, and when each dims. */
const STARS: [right: number, top: number, delay: string][] = [
  [70, 16, "0s"],
  [112, 30, "-1.3s"],
  [150, 14, "-2.6s"],
  [24, 52, "-3.1s"],
  [92, 62, "-0.7s"],
  [188, 24, "-1.9s"],
  [132, 54, "-2.2s"],
];

/**
 * This evening: up to two small things, on the night card. Before five it is a small card below
 * My Day; from five it leads Home as a big one, its two things side by side. Each has a round
 * tick, a sun that moves it back to My Day and × to take it off.
 */
export function EveningSection({ work, timeZone, big = false }: { work: WorkCard[]; timeZone: string; big?: boolean }) {
  const { move } = useMyDay();
  const { burst, check } = useFinish();
  const cards = usePicked("evening", work);
  const full = cards.length >= SIZE.evening;

  return (
    <section
      aria-labelledby="this-evening"
      style={{ animationDelay: "0.19s" }}
      className={`zen-rise night-card relative overflow-hidden rounded-2xl p-4 ${big ? "md:p-[22px]" : "md:p-5"}`}
    >
      {STARS.map(([right, top, delay]) => (
        <span key={`${right}-${top}`} aria-hidden="true" className="zen-star" style={{ right, top, animationDelay: delay }} />
      ))}
      <span aria-hidden="true" className="zen-fly" style={{ right: 96, top: 40, animationDelay: "-1s, -3s" }} />
      <span aria-hidden="true" className="zen-fly" style={{ right: 44, top: 84, animationDelay: "-3.2s, -8s" }} />
      <PixelIcon
        name="tea"
        scale={2}
        className={`absolute top-[14px] right-[18px] ${big && cards.length === 0 ? "md:top-[30px] md:right-7 md:size-16" : "md:top-[29px] md:right-7"}`}
      />
      <div className="mb-[10px] flex items-center gap-[10px] md:mb-[14px]">
        <div className="min-w-0">
          <h2
            id="this-evening"
            className="m-0 font-display text-[20px] leading-[26px] font-semibold tracking-[-0.02em]"
          >
            This evening
          </h2>
          <p className="m-0 mt-[2px] text-[13px] font-normal text-night-card-hint max-md:hidden">
            {big ? "Small things, before you rest." : "Up to two small things."}
          </p>
        </div>
      </div>
      {cards.length > 0 && (
        <div className={`flex flex-col gap-2 ${big ? "md:grid md:grid-cols-2 md:gap-3" : "md:gap-[10px]"}`}>
          {cards.map((card) => (
            <EveningItem
              key={card.id}
              card={card}
              big={big}
              timeZone={timeZone}
              burst={burst === card.id}
              onCheck={() => check(card)}
              onDay={() => move(card, "day")}
              onRemove={() => move(card, null)}
            />
          ))}
        </div>
      )}
      {cards.length === 0 ? (
        <EveningSlot>
          Nothing for tonight yet. Press <Moon size={13} strokeWidth={2.4} aria-hidden="true" className="inline" /> on a My Day card.
        </EveningSlot>
      ) : (
        !full && <EveningSlot>Room for one small thing</EveningSlot>
      )}
      {big && full && (
        <p className="m-0 mt-[10px] flex items-center gap-2 text-[13px] font-medium text-night-card-note md:mt-[14px]">
          <Moon size={14} strokeWidth={2.2} aria-hidden="true" className="flex-none" />
          {FULL.evening}
        </p>
      )}
    </section>
  );
}

/** One evening thing: a white ring to tick, the title, where it is, and its two moves. */
function EveningItem({
  card,
  big,
  timeZone,
  burst,
  onCheck,
  onDay,
  onRemove,
}: {
  card: WorkCard;
  big: boolean;
  timeZone: string;
  burst: boolean;
  onCheck: () => void;
  onDay: () => void;
  onRemove: () => void;
}) {
  const done = card.column.type === "done";
  const face = cardFace(card, card.column, timeZone);
  const corner =
    "flex size-7 flex-none items-center justify-center rounded-full text-night-card-soft hover:bg-night-card-row hover:text-night-card-ink pointer-coarse:size-11";

  return (
    <div
      className={`relative flex items-center gap-3 rounded-2xl border border-night-card-row-line bg-night-card-row py-3 pr-2 pl-[14px] ${big ? "md:min-h-24 md:items-start md:p-4" : ""}`}
    >
      <button
        type="button"
        onClick={onCheck}
        aria-pressed={done}
        aria-label={done ? `Not done yet: ${card.title}` : `Done: ${card.title}`}
        className="group/check -m-2 flex size-11 flex-none items-center justify-center rounded-full"
      >
        <span
          className={`relative flex size-7 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none ${done ? "bg-night-card-ink text-night" : "text-transparent shadow-[inset_0_0_0_2px_var(--color-night-card-ring)] group-hover/check:text-night-card-ink group-hover/check:shadow-[inset_0_0_0_2px_var(--color-night-card-ink)]"} ${burst ? "done-settle" : ""}`}
        >
          <TickMark size={14} />
          {burst && <DoneRipple />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <div
          className={`text-[15px] leading-5 font-semibold [overflow-wrap:anywhere] ${big ? "md:text-[16px] md:leading-[22px]" : ""} ${done ? "text-night-card-faded line-through" : ""}`}
        >
          {card.title}
        </div>
        <div className="mt-[2px] truncate text-[12px] text-night-card-hint">
          <span className="md:hidden">{card.board.name}</span>
          <span className="max-md:hidden">{whereIs(card)}</span>
          {face.meta && ` · ${face.meta.label}`}
        </div>
      </div>
      <div className="flex flex-none">
        {!done && (
          <button type="button" onClick={onDay} aria-label={`Move “${card.title}” to My Day`} className={corner}>
            <SunIcon size={14} />
          </button>
        )}
        <button type="button" onClick={onRemove} aria-label={`Take “${card.title}” off This evening`} className={corner}>
          <X size={14} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function EveningSlot({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 mt-[10px] text-[13px] leading-[18px] text-night-card-hint">{children}</p>
  );
}

/**
 * My Day once the evening has come: a quiet list after This evening, each card with a ring to
 * tick and a moon to move it to the evening. What is done is struck through.
 */
export function FromTodaySection({ work }: { work: WorkCard[] }) {
  const { move } = useMyDay();
  const { burst, check } = useFinish();
  const cards = usePicked("day", work);

  return (
    <section aria-labelledby="from-today" className="flex flex-col gap-2 md:gap-[14px]">
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-1">
        <h2 id="from-today" className="m-0 font-display text-[20px] leading-[26px] font-semibold tracking-[-0.02em]">
          From today
        </h2>
        <span className="text-[13px] font-normal text-ink-muted max-md:hidden">Close the day sorts what’s left.</span>
      </div>
      {cards.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-muted">Nothing was picked for today.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col rounded-2xl bg-surface/75 p-1 shadow-[inset_0_0_0_1px_var(--color-line)]">
          {cards.map((card) => {
            const done = card.column.type === "done";
            return (
              <li
                key={card.id}
                className="flex min-h-11 items-center gap-1 border-t border-line py-[2px] pr-1 pl-[2px] text-[14px] font-medium text-ink-soft first:border-t-0"
              >
                <button
                  type="button"
                  onClick={() => check(card)}
                  aria-pressed={done}
                  aria-label={done ? `Not done yet: ${card.title}` : `Done: ${card.title}`}
                  className="group/check flex size-11 flex-none items-center justify-center rounded-full"
                >
                  <span
                    className={`relative flex size-[22px] items-center justify-center rounded-full ${done ? "bg-done-fill text-surface" : "text-transparent shadow-[inset_0_0_0_2px_var(--color-field-line)] group-hover/check:text-done-fill"} ${burst === card.id ? "done-settle" : ""}`}
                  >
                    <TickMark size={13} />
                    {burst === card.id && <DoneRipple />}
                  </span>
                </button>
                <span className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${done ? "text-ink-faint line-through" : ""}`}>
                  {card.title}
                </span>
                {!done && (
                  <button
                    type="button"
                    onClick={() => move(card, "evening")}
                    aria-label={`Move “${card.title}” to This evening`}
                    className="flex size-11 flex-none items-center justify-center rounded-full text-ink-muted hover:bg-soft hover:text-ink md:pointer-fine:size-8"
                  >
                    <Moon size={14} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}


/** A card on Home: the one card design, saying which board it's on, opening there; ☀ picks it. */
export function HomeCard({ card, timeZone }: { card: WorkCard; timeZone: string }) {
  const router = useRouter();
  const { picks, toggle } = useMyDay();
  return (
    <CardTile
      title={card.title}
      face={cardFace(card, card.column, timeZone)}
      where={{ icon: card.board.icon, label: `${card.board.name} · ${card.column.name}`, colour: card.board.colour }}
      checklist={card.checklist}
      onOpen={() => router.push(`${boardPath(card.board)}?card=${card.id}`)}
      sun={{ picked: isPicked(picks, card.id), full: picks.day.length >= SIZE.day, onToggle: () => toggle(card) }}
      lift
    />
  );
}

const WEEK_KEY = "commonboard:week-closed";

function subscribeWeek(listener: () => void) {
  window.addEventListener(WEEK_KEY, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(WEEK_KEY, listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * Fridays (and the weekend after): what the person finished this week, by day, with no counts.
 * Closing it hides it until next Friday, in this browser.
 */
export function WeekLookBack({
  week,
  days,
}: {
  /** This week's Monday, which names the week a close applies to. */
  week: string;
  days: { day: string; name: string; cards: { id: string; title: string; board: { name: string } }[] }[];
}) {
  const closed = useSyncExternalStore(
    subscribeWeek,
    () => window.localStorage.getItem(WEEK_KEY) === week,
    () => true,
  );
  if (closed) return null;

  function close() {
    window.localStorage.setItem(WEEK_KEY, week);
    window.dispatchEvent(new Event(WEEK_KEY));
    toast("Your week will be back next Friday");
  }

  return (
    <section aria-labelledby="your-week" className="flex flex-col gap-[14px] rounded-2xl bg-accent-soft px-5 py-[18px]">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="your-week" className="m-0 text-[20px] leading-[26px] font-semibold tracking-[-0.02em]">
            Your week
          </h2>
          <p className="mt-[2px] mb-0 text-[14px] text-ink-soft">What you finished, Monday to today.</p>
        </div>
        <button
          type="button"
          onClick={close}
          className="flex h-11 items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-medium text-ink hover:bg-soft md:h-9"
        >
          Close until next Friday
        </button>
      </div>
      {days.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-soft">Nothing finished yet this week.</p>
      ) : (
        <div>
          {days.map((day) => (
            <div key={day.day} className="grid gap-x-3 gap-y-1 border-t border-accent/15 py-2 md:grid-cols-[120px_1fr]">
              <span className="pt-[2px] text-[13px] font-semibold text-accent-ink">{day.name}</span>
              <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
                {day.cards.map((card) => (
                  <li key={card.id} className="flex items-start gap-2 text-[14px] leading-5 font-medium">
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="mt-[2px] flex-none">
                      <circle cx="12" cy="12" r="10" className="fill-done-fill" />
                      <path d="M7.5 12.5l3 3 6-6.5" fill="none" className="stroke-surface" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {card.title} <span className="font-normal whitespace-nowrap text-ink-muted">{card.board.name}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
