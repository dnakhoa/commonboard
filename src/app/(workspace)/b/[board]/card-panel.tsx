"use client";

import "./card-panel.css";
import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { BoardMark } from "@/components/board-mark";
import { SunIcon, TimerIcon } from "@/components/card-tile";
import { type DrawerDrop, DropOverlay, FIELD, PANEL, PanelClose, useDropZone } from "@/components/drawer";
import { trimmed, useDraft } from "@/components/use-draft";
import { BOARD_COLOUR_CLASSES, type BoardColour } from "@/lib/boards/colours";
import type { BoardField } from "@/lib/boards/fields";
import { todayIn } from "@/lib/calendar/calendar";
import { MAX_FILE_BYTES, fileSize } from "@/lib/cards/files";
import type { MoveTargetBoard } from "@/lib/cards/move-preview";
import { AFTER_DAYS, REPEAT_LABELS, type RepeatRule } from "@/lib/cards/repeats";
import { isEnter } from "@/lib/keys";
import type { OnBoard } from "@/lib/people/on-board";
import { rememberCard } from "@/lib/search/last-card";
import type { Column, Label } from "@/server/boards";
import type { Card } from "@/server/cards";
import { SNOOZE_CHOICES, type SnoozeChoice } from "@/server/snooze";
import {
  renameCardAction,
  setCardDueAction,
  setCardEstimateAction,
  setCardNotesAction,
  setCardRepeatAction,
  setCardStartAction,
} from "../../card-actions";
import { AfterDone } from "./after-done";
import { CardChecklist } from "./card-checklist";
import { CardComments } from "./card-comments";
import { CardFields } from "./card-fields";
import { CardFiles, type FileDrop } from "./card-files";
import { CardFoot } from "./card-foot";
import { CardHistory } from "./card-history";
import { CardLabels } from "./card-labels";
import { CardLinks } from "./card-links";
import { CardNotes } from "./card-notes";
import { CardWho } from "./card-who";
import { DayField, SelectBox } from "./panel-controls";
import { useCardDetails, type SaveCard } from "./use-card-details";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/** The Due field of a card's panel, for D to go to. The panel of a board left with a card open is still in the page. */
export const dueFieldId = (cardId: string) => `card-due-${cardId}`;

/**
 * A card, open: its title, column, who has it, due and start days, how it repeats, My Day and
 * focus, notes, checklist, links, files, comments and history. Every change shows at once and saves
 * as it is made. On a wide screen it floats over the window's right edge (the board makes room for
 * it); narrower, it is a sheet that rises from the bottom. Esc, the close button and a click outside
 * close it; focus stays inside. Files can be dropped anywhere on it. With `readOnly` (someone who
 * can only view the board) every field is shown and none can be changed; its links and files still
 * open, and they can comment.
 */
export function CardPanel({
  card,
  columns,
  board,
  timeZone,
  myDay,
  onMove,
  onFace,
  onFocus,
  onSnooze,
  onDuplicate,
  onMoveBoard,
  onArchive,
  labels,
  fields,
  people,
  hasLetter,
  canManage,
  onClose,
  readOnly = false,
}: {
  card: Card | null;
  columns: Column[];
  board: { id: string; name: string; icon: string | null; colour: BoardColour };
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  /** Shows a change on the card's tile until the server has answered; called inside a transition. */
  onFace: (face: Partial<Card>) => void;
  onFocus: () => void;
  onSnooze: (choice: SnoozeChoice) => void;
  onDuplicate: () => void;
  /** Sends the card to another board; the panel closes. */
  onMoveBoard: (card: Card, board: MoveTargetBoard) => void;
  /** Takes the card off the board; the panel closes. */
  onArchive: () => void;
  /** The board's labels. */
  labels: Label[];
  /** The board's custom fields. */
  fields: BoardField[];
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
        <Dialog.Popup data-print="alone" aria-label={card?.title ?? "Card"} {...dropZone.handlers} className={PANEL.popup}>
          {dropZone.over && <DropOverlay drop={fileDrop} />}
          <span aria-hidden="true" className={PANEL.grab} />
          <div className={PANEL.head}>
            <span className="flex min-w-0 flex-1 items-center gap-2 text-[12px] font-semibold text-ink-muted lg:text-[13px]">
              {board.icon ? (
                <BoardMark icon={board.icon} />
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
                onFace={onFace}
                onFocus={onFocus}
                onSnooze={onSnooze}
                boardId={board.id}
                onDuplicate={onDuplicate}
                onMoveBoard={onMoveBoard}
                onArchive={onArchive}
                labels={labels}
                fields={fields}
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
  boardId,
  card,
  columns,
  timeZone,
  myDay,
  onMove,
  onFace,
  onFocus,
  onSnooze,
  onDuplicate,
  onMoveBoard,
  onArchive,
  labels,
  fields,
  people,
  hasLetter,
  canManage,
  fileDropRef,
  readOnly,
}: {
  boardId: string;
  card: Card;
  columns: Column[];
  timeZone: string;
  myDay: { picked: boolean; onToggle: () => void };
  onMove: (columnId: string) => void;
  onFace: (face: Partial<Card>) => void;
  onFocus: () => void;
  onSnooze: (choice: SnoozeChoice) => void;
  onDuplicate: () => void;
  onMoveBoard: (card: Card, board: MoveTargetBoard) => void;
  onArchive: () => void;
  labels: Label[];
  fields: BoardField[];
  people: OnBoard[];
  hasLetter: boolean;
  canManage: boolean;
  fileDropRef: FileDrop;
  readOnly: boolean;
}) {
  const id = useId();
  const today = todayIn(new Date(), timeZone);
  const { read, readAgain, save } = useCardDetails(card, onFace);
  const details = read && typeof read === "object" ? read.details : null;
  const doneColumn = columns.find((column) => column.type === "done");

  // Search then offers what comes next for this one.
  useEffect(() => rememberCard(card.id), [card.id]);

  return (
    <>
      <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-[22px] border-0 p-0">
        <Dialog.Title render={<div />} className="m-0">
          <Title title={card.title} onSave={(title) => void save(() => renameCardAction(card.id, title), { face: { title } })} />
        </Dialog.Title>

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

        {read === null && <Waiting />}
        {read === "gone" && (
          <p className="m-0 text-[14px] leading-5 text-ink-soft">
            This card isn&rsquo;t here any more. It was archived or moved while it was open.
          </p>
        )}
        {read === "failed" && (
          <p role="alert" className="m-0 flex flex-wrap items-center gap-x-3 text-[14px] text-ink-soft">
            Couldn&rsquo;t load the notes, lists and files.
            <button type="button" onClick={() => void readAgain()} className={`${FIELD.ghost} -ml-[10px] font-semibold`}>
              Try again
            </button>
          </p>
        )}
        {read !== null && typeof read === "object" && (
          <>
            <CardNotes
              notes={read.details.notes}
              readOnly={readOnly}
              onSave={(notes, startedFrom) =>
                save(
                  async () => {
                    const saved = await setCardNotesAction(card.id, notes, startedFrom);
                    if (saved.overlap) toast("Someone else changed these notes too, so both are here.");
                    return saved;
                  },
                  { details: (now) => ({ ...now, notes }) },
                )
              }
            />
            <CardChecklist
              items={read.details.checklist}
              cardId={card.id}
              finish={
                doneColumn && card.state !== "done"
                  ? { label: `Move to ${doneColumn.name}`, run: () => onMove(doneColumn.id) }
                  : null
              }
              save={save}
            />
            <CardLinks links={read.details.links} cardId={card.id} save={save} />
            <CardFiles
              files={read.details.files}
              cardId={card.id}
              timeZone={timeZone}
              now={read.at}
              fileDropRef={fileDropRef}
              save={save}
              onAdded={() => void readAgain()}
            />
          </>
        )}
      </fieldset>
      {/* Outside the fieldset: someone who can only view the board can still comment. */}
      <CardComments
        card={card}
        people={people}
        isOwner={canManage}
        canEdit={!readOnly}
        hasLetter={hasLetter}
        timeZone={timeZone}
      />
      <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-[22px] border-0 p-0">
        <h3 className="m-0 text-[13px] font-semibold text-ink-muted">Card details</h3>
        <div className="flex flex-col gap-[18px]">
          <div className="flex flex-col gap-2">
            <label className={FIELD.label} htmlFor={`${id}-column`}>
              Column
            </label>
            <SelectBox
              id={`${id}-column`}
              icon={<PixelIcon name="boards" scale={1} />}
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
              <label className={FIELD.label} htmlFor={dueFieldId(card.id)}>
                Due
              </label>
              <DayField
                id={dueFieldId(card.id)}
                day={card.dueOn}
                today={today}
                empty="No due date"
                clearLabel="Take off the due date"
                onPick={(dueOn) => void save(() => setCardDueAction(card.id, dueOn), { face: { dueOn } })}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <label className={FIELD.label} htmlFor={`${id}-start`}>
                Starts
              </label>
              <DayField
                id={`${id}-start`}
                day={card.startOn}
                today={today}
                empty="No start date"
                clearLabel="Take off the start date"
                onPick={(startOn) => void save(() => setCardStartAction(card.id, startOn), { face: { startOn } })}
              />
            </div>
          </div>

          <EstimateField key={card.estimateMinutes ?? "none"} card={card} save={save} />

          <div className="flex flex-col gap-2">
            <label className={FIELD.label} htmlFor={`${id}-snooze`}>
              Snooze
            </label>
            <SelectBox
              id={`${id}-snooze`}
              icon={<PixelIcon name="moon" scale={1} />}
              value=""
              onChange={(choice) => choice && onSnooze(choice as SnoozeChoice)}
            >
              <option value="">Choose a time…</option>
              {SNOOZE_CHOICES.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
                </option>
              ))}
            </SelectBox>
          </div>

          <div className="flex flex-col gap-2">
            <label className={FIELD.label} htmlFor={`${id}-repeat`}>
              Repeats
            </label>
            <SelectBox
              id={`${id}-repeat`}
              icon={<PixelIcon name="repeat" scale={1} />}
              value={card.repeats ?? "never"}
              onChange={(value) => {
                const repeats = value === "never" ? null : (value as RepeatRule);
                const repeatDays = repeats === "after" ? (card.repeatDays ?? AFTER_DAYS.first) : null;
                void save(() => setCardRepeatAction(card.id, repeats, repeatDays ?? undefined), { face: { repeats, repeatDays } });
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
                today={today}
                onDays={(repeatDays) => void save(() => setCardRepeatAction(card.id, "after", repeatDays), { face: { repeatDays } })}
              />
            )}
          </div>

          <CardLabels cardId={card.id} labelIds={card.labelIds} labels={labels} />
          <CardFields card={card} fields={fields} people={people} onSaved={() => void readAgain()} />
        </div>
      </fieldset>
      {details && <CardHistory history={details.history} people={people} timeZone={timeZone} />}
      {!readOnly && (
        <CardFoot
          card={card}
          from={{ id: boardId, columns, labels, fields, people }}
          canManage={canManage}
          onDuplicate={onDuplicate}
          onMoveBoard={onMoveBoard}
          onArchive={onArchive}
        />
      )}
    </>
  );
}

function EstimateField({ card, save }: { card: Card; save: SaveCard }) {
  const id = useId();
  const [value, setValue] = useState(card.estimateMinutes?.toString() ?? "");

  async function commit() {
    const typed = value.trim();
    const minutes = typed === "" ? null : Number(typed);
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 480)) {
      toast.error("Pick an estimate from 1 to 480 minutes, or no estimate.");
      setValue(card.estimateMinutes?.toString() ?? "");
      return;
    }
    const went = await save(() => setCardEstimateAction(card.id, minutes), { face: { estimateMinutes: minutes } });
    if (went) setValue(minutes === null ? "" : String(minutes));
  }

  return (
    <div className="flex flex-col gap-2">
      <label className={FIELD.label} htmlFor={id}>
        Estimate (minutes)
      </label>
      <input
        id={id}
        type="number"
        min={1}
        max={480}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (isEnter(event)) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        placeholder="No estimate"
        className="h-11 rounded-[10px] border border-field-line bg-surface px-3 text-[16px] text-ink placeholder:text-ink-faint md:text-[15px]"
      />
    </div>
  );
}

function Title({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const id = useId();
  const { draft, setDraft, commit } = useDraft(title, onSave, trimmed);
  return (
    <>
      <label className="sr-only" htmlFor={id}>
        Title
      </label>
      <textarea
        id={id}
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

/** In place of the notes, checklist, links and files until they have been read. */
function Waiting() {
  return (
    <div role="status" className="cp-wait flex flex-col gap-2">
      <span className="sr-only">Loading the card</span>
      <i className="h-4 w-16" />
      <i className="h-24" />
      <i className="mt-4 h-4 w-24" />
      <i className="h-9 w-4/5" />
      <i className="h-9 w-3/5" />
    </div>
  );
}
