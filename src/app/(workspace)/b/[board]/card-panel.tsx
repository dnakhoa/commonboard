"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Check, ChevronDown, Columns3, File as FileIcon, Minus, Plus, Repeat, X } from "lucide-react";
import { type RefObject, startTransition, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SunIcon, TimerIcon } from "@/components/card-tile";
import { FluentEmoji } from "@/components/fluent-emoji";
import { type DrawerDrop, DropOverlay, FIELD, useDropZone } from "@/components/drawer";
import { BOARD_COLOUR_CLASSES, type BoardColour } from "@/lib/boards/colours";
import { shortDay, todayIn } from "@/lib/calendar/calendar";
import {
  MAX_FILE_BYTES,
  MAX_FILES_PER_CARD,
  TOO_MANY_FILES,
  fileAddedOn,
  fileBadge,
  fileSize,
  tooBigReason,
} from "@/lib/cards/files";
import { historyText, historyWhen } from "@/lib/cards/history-text";
import { AFTER_DAYS, AFTER_QUICK_PICKS, afterNext, REPEAT_LABELS, type RepeatRule } from "@/lib/cards/repeats";
import { UploadCancelled, sendFile } from "@/lib/cards/upload";
import type { Column } from "@/server/boards";
import type { CardFile } from "@/server/card-files";
import type { Card, CardDetails } from "@/server/cards";
import {
  type ActionResult,
  addCardFileAction,
  addCardLinkAction,
  addChecklistItemAction,
  cardDetailsAction,
  discardCardFileUploadAction,
  removeCardFileAction,
  removeCardLinkAction,
  removeChecklistItemAction,
  startCardFileUploadAction,
  renameCardAction,
  setCardDueAction,
  setCardNotesAction,
  setCardRepeatAction,
  setCardStartAction,
  setChecklistItemDoneAction,
} from "../../card-actions";
import { lookUpLink } from "../../link-actions";

/** A field's small capitals label in the panel. */
const LABEL = "text-[12px] leading-4 font-bold tracking-[0.02em] text-ink-muted uppercase";

/** A text field in the panel, on the panel's warm fill. */
const PANEL_INPUT =
  "h-12 w-full min-w-0 rounded-[14px] border border-transparent bg-panel-field px-[14px] text-[16px] font-medium text-ink outline-none placeholder:text-ink-faint focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[14px]";

/** Takes files dropped on the open card; set by its Files section once the card has loaded. */
type FileDrop = RefObject<((files: File[]) => void) | null>;

/**
 * A card, open: its title, column, due and start days, how it repeats, My Day and focus, notes,
 * checklist, links, files and history. Every change saves as it is made. On a wide screen it floats
 * over the window's right edge (the board makes room for it); narrower, it is a sheet that rises
 * from the bottom. Esc, the close button and a click outside close it; focus stays inside.
 * Files can be dropped anywhere on it.
 */
export function CardPanel({
  card,
  columns,
  board,
  timeZone,
  myDay,
  onMove,
  onFocus,
  onClose,
}: {
  card: Card | null;
  columns: Column[];
  board: { name: string; icon: string | null; colour: BoardColour };
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  onFocus: () => void;
  onClose: () => void;
}) {
  const column = card && columns.find((each) => each.id === card.columnId);
  const fileDropRef: FileDrop = useRef<((files: File[]) => void) | null>(null);
  const fileDrop: DrawerDrop = {
    label: "Drop to add to this card",
    hint: `Up to ${fileSize(MAX_FILE_BYTES)} each`,
    onFiles: (files) => fileDropRef.current?.(files),
  };
  const dropZone = useDropZone(card ? fileDrop : undefined);
  return (
    <Dialog.Root open={Boolean(card)} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-sheet-scrim transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none lg:bg-transparent" />
        <Dialog.Popup
          aria-label={card?.title ?? "Card"}
          {...dropZone.handlers}
          className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[92dvh] w-full max-w-[640px] flex-col rounded-t-window bg-surface text-ink shadow-sheet outline-none transition-transform duration-200 ease-out data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full motion-reduce:transition-none lg:inset-y-[14px] lg:right-[14px] lg:left-auto lg:mx-0 lg:max-h-none lg:w-[440px] lg:max-w-none lg:rounded-window lg:bg-panel lg:shadow-[var(--shadow-panel),0_0_0_1px_var(--color-panel-line)] lg:backdrop-blur-[30px] lg:data-[ending-style]:translate-x-[calc(100%+14px)] lg:data-[ending-style]:translate-y-0 lg:data-[starting-style]:translate-x-[calc(100%+14px)] lg:data-[starting-style]:translate-y-0"
        >
          {dropZone.over && <DropOverlay drop={fileDrop} />}
          <span aria-hidden="true" className="mx-auto mt-[10px] h-[5px] w-10 flex-none rounded-full bg-field-line lg:hidden" />
          <div className="flex flex-none items-center gap-2 pt-1 pr-2 pl-[18px] lg:pt-4 lg:pr-5 lg:pl-6">
            <span className="flex min-w-0 flex-1 items-center gap-2 text-[12px] font-bold text-ink-muted lg:text-[13px]">
              {board.icon ? (
                <span aria-hidden="true" className="flex-none text-[18px] leading-none">
                  {board.icon}
                </span>
              ) : (
                <span aria-hidden="true" className={`size-[10px] flex-none rounded-[3px] ${BOARD_COLOUR_CLASSES[board.colour].mark}`} />
              )}
              <span className="truncate">
                {board.name}
                {column && ` · ${column.name}`}
              </span>
            </span>
            <Dialog.Close aria-label="Close" className="group/close flex size-11 flex-none items-center justify-center rounded-[11px]">
              <span className="flex size-[34px] items-center justify-center rounded-[11px] bg-soft text-ink-soft group-hover/close:bg-ghost-hover group-hover/close:text-ink">
                <X size={16} strokeWidth={2.2} aria-hidden="true" />
              </span>
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-[22px] overflow-y-auto px-[18px] pt-1 pb-[calc(28px+env(safe-area-inset-bottom))] lg:px-6 lg:pb-7">
            {card && (
              <PanelBody
                key={card.id}
                card={card}
                columns={columns}
                timeZone={timeZone}
                myDay={myDay}
                onMove={onMove}
                onFocus={onFocus}
                fileDropRef={fileDropRef}
              />
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PanelBody({
  card,
  columns,
  timeZone,
  myDay,
  onMove,
  onFocus,
  fileDropRef,
}: {
  card: Card;
  columns: Column[];
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  onFocus: () => void;
  fileDropRef: FileDrop;
}) {
  const [details, setDetails] = useState<CardDetails | null>(null);
  // When the details were read: what "Today" on a file means.
  const [readAt, setReadAt] = useState(() => new Date(0));
  const [version, setVersion] = useState(0);

  // Read again whenever the card changes here or elsewhere, so the history stays true.
  useEffect(() => {
    let stale = false;
    cardDetailsAction(card.id).then(
      (found) => {
        if (stale) return;
        setDetails(found);
        setReadAt(new Date());
      },
      () => !stale && toast.error("Couldn't load the card. Close it and try again."),
    );
    return () => {
      stale = true;
    };
  }, [card.id, card.columnId, card.dueOn, card.startOn, card.title, card.repeats, version]);

  function save(change: () => Promise<ActionResult>) {
    startTransition(async () => {
      const { reason } = await change();
      if (reason) toast.error(reason);
      setVersion((v) => v + 1);
    });
  }

  return (
    <>
      <Dialog.Title render={<div />} className="m-0">
        <Title key={card.title} title={card.title} onSave={(title) => save(() => renameCardAction(card.id, title))} />
      </Dialog.Title>

      <div className="flex flex-col gap-[18px]">
        <div className="flex flex-col gap-2">
          <label className={LABEL} htmlFor="card-column">
            Column
          </label>
          <SelectBox
            id="card-column"
            icon={<Columns3 size={18} strokeWidth={2.2} />}
            value={card.columnId}
            onChange={(value) => onMove(value)}
          >
            {columns.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </SelectBox>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <label className={LABEL} htmlFor="card-due">
              Due
            </label>
            <DayField
              id="card-due"
              day={card.dueOn}
              empty="No due date"
              clearLabel="Take off the due date"
              onPick={(day) => save(() => setCardDueAction(card.id, day))}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <label className={LABEL} htmlFor="card-start">
              Starts
            </label>
            <DayField
              id="card-start"
              day={card.startOn}
              empty="No start date"
              clearLabel="Take off the start date"
              onPick={(day) => save(() => setCardStartAction(card.id, day))}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label className={LABEL} htmlFor="card-repeat">
            Repeats
          </label>
          <SelectBox
            id="card-repeat"
            icon={<Repeat size={18} strokeWidth={2.2} />}
            value={card.repeats ?? "never"}
            onChange={(value) => {
              const rule = value === "never" ? null : (value as RepeatRule);
              const days = rule === "after" ? (card.repeatDays ?? AFTER_DAYS.first) : undefined;
              save(() => setCardRepeatAction(card.id, rule, days));
            }}
          >
            <option value="never">Never</option>
            {(Object.keys(REPEAT_LABELS) as RepeatRule[]).map((rule) => (
              <option key={rule} value={rule}>
                {REPEAT_LABELS[rule]}
              </option>
            ))}
          </SelectBox>
          {card.repeats === "after" && (
            <AfterDone
              // Shows the saved days afresh once a change has gone through.
              key={card.repeatDays}
              days={card.repeatDays ?? AFTER_DAYS.first}
              comesBackOn={card.state === "done" ? card.comesBackOn : null}
              lastDone={card.doneDays}
              today={todayIn(new Date(), timeZone)}
              onDays={(days) => save(() => setCardRepeatAction(card.id, "after", days))}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={myDay.picked}
          onClick={myDay.onToggle}
          className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold whitespace-nowrap lg:pointer-fine:h-10 ${myDay.picked ? "bg-sun-soft text-sun-ink" : "bg-panel-field text-ink hover:bg-ghost-hover"}`}
        >
          <SunIcon />
          {myDay.picked ? "On My Day" : "Add to My Day"}
        </button>
        <button
          type="button"
          onClick={onFocus}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-panel-field px-4 text-[13px] font-bold whitespace-nowrap text-ink hover:bg-ghost-hover lg:pointer-fine:h-10"
        >
          <TimerIcon size={15} />
          Start a 25-min focus
        </button>
      </div>

      {details ? (
        <>
          <Notes key={details.notes} notes={details.notes} onSave={(notes) => save(() => setCardNotesAction(card.id, notes))} />
          <Checklist details={details} cardId={card.id} save={save} />
          <Links details={details} cardId={card.id} save={save} />
          <Files
            files={details.files}
            cardId={card.id}
            timeZone={timeZone}
            now={readAt}
            fileDropRef={fileDropRef}
            save={save}
            onAdded={() => setVersion((v) => v + 1)}
          />
          <section className="flex flex-col gap-2">
            <h3 className={`m-0 ${LABEL}`}>History</h3>
            <ol className="m-0 flex list-none flex-col p-0">
              {details.history.toReversed().map((entry, i) => (
                <li key={i} className="flex items-start gap-[10px] py-[6px] text-[13px] leading-[18px] font-medium text-ink-soft">
                  <span aria-hidden="true" className="flex h-[18px] w-[22px] flex-none items-center justify-center">
                    <span className="size-[7px] rounded-full bg-field-line" />
                  </span>
                  <span className="min-w-0 flex-1">{historyText(entry)}</span>
                  <span className="text-[12px] whitespace-nowrap text-ink-faint tabular-nums">{historyWhen(entry.at, timeZone)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : (
        <p className="text-[13px] text-ink-muted">Loading…</p>
      )}
    </>
  );
}

/** A native select dressed as the panel's field: an icon before the choice, a chevron after. */
/**
 * An "after it's done" card's days: a stepper with quick picks, when it is next back, and the
 * last days it was done. Steps save once they settle, so a run of taps is one change.
 */
function AfterDone({
  days,
  comesBackOn,
  lastDone,
  today,
  onDays,
}: {
  days: number;
  comesBackOn: string | null;
  lastDone: string[];
  today: string;
  onDays: (days: number) => void;
}) {
  const [shown, setShown] = useState(days);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; days: number } | null>(null);
  const save = useRef(onDays);
  const next = afterNext({ days: shown, comesBackOn }, today);

  useEffect(() => {
    save.current = onDays;
  });

  // A step still waiting when the panel closes is saved then.
  useEffect(
    () => () => {
      const waiting = pending.current;
      if (!waiting) return;
      clearTimeout(waiting.timer);
      save.current(waiting.days);
    },
    [],
  );

  function pick(value: number, settle: boolean) {
    const clamped = Math.min(AFTER_DAYS.max, Math.max(AFTER_DAYS.min, value));
    setShown(clamped);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
    if (clamped === days) return;
    if (!settle) return save.current(clamped);
    pending.current = {
      days: clamped,
      timer: setTimeout(() => {
        pending.current = null;
        save.current(clamped);
      }, 600),
    };
  }

  const step =
    "flex size-11 items-center justify-center text-ink-soft disabled:text-ink-faint enabled:hover:text-ink";
  return (
    <>
      <div className="mt-[2px] rounded-[20px] bg-linear-160 from-after-from to-after-to p-4">
        <div className="flex flex-wrap items-center gap-[10px] text-[14px] font-bold text-ink lg:gap-3 lg:text-[15px]">
          Comes back
          <span className="inline-flex h-11 items-center rounded-[14px] bg-surface shadow-[inset_0_0_0_1px_var(--color-line)]">
            <button
              type="button"
              aria-label="One day sooner"
              disabled={shown <= AFTER_DAYS.min}
              onClick={() => pick(shown - 1, true)}
              className={step}
            >
              <Minus size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
            <output aria-live="polite" className="min-w-10 text-center font-display text-[20px] font-extrabold">
              {shown}
            </output>
            <button
              type="button"
              aria-label="One day later"
              disabled={shown >= AFTER_DAYS.max}
              onClick={() => pick(shown + 1, true)}
              className={step}
            >
              <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </span>
          {shown === 1 ? "day" : "days"} after<span className="max-lg:hidden"> you tick it</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-[6px]">
          {AFTER_QUICK_PICKS.map((quick) => (
            <button
              key={quick.days}
              type="button"
              aria-pressed={shown === quick.days}
              onClick={() => pick(quick.days, false)}
              className={`relative flex h-8 items-center rounded-full px-3 text-[12px] font-bold before:absolute before:inset-x-0 before:-inset-y-[6px] ${shown === quick.days ? "bg-ink text-surface" : "bg-surface/75 text-ink-soft hover:text-ink"}`}
            >
              {quick.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] font-medium text-after-hint">Miss a week and it just waits. It never piles up.</p>
      </div>
      <div className="mt-1 flex items-center gap-3 rounded-[18px] bg-next px-4 py-[14px] text-[14px] font-semibold text-next-ink lg:mt-[10px]">
        <FluentEmoji name="seedling" size={26} className="lg:size-[30px]" />
        {next.ready ? (
          <p>
            <span className="max-lg:hidden">Ready now. </span>Tick it and it&rsquo;s back <b>{next.back}</b>.
          </p>
        ) : (
          <p>
            <b>{next.back}</b>.
          </p>
        )}
      </div>
      {lastDone.length > 0 && (
        <div className="mt-[14px] flex flex-col gap-3">
          <span className={LABEL}>Last done</span>
          <ul className="flex flex-col gap-2">
            {lastDone.map((day) => (
              <li key={day} className="flex items-center gap-[10px] text-[14px] font-semibold text-ink-soft">
                <span className="flex size-[22px] flex-none items-center justify-center rounded-full bg-done-fill text-surface">
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                </span>
                {shortDay(day)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function SelectBox({
  id,
  icon,
  value,
  onChange,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-[14px] flex -translate-y-1/2 text-ink-soft">
        {icon}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full appearance-none truncate rounded-[14px] bg-panel-field pr-10 pl-11 text-[16px] font-bold text-ink outline-none lg:text-[15px]"
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        strokeWidth={2.2}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-[14px] -translate-y-1/2 text-ink-muted"
      />
    </div>
  );
}

function Title({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const [draft, setDraft] = useState(title);
  function commit() {
    const next = draft.trim();
    if (!next) setDraft(title);
    else if (next !== title) onSave(next);
  }
  return (
    <>
      <label className="sr-only" htmlFor="card-title">
        Title
      </label>
      <textarea
        id="card-title"
        rows={1}
        value={draft}
        maxLength={200}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="-mx-2 w-[calc(100%+16px)] resize-none rounded-[14px] border border-transparent bg-transparent px-2 py-1 font-display text-[26px] leading-[30px] font-bold tracking-[-0.025em] text-ink [field-sizing:content] outline-none pointer-coarse:py-2 hover:border-line focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[30px] lg:leading-[34px]"
      />
    </>
  );
}

/** A day picked with the browser's own date picker, shown as a chip; × takes it off. */
function DayField({
  id,
  day,
  empty,
  clearLabel,
  onPick,
}: {
  id: string;
  day: string | null;
  empty: string;
  clearLabel: string;
  onPick: (day: string | null) => void;
}) {
  return (
    <div className="relative flex h-12 min-w-0 items-center gap-[10px] rounded-[14px] bg-panel-field pl-[14px] text-[15px] font-bold text-ink has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)]">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-ink-soft">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </svg>
      <span className={`min-w-0 flex-1 truncate ${day ? "" : "font-semibold text-ink-muted"}`}>{day ? shortDay(day) : empty}</span>
      <input
        id={id}
        type="date"
        value={day ?? ""}
        onChange={(event) => event.target.value && onPick(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {day && (
        <button type="button" aria-label={clearLabel} onClick={() => onPick(null)} className="relative z-10 flex size-11 flex-none items-center justify-center rounded-[12px] text-ink-muted hover:text-ink">
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function Notes({ notes, onSave }: { notes: string; onSave: (notes: string) => void }) {
  const [draft, setDraft] = useState(notes);
  return (
    <section className="flex flex-col gap-2">
      <label className={LABEL} htmlFor="card-notes">
        Notes
      </label>
      <textarea
        id="card-notes"
        value={draft}
        placeholder="Anything worth remembering"
        maxLength={20000}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => draft !== notes && onSave(draft)}
        className="min-h-[96px] w-full resize-y rounded-[14px] border border-transparent bg-panel-field px-[14px] py-3 text-[16px] leading-[22px] font-medium text-ink outline-none placeholder:text-ink-faint focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[14px]"
      />
    </section>
  );
}

function Checklist({
  details,
  cardId,
  save,
}: {
  details: CardDetails;
  cardId: string;
  save: (change: () => Promise<ActionResult>) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const items = details.checklist;
  const done = items.filter((item) => item.done).length;

  function add() {
    const text = draft.trim();
    if (!text) return setAdding(false);
    setDraft("");
    save(() => addChecklistItemAction(cardId, text));
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className={`m-0 flex items-center gap-2 ${LABEL}`}>
        Checklist
        {items.length > 0 && (
          <span className="tracking-normal text-ink-faint normal-case tabular-nums">
            {done} of {items.length}
          </span>
        )}
      </h3>
      {items.length > 0 && (
        <div aria-hidden="true" className="h-[6px] overflow-hidden rounded-full bg-panel-field">
          <i className="block h-full rounded-full bg-done-fill" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((item) => (
          <li key={item.id} className="group/item flex min-h-11 items-center gap-[10px] text-[14px] font-semibold md:min-h-9">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.done}
              aria-label={item.text}
              onClick={() => save(() => setChecklistItemDoneAction(item.id, !item.done))}
              className="-m-3 flex size-11 flex-none items-center justify-center md:-m-[6px] md:size-8"
            >
              <span
                className={`flex size-[22px] items-center justify-center rounded-full border-2 ${item.done ? "border-done-fill bg-done-fill text-surface" : "border-field-line bg-surface text-transparent"}`}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
            </button>
            <span className={`min-w-0 flex-1 ${item.done ? "text-ink-muted line-through" : "text-ink-soft"}`}>{item.text}</span>
            <button
              type="button"
              aria-label={`Remove ${item.text}`}
              onClick={() => save(() => removeChecklistItemAction(item.id))}
              className={`${FIELD.iconButton} opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100`}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {adding ? (
        <input
          autoFocus
          aria-label="New item"
          value={draft}
          maxLength={200}
          placeholder="What needs doing?"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
            if (event.key === "Escape") {
              event.stopPropagation();
              setDraft("");
              setAdding(false);
            }
          }}
          className={PANEL_INPUT}
        />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={`${FIELD.ghost} self-start px-0 font-bold`}>
          <Plus size={16} aria-hidden="true" />
          Add an item
        </button>
      )}
    </section>
  );
}

function Links({
  details,
  cardId,
  save,
}: {
  details: CardDetails;
  cardId: string;
  save: (change: () => Promise<ActionResult>) => void;
}) {
  const [draft, setDraft] = useState("");
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function add() {
    const text = draft.trim();
    if (!text) return;
    setLooking(true);
    setProblem(null);
    startTransition(async () => {
      const found = await lookUpLink(text);
      setLooking(false);
      if (!found) {
        setProblem("That doesn't look like a web link or a DOI.");
        return;
      }
      setDraft("");
      save(() => addCardLinkAction(cardId, found.url, found.title));
    });
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className={`m-0 ${LABEL}`}>Links</h3>
      {details.links.map((link) => {
        const host = hostOf(link.url);
        return (
          <div key={link.id} className="flex items-center gap-[10px] rounded-[14px] bg-panel-field py-2 pr-1 pl-[10px]">
            <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-[10px] bg-surface text-[11px] font-extrabold text-ink-muted uppercase">
              {host === "doi.org" ? "DOI" : host.slice(0, 2)}
            </span>
            <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:underline">
              <span className="block truncate text-[13px] leading-[18px] font-semibold text-ink">{link.title || link.url}</span>
              <span className="block truncate text-[12px] leading-4 text-ink-muted">{host}</span>
            </a>
            <button type="button" aria-label={`Remove ${link.title || host}`} onClick={() => save(() => removeCardLinkAction(link.id))} className={FIELD.iconButton}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      {looking && <span className={FIELD.hint}>Looking it up…</span>}
      {problem && (
        <span role="alert" className="text-[12px] leading-4 font-semibold text-danger">
          {problem}
        </span>
      )}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <label className="sr-only" htmlFor="card-link">
          Paste a link or DOI
        </label>
        <input
          id="card-link"
          value={draft}
          placeholder="Paste a link or DOI"
          onChange={(event) => setDraft(event.target.value)}
          className={PANEL_INPUT}
        />
        <button
          type="submit"
          className="inline-flex h-12 flex-none items-center rounded-[14px] bg-surface px-4 text-[14px] font-bold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft"
        >
          Add
        </button>
      </form>
    </section>
  );
}

/** A file on its way to the card. */
type Upload = {
  key: string;
  name: string;
  percent: number;
  /**
   * sending: the bytes are on their way to storage. adding: they arrived and are going on the
   * card. added: on the card, until the panel reads it back.
   */
  phase: "sending" | "adding" | "added";
  fileId: string | null;
};

/** How long a removed file waits for Undo before it is deleted. */
const UNDO_MS = 8000;

function Files({
  files,
  cardId,
  timeZone,
  now,
  fileDropRef,
  save,
  onAdded,
}: {
  files: CardFile[];
  cardId: string;
  timeZone: string;
  now: Date;
  fileDropRef: FileDrop;
  save: (change: () => Promise<ActionResult>) => void;
  onAdded: () => void;
}) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [removed, setRemoved] = useState<CardFile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const cancelled = useRef(new Set<string>());
  const stopSending = useRef(new Map<string, () => void>());
  const removal = useRef<{ file: CardFile; timer: ReturnType<typeof setTimeout> } | null>(null);

  const onCard = (upload: Upload) => upload.fileId !== null && files.some((file) => file.id === upload.fileId);
  const inFlight = uploads.filter((upload) => !onCard(upload));

  function addFiles(chosen: File[]) {
    if (chosen.length === 0) return;
    setProblem(null);
    let room = MAX_FILES_PER_CARD - files.length - inFlight.length;
    for (const file of chosen) {
      const big = tooBigReason(file.name, file.size);
      if (big) {
        setProblem(big);
        continue;
      }
      if (room <= 0) {
        setProblem(TOO_MANY_FILES);
        break;
      }
      room -= 1;
      void upload(file);
    }
  }

  async function upload(file: File) {
    const key = crypto.randomUUID();
    const change = (patch: Partial<Upload>) =>
      setUploads((all) => all.map((each) => (each.key === key ? { ...each, ...patch } : each)));
    const fail = (reason: string) => {
      setUploads((all) => all.filter((each) => each.key !== key));
      setProblem(reason);
    };
    setUploads((all) => [...all, { key, name: file.name, percent: 0, phase: "sending", fileId: null }]);

    const start = await startCardFileUploadAction(cardId, { name: file.name, size: file.size });
    if (cancelled.current.has(key)) return;
    if (start.reason !== null) return fail(start.reason);

    const sending = sendFile(start.url, file, (percent) => change({ percent }));
    stopSending.current.set(key, sending.cancel);
    try {
      await sending.done;
    } catch (error) {
      if (!(error instanceof UploadCancelled)) fail(`Couldn't upload ${file.name}. Try again.`);
      return;
    } finally {
      stopSending.current.delete(key);
    }
    if (cancelled.current.has(key)) {
      void discardCardFileUploadAction(cardId, start.path);
      return;
    }

    change({ percent: 100, phase: "adding" });
    const added = await addCardFileAction(cardId, start.path, file.name);
    if (added.reason !== null) return fail(added.reason);
    change({ phase: "added", fileId: added.id });
    onAdded();
  }

  function cancel(key: string) {
    cancelled.current.add(key);
    stopSending.current.get(key)?.();
    setUploads((all) => all.filter((each) => each.key !== key));
  }

  function finishRemoval() {
    const pending = removal.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    removal.current = null;
    setRemoved(null);
    save(() => removeCardFileAction(pending.file.id));
  }

  function remove(file: CardFile) {
    finishRemoval();
    setProblem(null);
    setUploads((all) => all.filter((each) => each.fileId !== file.id));
    removal.current = { file, timer: setTimeout(finishRemoval, UNDO_MS) };
    setRemoved(file);
  }

  function undo() {
    const pending = removal.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    removal.current = null;
    setRemoved(null);
  }

  // Dropped files come here, and a removal still waiting for Undo finishes when the card closes.
  const latest = useRef({ addFiles, finishRemoval });
  useEffect(() => {
    latest.current = { addFiles, finishRemoval };
  });
  useEffect(() => {
    const handlers = latest;
    fileDropRef.current = (dropped) => handlers.current.addFiles(dropped);
    return () => {
      fileDropRef.current = null;
      handlers.current.finishRemoval();
    };
  }, [fileDropRef]);

  const shown = files.filter((file) => file.id !== removed?.id);

  return (
    <section className="flex flex-col gap-2">
      <h3 className={`m-0 ${LABEL}`}>Files</h3>

      {shown.map((file) => (
        <FileRow
          key={file.id}
          name={file.name}
          detail={`${fileSize(file.sizeBytes)} · ${fileAddedOn(file.addedAt, now, timeZone)}`}
          href={`/files/${file.id}`}
          action={{ label: `Remove ${file.name}`, run: () => remove(file) }}
        />
      ))}
      {inFlight.map((upload) => (
        <FileRow
          key={upload.key}
          name={upload.name}
          detail={upload.phase === "sending" ? `Uploading… ${upload.percent}%` : "Adding…"}
          percent={upload.phase === "sending" ? upload.percent : null}
          action={upload.phase === "sending" ? { label: `Cancel upload of ${upload.name}`, run: () => cancel(upload.key) } : null}
        />
      ))}

      {removed && (
        <div role="status" className="flex items-center justify-between gap-[10px] rounded-[10px] bg-soft py-1 pr-1 pl-3">
          <span className="min-w-0 truncate text-[12px] leading-4 text-ink-soft">Removed {removed.name}</span>
          <button
            type="button"
            onClick={undo}
            className="h-11 flex-none rounded-[10px] px-[10px] text-[13px] font-semibold text-accent-ink hover:bg-ghost-hover md:pointer-fine:h-9"
          >
            Undo
          </button>
        </div>
      )}

      {problem && (
        <span role="alert" className="text-[12px] leading-4 font-semibold text-danger">
          {problem}
        </span>
      )}

      <div className="flex flex-wrap items-center gap-[6px]">
        <button type="button" onClick={() => picker.current?.click()} className={`${FIELD.ghost} px-0`}>
          <Plus size={16} aria-hidden="true" />
          Add a file
        </button>
        <span className={FIELD.hint}>
          <span className="pointer-coarse:hidden">or drop files on this card · up to {fileSize(MAX_FILE_BYTES)} each</span>
          <span className="hidden pointer-coarse:inline">Up to {fileSize(MAX_FILE_BYTES)} each</span>
        </span>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
      </div>
    </section>
  );
}

/** A file on the card, or on its way: shaped like a link's row. */
function FileRow({
  name,
  detail,
  href,
  percent = null,
  action,
}: {
  name: string;
  detail: string;
  /** Where the name opens the file; none while it uploads. */
  href?: string;
  /** How much has been sent, drawn as a bar along the row's foot. */
  percent?: number | null;
  action: { label: string; run: () => void } | null;
}) {
  const badge = fileBadge(name);
  const text = (
    <>
      <span className="block truncate text-[13px] leading-[18px] font-semibold text-ink">{name}</span>
      <span className="block truncate text-[12px] leading-4 text-ink-muted">{detail}</span>
    </>
  );
  return (
    <div className="relative flex items-center gap-[10px] overflow-hidden rounded-[10px] border border-line bg-surface py-2 pr-1 pl-[10px]">
      <span aria-hidden="true" className="flex size-7 flex-none items-center justify-center rounded-lg bg-soft text-[11px] font-extrabold text-ink-muted uppercase">
        {badge || <FileIcon size={14} />}
      </span>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:underline">
          {text}
        </a>
      ) : (
        <span className="min-w-0 flex-1">{text}</span>
      )}
      {action ? (
        <button type="button" aria-label={action.label} onClick={action.run} className={FIELD.iconButton}>
          <X size={14} aria-hidden="true" />
        </button>
      ) : (
        <span aria-hidden="true" className="size-11 flex-none md:size-9" />
      )}
      {percent !== null && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[3px] bg-accent transition-[width] duration-150 ease-linear motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      )}
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
