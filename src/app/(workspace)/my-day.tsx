"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, startTransition, use, useOptimistic, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { CardTile, SunIcon } from "@/components/card-tile";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { cardFace } from "@/lib/cards/card-face";
import type { WorkCard } from "@/server/work";
import { finishCardAction, pickForMyDayAction, unpickFromMyDayAction } from "./card-actions";

const MY_DAY_SIZE = 3;
const FULL = "My Day holds three. Take one off to add another.";

type MyDayApi = { picks: string[]; toggle: (card: WorkCard) => void };
const MyDayContext = createContext<MyDayApi | null>(null);

function useMyDay(): MyDayApi {
  const api = use(MyDayContext);
  if (!api) throw new Error("useMyDay is used outside MyDayProvider.");
  return api;
}

/** Today's My Day picks, shared by the My Day section and every card on Home. */
export function MyDayProvider({ picked, children }: { picked: string[]; children: React.ReactNode }) {
  const [picks, showPick] = useOptimistic(picked, (current: string[], change: { cardId: string; on: boolean }) =>
    change.on ? [...current, change.cardId] : current.filter((id) => id !== change.cardId),
  );

  function toggle(card: WorkCard) {
    const on = !picks.includes(card.id);
    if (on && picks.length >= MY_DAY_SIZE) {
      toast(FULL);
      return;
    }
    startTransition(async () => {
      showPick({ cardId: card.id, on });
      const { reason } = await (on ? pickForMyDayAction(card.id) : unpickFromMyDayAction(card.id));
      if (reason) toast.error(reason);
    });
  }

  return <MyDayContext value={{ picks, toggle }}>{children}</MyDayContext>;
}

/**
 * Up to three cards for today, each in its board's pastel with the board on a chip, the title
 * large and a round tick that finishes it (it moves to its board's Done column); × takes it off.
 * Side by side on wide screens, a row to swipe through on phones. It clears each morning.
 */
export function MyDaySection({ work, timeZone }: { work: WorkCard[]; timeZone: string }) {
  const { picks, toggle } = useMyDay();
  const [burst, setBurst] = useState<string | null>(null);
  const cards = picks.map((id) => work.find((card) => card.id === id)).filter((card) => card !== undefined);
  const full = cards.length >= MY_DAY_SIZE;

  function check(card: WorkCard) {
    const done = card.column.type !== "done";
    if (done) {
      setBurst(card.id);
      window.setTimeout(() => setBurst((current) => (current === card.id ? null : current)), 900);
    }
    startTransition(async () => {
      const { reason } = await finishCardAction(card.id, done);
      if (reason) toast.error(reason);
    });
  }

  return (
    <section aria-labelledby="my-day" className="flex flex-col gap-[10px] md:gap-[14px]">
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-1">
        <h2 id="my-day" className="m-0 font-display text-[22px] leading-[26px] font-bold tracking-[-0.025em] md:text-[26px] md:leading-[30px]">
          My Day
        </h2>
        <span className="text-[13px] font-medium text-ink-muted max-md:ml-auto">
          {full ? (
            FULL
          ) : (
            <>
              <span className="md:hidden">Up to three</span>
              <span className="max-md:hidden">Up to three. It clears each morning.</span>
            </>
          )}
        </span>
      </div>
      <div className="flex snap-x gap-[10px] overflow-x-auto pb-1 md:grid md:grid-cols-3 md:gap-[14px] md:overflow-visible md:pb-0">
        {cards.map((card) => (
          <MyDayCard
            key={card.id}
            card={card}
            timeZone={timeZone}
            burst={burst === card.id}
            onCheck={() => check(card)}
            onRemove={() => toggle(card)}
          />
        ))}
        {cards.length === 0 ? (
          <Slot wide>
            <b className="font-bold text-ink-soft">Nothing for today yet</b>
            <span>
              Press <SunIcon size={12} /> on up to three cards below. It clears each morning.
            </span>
          </Slot>
        ) : (
          Array.from({ length: MY_DAY_SIZE - cards.length }, (_, i) => (
            <Slot key={i}>
              <b className="font-bold text-ink-soft">Room for one more</b>
              <span>
                Press <SunIcon size={12} /> on any card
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
  onRemove,
}: {
  card: WorkCard;
  timeZone: string;
  burst: boolean;
  onCheck: () => void;
  onRemove: () => void;
}) {
  const done = card.column.type === "done";
  const face = cardFace(card, card.column, timeZone);
  const colour = BOARD_COLOUR_CLASSES[card.board.colour];
  // Where it is: the board, and the column unless the card is simply still to do.
  const where = card.column.type === "todo" ? card.board.name : `${card.board.name} · ${card.column.name}`;

  return (
    <article
      className={`relative flex min-h-[150px] flex-[0_0_232px] snap-start flex-col rounded-[20px] py-[14px] pr-[14px] pl-4 md:min-h-[172px] md:rounded-[22px] ${colour.fill}`}
    >
      <span className={`flex h-6 max-w-[calc(100%-32px)] items-center self-start rounded-full bg-surface/60 px-[9px] text-[11px] font-bold ${colour.ink}`}>
        <span className="truncate">{where}</span>
      </span>
      <h3
        className={`m-0 mt-3 line-clamp-3 text-[16px] leading-[21px] font-bold [overflow-wrap:anywhere] md:text-[17px] md:leading-[23px] ${done ? "text-ink-soft" : "text-ink"}`}
      >
        {card.title}
      </h3>
      <div className={`mt-auto flex items-center gap-2 pt-3 text-[12px] leading-4 font-semibold ${colour.ink}`}>
        {face.meta && <span className="min-w-0 truncate">{face.meta.label}</span>}
        <button
          type="button"
          onClick={onCheck}
          aria-pressed={done}
          aria-label={done ? `Not done yet: ${card.title}` : `Done: ${card.title}`}
          className="group/check -m-1 ml-auto flex size-11 flex-none items-center justify-center rounded-full"
        >
          <span
            className={`relative flex size-9 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none ${done ? "bg-done-fill text-surface" : "bg-surface text-transparent shadow-[inset_0_0_0_2px_var(--color-field-line)] group-hover/check:text-done-fill group-hover/check:shadow-[inset_0_0_0_2px_var(--color-done-fill)]"} ${burst ? "done-pop" : ""}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {burst && (
              <span className="done-burst" aria-hidden="true">
                {Array.from({ length: 10 }, (_, i) => (
                  <i
                    key={i}
                    style={
                      {
                        "--a": `${i * 36}deg`,
                        "--c": ["var(--color-done-fill)", "var(--color-accent)", "var(--color-type-waiting)", "var(--color-burst-pink)"][i % 4],
                      } as React.CSSProperties
                    }
                  />
                ))}
              </span>
            )}
          </span>
        </button>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Take “${card.title}” off My Day`}
        className={`absolute top-[10px] right-[10px] flex size-7 items-center justify-center rounded-full opacity-70 hover:bg-surface/60 hover:opacity-100 pointer-coarse:top-1 pointer-coarse:right-1 pointer-coarse:size-11 ${colour.ink}`}
      >
        <X size={14} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </article>
  );
}

function Slot({ wide = false, children }: { wide?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`flex min-h-[150px] flex-col items-start justify-end gap-1 rounded-[20px] border-2 border-dashed border-field-line p-4 text-[13px] leading-[18px] text-ink-muted md:min-h-[172px] md:rounded-[22px] ${wide ? "flex-1 md:col-span-3" : "max-md:hidden"}`}
    >
      <span aria-hidden="true" className="mb-auto flex size-[34px] items-center justify-center rounded-full bg-surface/80 text-ink-soft">
        <Plus size={16} strokeWidth={2.4} />
      </span>
      {children}
    </div>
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
      sun={{ picked: picks.includes(card.id), full: picks.length >= MY_DAY_SIZE, onToggle: () => toggle(card) }}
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
          <h2 id="your-week" className="m-0 text-[18px] leading-6 font-bold">
            Your week
          </h2>
          <p className="mt-[2px] mb-0 text-[14px] text-ink-soft">What you finished, Monday to today.</p>
        </div>
        <button
          type="button"
          onClick={close}
          className="flex h-11 items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold text-ink hover:bg-soft md:h-9"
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
              <span className="pt-[2px] text-[13px] font-bold text-accent-ink">{day.name}</span>
              <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
                {day.cards.map((card) => (
                  <li key={card.id} className="flex items-start gap-2 text-[14px] leading-5 font-semibold">
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="mt-[2px] flex-none">
                      <circle cx="12" cy="12" r="10" className="fill-done-fill" />
                      <path d="M7.5 12.5l3 3 6-6.5" fill="none" className="stroke-surface" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {card.title} <span className="font-medium whitespace-nowrap text-ink-muted">{card.board.name}</span>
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
