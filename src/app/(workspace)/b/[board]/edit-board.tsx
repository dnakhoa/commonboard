"use client";

import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { startTransition, useOptimistic, useRef, useState } from "react";
import { toast } from "sonner";
import { BoardMark } from "@/components/board-mark";
import { CardGlide } from "@/components/drag/card-glide";
import { Drawer, FIELD, RowSelect } from "@/components/drawer";
import { trimmed, useDraft } from "@/components/use-draft";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES, BOARD_COLOURS, type BoardColour } from "@/lib/boards/colours";
import { COLUMN_TYPE_HELP, COLUMN_TYPE_ORDER, COLUMN_TYPES, type ColumnType } from "@/lib/boards/column-types";
import type { BoardField } from "@/lib/boards/fields";
import { freeName } from "@/lib/boards/free-name";
import { withListChange } from "@/lib/boards/list-change";
import { BOARD_ICON_NAMES, BOARD_ICONS } from "@/lib/boards/templates";
import { isEnter } from "@/lib/keys";
import type { OnBoard } from "@/lib/people/on-board";
import { TOAST_MS } from "@/lib/undo-last";
import type { Column, Label } from "@/server/boards";
import type { Card } from "@/server/cards";
import type { CardTemplate } from "@/server/templates";
import {
  addColumnAction,
  moveColumnAction,
  removeColumnAction,
  updateBoardAction,
  setColumnLimitAction,
  updateColumnAction,
} from "./board-edit-actions";
import { ArchiveBoard, ArchivedCards, BoardLabels, LimitField, ReorderButton, type Save } from "./edit-board-parts";
import { BoardFields } from "./edit-fields";
import { CardTemplates, useTemplateForms } from "./edit-templates";

/**
 * Edit board: its name, its icon, its colour, its labels, its fields, its columns (add, rename,
 * retype, limit, reorder, remove), its card templates and its archived cards, and archiving the board.
 * Every change saves as it is made, but for a template, which has a button. It shows at once, so the
 * next change starts from it: a colour picked right after the name was typed is saved with that name.
 * Removing a column that holds cards first asks where they go; removing an empty one happens at once,
 * with Undo.
 */
export function EditBoard({
  open,
  onOpenChange,
  board: savedBoard,
  columns: savedColumns,
  labels: savedLabels,
  fields: savedFields,
  cards,
  templates,
  people,
  first,
  timeZone,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  board: BoardLook & { id: string };
  columns: Column[];
  labels: Label[];
  fields: BoardField[];
  /** The board's cards: how many each column, label, field and choice has. */
  cards: Card[];
  templates: CardTemplate[];
  people: OnBoard[];
  /** What it was opened for, brought into view. */
  first: "templates" | null;
  timeZone: string;
  today: string;
}) {
  const [board, showBoard] = useOptimistic(savedBoard, (now, to: Partial<BoardLook>) => ({ ...now, ...to }));
  const [columns, showColumn] = useOptimistic(savedColumns, withListChange<Column>);
  const [labels, showLabel] = useOptimistic(savedLabels, withListChange<Label>);
  const [fields, showField] = useOptimistic(savedFields, withListChange<BoardField>);
  const cardCounts = countBy(cards, (card) => [card.columnId]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const rows = useRef<HTMLDivElement>(null);
  const templateForms = useTemplateForms(() => onOpenChange(true));

  const save: Save = (change, { show, after } = {}) =>
    startTransition(async () => {
      show?.();
      const { reason } = await answered(change());
      if (reason) toast.error(reason);
      else after?.();
    });

  function saveBoard(to: Partial<BoardLook>) {
    const { name, icon } = { ...board, ...to };
    save(() => updateBoardAction(board.id, name, icon, to.colour), { show: () => showBoard(to) });
  }

  function saveColumn({ id, ...column }: Column, to: { name?: string; type?: ColumnType }) {
    const { name, type } = { ...column, ...to };
    save(() => updateColumnAction(id, name, type), { show: () => showColumn({ id, set: to }) });
  }

  function moveColumn({ id }: Column, before: string | null) {
    save(() => moveColumnAction(id, before), { show: () => showColumn({ id, before }) });
  }

  function addColumn() {
    const name = freeName("New column", columns.map((column) => column.name));
    const firstDone = columns.find((column) => column.type === "done");
    save(
      () => addColumnAction(board.id, name, "todo", firstDone?.id ?? null),
      { after: () => setFlash(name) },
    );
  }

  function remove(column: Column, index: number) {
    if ((cardCounts[column.id] ?? 0) > 0) {
      setConfirming(column.id);
      return;
    }
    const next = columns[index + 1]?.id ?? null;
    save(() => removeColumnAction(column.id, null), {
      show: () => showColumn({ id: column.id, gone: true }),
      after: () =>
        toast(`Removed “${column.name}”`, {
          duration: TOAST_MS,
          action: {
            label: "Undo",
            onClick: () => save(() => addColumnAction(board.id, column.name, column.type, next, column.limit)),
          },
        }),
    });
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) templateForms.leave();
        // A column added this time is not news the next.
        setFlash(null);
        setConfirming(null);
      }}
      label="Edit board"
    >
      <BoardName board={board} onSave={(name) => saveBoard({ name })} />

      <BoardColourChoice colour={board.colour} onPick={(colour) => saveBoard({ colour })} />

      <div className="flex flex-col gap-2">
        <span className={FIELD.label} id="board-icon-label">
          Icon
        </span>
        <div role="group" aria-labelledby="board-icon-label" className="grid grid-cols-[repeat(auto-fill,44px)] gap-[6px] lg:pointer-fine:grid-cols-[repeat(7,40px)]">
          {BOARD_ICONS.map((icon, i) => (
            <IconChoice
              key={icon}
              pressed={board.icon === icon}
              label={BOARD_ICON_NAMES[i]}
              onPick={() => saveBoard({ icon })}
            >
              <BoardMark icon={icon} scale={2} />
            </IconChoice>
          ))}
          <IconChoice
            pressed={!board.icon}
            label="No icon"
            onPick={() => saveBoard({ icon: null })}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="text-ink-faint">
              <circle cx="12" cy="12" r="8" />
              <path d="M6.5 17.5l11-11" />
            </svg>
          </IconChoice>
        </div>
      </div>

      <BoardLabels
        boardId={board.id}
        labels={labels}
        labelCounts={countBy(cards, (card) => card.labelIds)}
        show={showLabel}
        save={save}
      />

      <BoardFields
        boardId={board.id}
        fields={fields}
        filled={countBy(cards, (card) => Object.keys(card.fields))}
        chosen={countBy(cards, (card) => Object.values(card.fields).map(String))}
        show={showField}
        save={save}
      />

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className={FIELD.label}>Columns</span>
          <span className={FIELD.hint}>A column&rsquo;s type says what a card in it means.</span>
        </div>
        <CardGlide root={rows} of="data-row">
          <div ref={rows} className="flex flex-col gap-2">
            {columns.map((column, index) => (
              <ColumnRow
                key={column.id}
                column={column}
                first={index === 0}
                last={index === columns.length - 1}
                flash={flash === column.name}
                confirming={confirming === column.id}
                cardCount={cardCounts[column.id] ?? 0}
                others={columns.filter((other) => other.id !== column.id)}
                onRename={(name) => saveColumn(column, { name })}
                onRetype={(type) => saveColumn(column, { type })}
                onLimit={(limit) =>
                  save(() => setColumnLimitAction(column.id, limit), {
                    show: () => showColumn({ id: column.id, set: { limit } }),
                  })
                }
                onUp={() => moveColumn(column, columns[index - 1].id)}
                onDown={() => moveColumn(column, columns[index + 2]?.id ?? null)}
                onRemove={() => remove(column, index)}
                onConfirm={(moveTo) => {
                  setConfirming(null);
                  save(() => removeColumnAction(column.id, moveTo), {
                    show: () => showColumn({ id: column.id, gone: true }),
                  });
                }}
                onCancel={() => setConfirming(null)}
              />
            ))}
          </div>
        </CardGlide>
        <button
          type="button"
          onClick={addColumn}
          className="flex h-12 items-center justify-center gap-2 rounded-tile text-[14px] font-semibold text-ink-muted shadow-[inset_0_0_0_2px_var(--color-line)] hover:bg-panel-field hover:text-ink"
        >
          <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
          Add a column
        </button>
      </div>
      <CardTemplates
        boardId={board.id}
        templates={templates}
        makeup={{ labels, fields, people }}
        forms={templateForms}
        first={first === "templates"}
        save={save}
      />
      <ArchivedCards boardId={board.id} open={open} timeZone={timeZone} today={today} />
      <ArchiveBoard board={board} />
      <p className={FIELD.hint}>Changes save as you make them.</p>
    </Drawer>
  );
}

type BoardLook = { name: string; icon: string | null; colour: BoardColour };

function BoardName({ board, onSave }: { board: { name: string }; onSave: (name: string) => void }) {
  const { draft, setDraft, commit } = useDraft(board.name, onSave, trimmed);
  return (
    <div className="flex flex-col gap-2">
      <label className={FIELD.label} htmlFor="board-name">
        Name
      </label>
      <input
        id="board-name"
        className={FIELD.input}
        value={draft}
        maxLength={80}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => isEnter(event) && event.currentTarget.blur()}
      />
    </div>
  );
}

/** Six pastel swatches as one radio group: arrow keys move between them, and each saves at once. */
function BoardColourChoice({ colour, onPick }: { colour: BoardColour; onPick: (colour: BoardColour) => void }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={`${FIELD.label} mb-2 p-0`}>Colour</legend>
      <div className="flex flex-wrap gap-[6px]">
        {BOARD_COLOURS.map((choice) => {
          const { label, fill, mark } = BOARD_COLOUR_CLASSES[choice];
          return (
            <label key={choice} className="group/swatch relative flex size-11 cursor-pointer items-center justify-center rounded-full md:pointer-fine:size-10">
              <input
                type="radio"
                name="board-colour"
                value={choice}
                checked={colour === choice}
                onChange={() => onPick(choice)}
                aria-label={label}
                className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-full"
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none flex size-9 items-center justify-center rounded-full ${fill} shadow-[inset_0_0_0_1px_var(--color-line)] peer-checked:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-ink)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent md:size-8`}
              >
                <span className={`size-3 rounded-full ${mark}`} />
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function IconChoice({
  pressed,
  label,
  onPick,
  children,
}: {
  pressed: boolean;
  label: string;
  onPick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={onPick}
      className={`flex size-11 items-center justify-center rounded-[12px] text-[19px] lg:pointer-fine:size-10 ${pressed ? "bg-accent-soft shadow-[inset_0_0_0_2px_var(--color-accent)]" : "bg-panel-field hover:bg-ghost-hover"}`}
    >
      {children}
    </button>
  );
}

function ColumnRow({
  column,
  first,
  last,
  flash,
  confirming,
  cardCount,
  others,
  onRename,
  onRetype,
  onLimit,
  onUp,
  onDown,
  onRemove,
  onConfirm,
  onCancel,
}: {
  column: Column;
  first: boolean;
  last: boolean;
  flash: boolean;
  confirming: boolean;
  cardCount: number;
  others: Column[];
  onRename: (name: string) => void;
  onRetype: (type: ColumnType) => void;
  onLimit: (limit: number | null) => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
  onConfirm: (moveTo: string) => void;
  onCancel: () => void;
}) {
  const { draft, setDraft, commit } = useDraft(column.name, onRename, trimmed);
  const [picked, setPicked] = useState<string | null>(null);
  // The column picked may have been removed since.
  const moveTo = (others.find((other) => other.id === picked) ?? others[0])?.id ?? "";
  const nameId = `column-name-${column.id}`;
  const typeId = `column-type-${column.id}`;

  return (
    <div
      data-row={column.id}
      className={`flex flex-col gap-[6px] rounded-xl bg-panel-field p-[10px] ${flash ? "shadow-[inset_0_0_0_2px_var(--color-accent),0_0_0_3px_var(--color-accent-ring)]" : ""}`}
    >
      <div className="flex items-center gap-[6px] max-md:flex-wrap">
        <div className="flex flex-col max-md:flex-row pointer-coarse:flex-row md:pointer-fine:-my-[6px]">
          <ReorderButton disabled={first} label={`Move ${column.name} left`} onClick={onUp}>
            <ChevronUp size={14} strokeWidth={3} aria-hidden="true" />
          </ReorderButton>
          <ReorderButton disabled={last} label={`Move ${column.name} right`} onClick={onDown}>
            <ChevronDown size={14} strokeWidth={3} aria-hidden="true" />
          </ReorderButton>
        </div>
        <span aria-hidden="true" className="size-[10px] flex-none rounded-full" style={{ background: COLUMN_TYPES[column.type].accent }} />
        <label className="sr-only" htmlFor={nameId}>
          Column name
        </label>
        <input
          id={nameId}
          autoFocus={flash}
          onFocus={(event) => flash && event.currentTarget.select()}
          value={draft}
          maxLength={40}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => isEnter(event) && event.currentTarget.blur()}
          className="h-11 min-w-0 flex-1 rounded-[12px] border border-transparent bg-transparent px-2 text-[16px] font-semibold text-ink outline-none hover:bg-surface/60 focus:border-accent focus:bg-surface focus:shadow-[0_0_0_3px_var(--color-accent-ring)] md:text-[14px] md:pointer-fine:h-9"
        />
        {/* On a phone the limit and the type share a second line, under the name. */}
        <div className="flex flex-none gap-[6px] max-md:order-last max-md:w-full">
          <LimitField
            id={`column-limit-${column.id}`}
            columnName={column.name}
            limit={column.limit}
            onSave={onLimit}
          />
          <label className="sr-only" htmlFor={typeId}>
            Type of {column.name}
          </label>
          <RowSelect
            id={typeId}
            value={column.type}
            onChange={(event) => onRetype(event.target.value as ColumnType)}
            className="w-[112px] flex-none max-md:min-w-0 max-md:flex-1"
          >
            {COLUMN_TYPE_ORDER.map((type) => (
              <option key={type} value={type}>
                {COLUMN_TYPES[type].label}
              </option>
            ))}
          </RowSelect>
        </div>
        <button type="button" aria-label={`Remove ${column.name}`} onClick={onRemove} className={FIELD.iconButton}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      <span className={`${FIELD.hint} md:pointer-fine:pl-[59px]`}>{COLUMN_TYPE_HELP[column.type]}</span>
      {confirming && (
        <div className="flex flex-col gap-[10px] rounded-[14px] bg-danger-soft p-3">
          <p className="m-0 text-[13px] leading-[18px] text-ink">
            &ldquo;{column.name}&rdquo; has {cardCount} {cardCount === 1 ? "card" : "cards"}. Move{" "}
            {cardCount === 1 ? "it" : "them"} to
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`move-to-${column.id}`}>
              Move the cards to
            </label>
            <RowSelect
              id={`move-to-${column.id}`}
              value={moveTo}
              onChange={(event) => setPicked(event.target.value)}
              className="min-w-0 flex-1"
            >
              {others.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.name}
                </option>
              ))}
            </RowSelect>
            <button
              type="button"
              onClick={() => onConfirm(moveTo)}
              className="h-11 rounded-[12px] bg-danger px-3 text-[13px] font-semibold text-surface md:pointer-fine:h-9"
            >
              Move and remove
            </button>
            <button type="button" onClick={onCancel} className={FIELD.ghost}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** How many cards have each of the things `of` finds on a card. */
function countBy(cards: Card[], of: (card: Card) => string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const card of cards) for (const id of of(card)) counts[id] = (counts[id] ?? 0) + 1;
  return counts;
}
