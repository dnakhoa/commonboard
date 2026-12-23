"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Archive, Check, ChevronDown, Columns3, File as FileIcon, Minus, Plus, Repeat, X } from "lucide-react";
import { type RefObject, startTransition, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SunIcon, TimerIcon } from "@/components/card-tile";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { type DrawerDrop, DropOverlay, FIELD, PANEL, PanelClose, useDropZone } from "@/components/drawer";
import { trimmed, useDraft } from "@/components/use-draft";
import { answered, NO_ANSWER } from "@/lib/answered";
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
import { AFTER_DAYS, AFTER_QUICK_PICKS, afterNext, REPEAT_LABELS, type RepeatRule } from "@/lib/cards/repeats";
import { UploadCancelled, sendFile } from "@/lib/cards/upload";
import { isEnter } from "@/lib/keys";
import type { OnBoard } from "@/lib/people/on-board";
import { rememberCard } from "@/lib/search/last-card";
import type { Column, Label } from "@/server/boards";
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
import { CardComments } from "./card-comments";
import { CardHistory } from "./card-history";
import { CardLabels } from "./card-labels";
import { CardWho } from "./card-who";

/** Takes files dropped on the open card; set by its Files section once the card has loaded. */
type FileDrop = RefObject<((files: File[]) => void) | null>;

/**
 * A card, open: its title, column, who has it, due and start days, how it repeats, My Day and focus, notes,
 * checklist, links, files, comments and history. Every change saves as it is made. On a wide screen it floats
 * over the window's right edge (the board makes room for it); narrower, it is a sheet that rises
 * from the bottom. Esc, the close button and a click outside close it; focus stays inside.
 * Files can be dropped anywhere on it. With `readOnly` (someone who can only view the board)
 * every field is shown and none can be changed; its links and files still open, and they can comment.
 */
export function CardPanel({
  card,
  columns,
  board,
  timeZone,
  myDay,
  onMove,
  onFocus,
  onArchive,
  labels,
  people,
  hasLetter,
  canManage,
  onClose,
  readOnly = false,
}: {
  card: Card | null;
  columns: Column[];
  board: { name: string; icon: string | null; colour: BoardColour };
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  onFocus: () => void;
  /** Takes the card off the board; the panel closes. */
  onArchive: () => void;
  /** The board's labels. */
  labels: Label[];
  /** Everyone on the board. */
  people: OnBoard[];
  /** A letter about this card is waiting for the person; opening the card reads it. */
  hasLetter: boolean;
  /** The person owns the board, so may remove anyone's comment. */
  canManage: boolean;
  onClose: () => void;
  readOnly?: boolean;
}) {
  const column = card && columns.find((each) => each.id === card.columnId);
  const fileDropRef: FileDrop = useRef<((files: File[]) => void) | null>(null);
  const fileDrop: DrawerDrop = {
    label: "Drop to add to this card",
    hint: `Up to ${fileSize(MAX_FILE_BYTES)} each`,
    onFiles: (files) => fileDropRef.current?.(files),
  };
  const dropZone = useDropZone(card && !readOnly ? fileDrop : undefined);
  return (
    <Dialog.Root open={Boolean(card)} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={PANEL.backdrop} />
        <Dialog.Popup aria-label={card?.title ?? "Card"} {...dropZone.handlers} className={PANEL.popup}>
          {dropZone.over && <DropOverlay drop={fileDrop} />}
          <span aria-hidden="true" className={PANEL.grab} />
          <div className={PANEL.head}>
            <span className="flex min-w-0 flex-1 items-center gap-2 text-[12px] font-semibold text-ink-muted lg:text-[13px]">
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
            <PanelClose />
          </div>
          <div className={PANEL.body}>
            {card && (
              <PanelBody
                key={card.id}
                card={card}
                columns={columns}
                timeZone={timeZone}
                myDay={myDay}
                onMove={onMove}
                onFocus={onFocus}
                onArchive={onArchive}
                labels={labels}
                people={people}
                hasLetter={hasLetter}
                canManage={canManage}
                fileDropRef={fileDropRef}
                readOnly={readOnly}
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
  onArchive,
  labels,
  people,
  hasLetter,
  canManage,
  fileDropRef,
  readOnly,
}: {
  card: Card;
  columns: Column[];
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  onFocus: () => void;
  onArchive: () => void;
  labels: Label[];
  people: OnBoard[];
  hasLetter: boolean;
  canManage: boolean;
  fileDropRef: FileDrop;
  readOnly: boolean;
}) {
  const [details, setDetails] = useState<CardDetails | null>(null);
  // When the details were read: what "Today" on a file means.
  const [readAt, setReadAt] = useState(() => new Date(0));
  const [version, setVersion] = useState(0);

  // Search then offers what comes next for this one.
  useEffect(() => rememberCard(card.id), [card.id]);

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
  }, [card.id, card.columnId, card.dueOn, card.startOn, card.title, card.repeats, card.assigneeId, version]);

  function save(change: () => Promise<ActionResult>) {
    startTransition(async () => {
      const { reason } = await answered(change());
      if (reason) toast.error(reason);
      setVersion((v) => v + 1);
    });
  }

  return (
    <>
      <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-[22px] border-0 p-0">
        <Dialog.Title render={<div />} className="m-0">
          <Title title={card.title} onSave={(title) => save(() => renameCardAction(card.id, title))} />
        </Dialog.Title>

        <div className="flex flex-col gap-[18px]">
          <div className="flex flex-col gap-2">
            <label className={FIELD.label} htmlFor="card-column">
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

          <CardWho card={card} people={people} />

          <div className="grid grid-cols-2 gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <label className={FIELD.label} htmlFor="card-due">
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
              <label className={FIELD.label} htmlFor="card-start">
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
            <label className={FIELD.label} htmlFor="card-repeat">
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

          <CardLabels cardId={card.id} labelIds={card.labelIds} labels={labels} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={myDay.picked}
            onClick={myDay.onToggle}
            className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-[13px] font-semibold whitespace-nowrap lg:pointer-fine:h-10 ${myDay.picked ? "bg-sun-soft text-sun-ink" : "bg-panel-field text-ink hover:bg-ghost-hover"}`}
          >
            <SunIcon />
            {myDay.picked ? "On My Day" : "Add to My Day"}
          </button>
          <button
            type="button"
            onClick={onFocus}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-panel-field px-4 text-[13px] font-semibold whitespace-nowrap text-ink hover:bg-ghost-hover lg:pointer-fine:h-10"
          >
            <TimerIcon size={15} />
            Start a 25-min focus
          </button>
        </div>

        {details ? (
          <>
            <Notes notes={details.notes} onSave={(notes) => save(() => setCardNotesAction(card.id, notes))} />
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
          </>
        ) : (
          <p className="text-[13px] text-ink-muted">Loading…</p>
        )}
      </fieldset>
      {/* Outside the fieldset: someone who can only view the board can still comment. */}
      <CardComments
        card={card}
        people={people}
        isOwner={canManage}
        hasLetter={hasLetter}
        timeZone={timeZone}
      />
      {details && <CardHistory history={details.history} people={people} timeZone={timeZone} />}
      {!readOnly && (
        <div className="flex border-t border-line pt-4">
          <button type="button" onClick={onArchive} className={`${FIELD.ghost} -ml-[10px] flex-none whitespace-nowrap`}>
            <Archive size={16} aria-hidden="true" />
            Archive card
          </button>
        </div>
      )}
    </>
  );
}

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
      <div className="mt-[2px] rounded-2xl bg-linear-160 from-after-from to-after-to p-4">
        <div className="flex flex-wrap items-center gap-[10px] text-[14px] font-semibold text-ink lg:gap-3 lg:text-[15px]">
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
            <output aria-live="polite" className="min-w-10 text-center font-display text-[20px] font-semibold">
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
              className={`relative flex h-8 items-center rounded-full px-3 text-[12px] font-semibold before:absolute before:inset-x-0 before:-inset-y-[6px] ${shown === quick.days ? "bg-ink text-surface" : "bg-surface/75 text-ink-soft hover:text-ink"}`}
            >
              {quick.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] font-normal text-after-hint">Miss a week and it just waits. It never piles up.</p>
      </div>
      <div className="mt-1 flex items-center gap-3 rounded-xl bg-next px-4 py-[14px] text-[14px] font-medium text-next-ink lg:mt-[10px]">
        <PixelIcon name="sprout" scale={2} />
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
          <span className={FIELD.label}>Last done</span>
          <ul className="flex flex-col gap-2">
            {lastDone.map((day) => (
              <li key={day} className="flex items-center gap-[10px] text-[14px] font-medium text-ink-soft">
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

/** A native select dressed as the panel's field: an icon before the choice, a chevron after. */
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
        className="h-12 w-full appearance-none truncate rounded-[14px] bg-panel-field pr-10 pl-11 text-[16px] font-semibold text-ink outline-none lg:text-[15px]"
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
  const { draft, setDraft, commit } = useDraft(title, onSave, trimmed);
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
          if (isEnter(event)) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="-mx-2 w-[calc(100%+16px)] resize-none rounded-[14px] border border-transparent bg-transparent px-2 py-1 font-display text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-ink [field-sizing:content] outline-none pointer-coarse:py-2 hover:border-line focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[30px] lg:leading-[34px]"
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
    <div className="relative flex h-12 min-w-0 items-center gap-2 rounded-[14px] bg-panel-field pl-3 text-[14px] font-semibold text-ink sm:gap-[10px] sm:pl-[14px] sm:text-[15px] has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)]">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-ink-soft">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </svg>
      <span className={`min-w-0 flex-1 truncate ${day ? "" : "font-medium text-ink-muted"}`}>{day ? shortDay(day) : empty}</span>
      <input
        id={id}
        type="date"
        value={day ?? ""}
        onChange={(event) => event.target.value && onPick(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {day && (
        <button type="button" aria-label={clearLabel} onClick={() => onPick(null)} className="relative z-10 -ml-2 flex size-11 flex-none items-center justify-center rounded-[12px] text-ink-muted hover:text-ink sm:ml-0">
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function Notes({ notes, onSave }: { notes: string; onSave: (notes: string) => void }) {
  const { draft, setDraft, commit } = useDraft(notes, onSave);
  return (
    <section className="flex flex-col gap-2">
      <label className={FIELD.label} htmlFor="card-notes">
        Notes
      </label>
      <textarea
        id="card-notes"
        value={draft}
        placeholder="Anything worth remembering"
        maxLength={20000}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        className="min-h-[96px] w-full resize-y rounded-[14px] border border-transparent bg-panel-field px-[14px] py-3 text-[16px] leading-[22px] font-normal text-ink outline-none placeholder:text-ink-faint focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[14px]"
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
  const { draft, setDraft, commit } = useDraft("", (text) => save(() => addChecklistItemAction(cardId, text)), trimmed);
  const items = details.checklist;
  const done = items.filter((item) => item.done).length;

  function add() {
    if (!draft.trim()) return setAdding(false);
    commit();
    setDraft("");
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className={`m-0 flex items-center gap-2 ${FIELD.label}`}>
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
          <li key={item.id} className="group/item flex min-h-11 items-center gap-[10px] text-[14px] font-medium md:min-h-9">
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
            if (isEnter(event)) add();
            if (event.key === "Escape") {
              event.stopPropagation();
              setDraft("");
              setAdding(false);
            }
          }}
          className={FIELD.input}
        />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={`${FIELD.ghost} self-start px-0 font-semibold`}>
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
      const found = await lookUpLink(text).catch(() => "unanswered" as const);
      setLooking(false);
      if (found === "unanswered") {
        setProblem(NO_ANSWER);
        return;
      }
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
      <h3 className={`m-0 ${FIELD.label}`}>Links</h3>
      {details.links.map((link) => {
        const host = hostOf(link.url);
        return (
          <div key={link.id} className="flex items-center gap-[10px] rounded-[14px] bg-panel-field py-2 pr-1 pl-[10px]">
            <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-[10px] bg-surface text-[11px] font-semibold text-ink-muted uppercase">
              {host === "doi.org" ? "DOI" : host.slice(0, 2)}
            </span>
            <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 hover:underline">
              <span className="block truncate text-[13px] leading-[18px] font-medium text-ink">{link.title || link.url}</span>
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
        <span role="alert" className="text-[12px] leading-4 font-medium text-danger">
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
          className={FIELD.input}
        />
        <button
          type="submit"
          className="inline-flex h-12 flex-none items-center rounded-[14px] bg-surface px-4 text-[14px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft"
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

    const start = await answered(startCardFileUploadAction(cardId, { name: file.name, size: file.size }));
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
    const added = await answered(addCardFileAction(cardId, start.path, file.name), { id: null });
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
      <h3 className={`m-0 ${FIELD.label}`}>Files</h3>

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
            className="h-11 flex-none rounded-[10px] px-[10px] text-[13px] font-medium text-accent-ink hover:bg-ghost-hover md:pointer-fine:h-9"
          >
            Undo
          </button>
        </div>
      )}

      {problem && (
        <span role="alert" className="text-[12px] leading-4 font-medium text-danger">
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
      <span className="block truncate text-[13px] leading-[18px] font-medium text-ink">{name}</span>
      <span className="block truncate text-[12px] leading-4 text-ink-muted">{detail}</span>
    </>
  );
  return (
    <div className="relative flex items-center gap-[10px] overflow-hidden rounded-[10px] border border-line bg-surface py-2 pr-1 pl-[10px]">
      <span aria-hidden="true" className="flex size-7 flex-none items-center justify-center rounded-lg bg-soft text-[11px] font-semibold text-ink-muted uppercase">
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
