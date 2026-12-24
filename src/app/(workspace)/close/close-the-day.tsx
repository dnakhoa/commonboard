"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES, type BoardColour } from "@/lib/boards/colours";
import { cardsText } from "@/lib/cards/card-moves";
import { type Feeling, FEELINGS, LINE_MAX, lineCount } from "@/lib/home/close-day";
import type { CloseChoice } from "@/server/day-closings";
import { somedayAskAction } from "../someday-actions";
import { useSendToSomeday } from "../someday-question";
import { closeDayAction } from "./actions";

export type OpenPick = { id: string; title: string; colour: BoardColour; part: "day" | "evening"; meta: string };

const CHOICES: { value: CloseChoice; label: string }[] = [
  { value: "tomorrow", label: "Tomorrow" },
  { value: "someday", label: "Someday" },
  { value: "let_go", label: "Let it go" },
];

const BLOCK = "mt-[14px] rounded-2xl bg-close-block px-5 py-[18px] shadow-[inset_0_0_0_1px_var(--color-line)]";
const BLOCK_TITLE = "m-0 mb-3 font-display text-[18px] leading-[22px] font-semibold tracking-[-0.02em]";

/**
 * Close the day's sheet: what was finished today, each card still open with Tomorrow, Someday or
 * Let it go (Tomorrow to start), how today felt and one line, then the tea button that applies
 * it all at once. Choosing moves nothing: cards move only when the day closes. Someday on a board
 * with no set-aside column asks first: "Add a Someday column" adds the empty column, and "Keep it"
 * or the toast's Undo turn the choice back to Tomorrow. `nudge` is the foot's slot for the nudge
 * time.
 */
export function CloseTheDay({
  day,
  done,
  open,
  nudge,
}: {
  day: string;
  done: { id: string; title: string }[];
  open: OpenPick[];
  nudge?: React.ReactNode;
}) {
  const router = useRouter();
  const [choices, setChoices] = useState<Record<string, CloseChoice>>({});
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [line, setLine] = useState("");
  const [closing, startClosing] = useTransition();
  const { askAboutSomeday, question } = useSendToSomeday();
  const feltId = useId();
  const count = lineCount(line);

  const choiceFor = (id: string) => choices[id] ?? "tomorrow";
  const choose = (id: string, choice: CloseChoice) => setChoices((now) => ({ ...now, [id]: choice }));

  async function chooseSomeday(card: OpenPick) {
    choose(card.id, "someday");
    const backToTomorrow = () => choose(card.id, "tomorrow");
    const { reason, ask } = await answered(somedayAskAction(card.id), { ask: null });
    if (reason) {
      backToTomorrow();
      toast.error(reason);
    }
    if (ask) askAboutSomeday(ask, { onKept: backToTomorrow, onUndone: backToTomorrow });
  }

  function close(event: React.FormEvent) {
    event.preventDefault();
    startClosing(async () => {
      const picked = open.map((card) => ({ card: card.id, choice: choiceFor(card.id) }));
      const { reason, didNotFit } = await answered(closeDayAction(day, picked, feeling, line), { didNotFit: [] });
      if (reason) {
        toast.error(reason);
        return;
      }
      for (const id of didNotFit) {
        const card = open.find((each) => each.id === id);
        toast(`${card ? cardsText([card.title]) : "A card"} didn't fit tomorrow's My Day, so it stays on its board.`);
      }
      router.push("/");
    });
  }

  return (
    // data-closing tips the bamboo spout in the page's head (bamboo-spout.tsx) while the day closes.
    <form
      onSubmit={close}
      data-closing={closing || undefined}
      className="mt-0 rounded-t-window border border-b-0 border-close-sheet-line bg-close-sheet px-[14px] pt-1 backdrop-blur-[26px] md:mt-[22px] md:rounded-window md:border-0 md:px-[22px] md:pt-2 md:pb-[22px] md:shadow-close-sheet"
    >
      <section aria-labelledby="done-today" className={BLOCK}>
        <h2 id="done-today" className={BLOCK_TITLE}>
          Done today
        </h2>
        {done.length === 0 ? (
          <p className="m-0 text-[14px] text-ink-muted">Nothing finished today. That&apos;s allowed.</p>
        ) : (
          <ul className="m-0 flex list-none flex-wrap gap-[6px] p-0 md:grid md:grid-cols-2 md:gap-x-[18px] md:gap-y-2">
            {done.map((card) => (
              <li
                key={card.id}
                className="inline-flex h-[30px] max-w-full items-center gap-[6px] rounded-full bg-done-chip pr-[10px] pl-[5px] text-[12px] font-semibold text-done-chip-ink md:flex md:h-auto md:gap-[10px] md:rounded-none md:bg-transparent md:p-0 md:text-[14px] md:font-medium md:text-ink-soft"
              >
                <Check />
                <span className="min-w-0 truncate">{card.title}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="still-open" className={BLOCK}>
        <h2 id="still-open" className={BLOCK_TITLE}>
          Still open
        </h2>
        {open.length === 0 ? (
          <p className="m-0 text-[14px] text-ink-muted">Nothing left open. Tomorrow starts fresh.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {open.map((card) => (
              <OpenRow
                key={card.id}
                card={card}
                choice={choiceFor(card.id)}
                onChoose={(choice) => (choice === "someday" ? chooseSomeday(card) : choose(card.id, choice))}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby={feltId} className={BLOCK}>
        <h2 id={feltId} className={BLOCK_TITLE}>
          Today felt
        </h2>
        <div role="radiogroup" aria-labelledby={feltId} className="flex gap-[6px] md:gap-[10px]">
          {FEELINGS.map((f) => (
            <label
              key={f.value}
              className="flex flex-1 cursor-pointer flex-col items-center gap-[6px] rounded-xl border-2 border-transparent bg-panel-field pt-3 pb-[10px] text-[12px] font-semibold text-ink-muted outline-offset-2 transition-transform has-checked:-translate-y-[3px] has-checked:border-mini-new-ring has-checked:bg-surface has-checked:text-mini-new-ink has-checked:shadow-feeling-on has-focus-visible:outline-2 has-focus-visible:outline-accent motion-reduce:transition-none"
            >
              <input
                type="radio"
                name="feeling"
                value={f.value}
                checked={feeling === f.value}
                onChange={() => setFeeling(f.value)}
                className="sr-only"
              />
              <PixelIcon name={f.face} scale={3} className="max-md:size-8" />
              {f.word}
            </label>
          ))}
        </div>
        <div className="mt-3 flex h-12 items-center gap-2 rounded-[14px] bg-surface px-4 shadow-[inset_0_0_0_1px_var(--color-line)] has-focus-visible:outline-2 has-focus-visible:outline-accent">
          <input
            type="text"
            value={line}
            maxLength={LINE_MAX}
            onChange={(event) => setLine(event.target.value)}
            aria-label="One line about today"
            aria-describedby={count ? "line-count" : undefined}
            placeholder="One line about today, if you like"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-faint md:text-[14px]"
          />
          {count && (
            <span id="line-count" className="flex-none text-[12px] font-medium text-ink-muted tabular-nums">
              {count}
            </span>
          )}
        </div>
      </section>

      {/* The foot: the nudge time on the left, the tea button on the right. On a phone
          the button runs the full width and stays in reach above the tab bar. */}
      <div className="mt-[18px] flex items-center gap-3 max-md:sticky max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:-mx-[14px] max-md:border-t max-md:border-line max-md:bg-panel max-md:px-[14px] max-md:py-3">
        {nudge}
        <button
          type="submit"
          disabled={closing}
          className="flex h-[50px] items-center gap-[10px] rounded-2xl bg-linear-135 from-ask-yes-from to-ask-yes-to pr-[22px] pl-[14px] text-[15px] font-semibold text-ask-yes-ink shadow-ask-yes outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-70 max-md:w-full max-md:justify-center md:ml-auto"
        >
          <PixelIcon name="tea" scale={2} className="-my-1" />
          Close the day
        </button>
      </div>
      {question}
    </form>
  );
}

/**
 * One open card: its title and where it comes from, then its three choices as a labelled group.
 * Each choice draws 32 px tall, as the artboard does, and takes taps 6 px above and below it, so
 * the target is 44 px.
 */
function OpenRow({ card, choice, onChoose }: { card: OpenPick; choice: CloseChoice; onChoose: (c: CloseChoice) => void }) {
  const titleId = useId();
  return (
    <li className="flex flex-wrap items-center gap-3 py-[10px] not-first:shadow-[0_-1px_0_var(--color-line)] md:flex-nowrap">
      <div className="min-w-0">
        <p id={titleId} className="m-0 text-[15px] leading-5 font-semibold [overflow-wrap:anywhere]">
          {card.title}
        </p>
        <p className="m-0 mt-[2px] flex items-center gap-[6px] text-[12px] leading-4 text-ink-muted">
          <span aria-hidden="true" className={`size-2 flex-none rounded-[3px] ${BOARD_COLOUR_CLASSES[card.colour].mark}`} />
          {card.meta}
        </p>
      </div>
      <div
        role="radiogroup"
        aria-labelledby={titleId}
        className="flex w-full gap-[2px] rounded-xl bg-segments p-[3px] md:ml-auto md:w-auto"
      >
        {CHOICES.map((option) => (
          <label
            key={option.value}
            className="relative flex h-8 flex-1 cursor-pointer items-center justify-center rounded-[9px] px-3 text-[12px] font-semibold whitespace-nowrap text-ink-muted outline-offset-1 after:absolute after:inset-x-0 after:-inset-y-1.5 has-checked:bg-segment-on has-checked:text-ink has-checked:shadow-segment-on has-focus-visible:outline-2 has-focus-visible:outline-accent md:flex-none"
          >
            <input
              type="radio"
              name={`choice-${card.id}`}
              value={option.value}
              checked={choice === option.value}
              onChange={() => onChoose(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </li>
  );
}

function Check() {
  return (
    <span aria-hidden="true" className="flex size-5 flex-none items-center justify-center rounded-full bg-done-fill text-surface md:size-[22px]">
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}
