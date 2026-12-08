"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, startTransition, use, useOptimistic, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { CardTile, SunIcon } from "@/components/card-tile";
import { boardPath } from "@/lib/boards/board-link";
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
 * Up to three cards for today, on a warm card at the top of Home. A round check finishes a pick
 * (it moves to its board's Done column); × takes it off. It clears each morning.
 */
export function MyDaySection({ work, timeZone }: { work: WorkCard[]; timeZone: string }) {
  const { picks, toggle } = useMyDay();
  const [burst, setBurst] = useState<string | null>(null);
  const cards = picks.map((id) => work.find((card) => card.id === id)).filter((card) => card !== undefined);
  const full = cards.length >= MY_DAY_SIZE;
  const note = full ? FULL : cards.length > 0 ? "Up to three for today. It clears each morning." : "";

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
    <section aria-labelledby="my-day" className="flex flex-col gap-3 rounded-2xl border border-warm-line bg-warm p-4">
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-1">
        <span className="text-sun">
          <SunIcon size={22} />
        </span>
        <h2 id="my-day" className="m-0 text-[18px] leading-6 font-bold tracking-[-0.01em]">
          My Day
        </h2>
        {note && <span className="text-[13px] font-medium text-ink-muted">{note}</span>}
      </div>
      <div className="grid gap-[10px] md:grid-cols-3">
        {cards.map((card) => {
          const done = card.column.type === "done";
          const face = cardFace(card, card.column, timeZone);
          return (
            <article
              key={card.id}
              className="relative flex min-h-14 items-start gap-[10px] rounded-xl border border-card-line bg-surface p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:min-h-[92px]"
            >
              <button
                type="button"
                onClick={() => check(card)}
                aria-pressed={done}
                aria-label={done ? `Not done yet: ${card.title}` : `Done: ${card.title}`}
                className="group/check -my-[10px] -mr-2 -ml-[10px] flex size-11 flex-none items-center justify-center rounded-xl"
              >
                <span
                  className={`relative flex size-6 items-center justify-center rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none ${done ? "border-done-fill bg-done-fill text-surface" : "border-field-line bg-surface text-transparent group-hover/check:border-done-fill group-hover/check:text-done-fill"} ${burst === card.id ? "done-pop" : ""}`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                  {burst === card.id && (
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
              <div className="flex min-w-0 flex-1 flex-col gap-[6px] pr-6">
                <h3 className={`m-0 line-clamp-3 text-[14px] leading-5 font-semibold [overflow-wrap:anywhere] ${done ? "text-ink-soft" : "text-ink"}`}>
                  {card.title}
                </h3>
                <div className="flex flex-wrap gap-x-[10px] gap-y-1 text-[12px] leading-4 font-semibold text-ink-muted">
                  {face.meta && <span className={face.meta.kind === "finished" ? "text-done" : ""}>{face.meta.label}</span>}
                  <span>
                    {card.board.icon && <span aria-hidden="true">{card.board.icon} </span>}
                    {card.board.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggle(card)}
                aria-label={`Take “${card.title}” off My Day`}
                className="absolute top-[6px] right-[6px] flex size-7 items-center justify-center rounded-lg text-ink-faint hover:bg-ghost-hover hover:text-ink pointer-coarse:top-[2px] pointer-coarse:right-[2px] pointer-coarse:size-11"
              >
                <X size={14} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </article>
          );
        })}
        {cards.length === 0 ? (
          <Slot wide>Pick up to three things for today from the cards below. It clears each morning.</Slot>
        ) : (
          Array.from({ length: MY_DAY_SIZE - cards.length }, (_, i) => (
            <Slot key={i}>{i === 0 ? "Add one more from the cards below" : "Room for one more"}</Slot>
          ))
        )}
      </div>
    </section>
  );
}

function Slot({ wide = false, children }: { wide?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`flex min-h-14 items-center justify-center rounded-xl border-[1.5px] border-dashed border-warm-line p-3 text-center text-[13px] leading-[18px] font-medium text-ink-muted md:min-h-[92px] ${wide ? "md:col-span-3" : "max-md:hidden"}`}
    >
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
      where={{ icon: card.board.icon, label: `${card.board.name} · ${card.column.name}` }}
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
