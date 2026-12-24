"use client";

// Edit board's custom fields: what this board tracks on its cards beyond what every card has.

import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Hash,
  Link2,
  type LucideIcon,
  Plus,
  SquareCheck,
  Trash2,
  Type,
  UserRound,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { CardGlide } from "@/components/drag/card-glide";
import { FIELD } from "@/components/drawer";
import { trimmed, useDraft } from "@/components/use-draft";
import {
  type BoardField,
  FIELD_TYPE_LABELS,
  FIELD_TYPES,
  type FieldOption,
  type FieldType,
  MAX_FIELD_OPTIONS,
  MAX_FIELDS,
} from "@/lib/boards/fields";
import { freeName } from "@/lib/boards/free-name";
import { type ListChange, withListChange } from "@/lib/boards/list-change";
import { isEnter } from "@/lib/keys";
import { TOAST_MS } from "@/lib/undo-last";
import {
  addFieldAction,
  addFieldOptionAction,
  moveFieldAction,
  moveFieldOptionAction,
  removeFieldAction,
  removeFieldOptionAction,
  renameFieldAction,
  updateFieldOptionAction,
} from "./board-edit-actions";
import { AddPill, PillEditor, ReorderButton, type Save } from "./edit-board-parts";

const TYPE_ICONS: Record<FieldType, LucideIcon> = {
  text: Type,
  number: Hash,
  date: CalendarDays,
  choice: CircleDot,
  person: UserRound,
  link: Link2,
  checkbox: SquareCheck,
};

/**
 * The board's fields: add one by picking its type and naming it, rename, reorder, set a choice
 * field's choices, remove. A field some cards have filled in asks before it goes, because what
 * people wrote goes with it; an empty one goes at once, with Undo.
 */
export function BoardFields({
  boardId,
  fields,
  filled,
  chosen,
  show,
  save,
}: {
  boardId: string;
  fields: BoardField[];
  /** How many cards have a value, by field id. */
  filled: Record<string, number>;
  /** How many cards have each choice, by option id. */
  chosen: Record<string, number>;
  show: (change: ListChange<BoardField>) => void;
  save: Save;
}) {
  const rows = useRef<HTMLDivElement>(null);
  const [picking, setPicking] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  function add(type: FieldType) {
    const name = freeName(FIELD_TYPE_LABELS[type], fields.map((field) => field.name));
    setPicking(false);
    save(() => addFieldAction(boardId, { name, type }), { after: () => setFlash(name) });
  }

  function remove(field: BoardField) {
    if ((filled[field.id] ?? 0) > 0 && confirming !== field.id) {
      setConfirming(field.id);
      return;
    }
    setConfirming(null);
    const { name, type, options } = field;
    const again = { name, type, options: options.map(({ name, colour }) => ({ name, colour })) };
    save(() => removeFieldAction(field.id), {
      show: () => show({ id: field.id, gone: true }),
      after: () =>
        toast(`Removed the field “${name}”`, {
          duration: TOAST_MS,
          // What the cards had is gone for good, so only an empty field can come back as it was.
          action: filled[field.id] ? undefined : { label: "Undo", onClick: () => save(() => addFieldAction(boardId, again)) },
        }),
    });
  }

  function move({ id }: BoardField, before: string | null) {
    save(() => moveFieldAction(id, before), { show: () => show({ id, before }) });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={FIELD.label}>Fields</span>
        <span className={FIELD.hint}>What this board tracks on its cards.</span>
      </div>
      <CardGlide root={rows} of="data-row">
        <div ref={rows} className="flex flex-col gap-2 empty:hidden">
          {fields.map((field, index) => (
            <FieldRow
              key={field.id}
              field={field}
              first={index === 0}
              last={index === fields.length - 1}
              flash={flash === field.name}
              filled={filled[field.id] ?? 0}
              chosen={chosen}
              confirming={confirming === field.id}
              show={(set) => show({ id: field.id, set })}
              save={save}
              onUp={() => move(field, fields[index - 1].id)}
              onDown={() => move(field, fields[index + 2]?.id ?? null)}
              onRemove={() => remove(field)}
              onKeep={() => setConfirming(null)}
            />
          ))}
        </div>
      </CardGlide>
      {picking ? (
        <div role="group" aria-label="What kind of field" className="arrive-soft grid grid-cols-2 gap-[6px] rounded-xl bg-panel-field p-[10px] sm:grid-cols-3">
          {FIELD_TYPES.map((type, index) => {
            const Icon = TYPE_ICONS[type];
            return (
              <button
                key={type}
                type="button"
                autoFocus={index === 0}
                onClick={() => add(type)}
                className="flex h-11 items-center gap-2 rounded-[10px] bg-surface px-3 text-[13px] font-medium text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft"
              >
                <Icon size={15} aria-hidden="true" className="flex-none text-ink-muted" />
                {FIELD_TYPE_LABELS[type]}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPicking(false)}
            className="flex h-11 items-center justify-center rounded-[10px] px-3 text-[13px] font-medium text-ink-muted hover:bg-ghost-hover hover:text-ink"
          >
            Cancel
          </button>
        </div>
      ) : fields.length >= MAX_FIELDS ? (
        <p className={`m-0 ${FIELD.hint}`}>A board keeps up to {MAX_FIELDS} fields.</p>
      ) : (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="flex h-12 items-center justify-center gap-2 rounded-tile text-[14px] font-semibold text-ink-muted shadow-[inset_0_0_0_2px_var(--color-line)] hover:bg-panel-field hover:text-ink"
        >
          <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
          Add a field
        </button>
      )}
    </div>
  );
}

function FieldRow({
  field,
  first,
  last,
  flash,
  filled,
  chosen,
  confirming,
  show,
  save,
  onUp,
  onDown,
  onRemove,
  onKeep,
}: {
  field: BoardField;
  first: boolean;
  last: boolean;
  /** Just added: its name is ready to type over. */
  flash: boolean;
  filled: number;
  chosen: Record<string, number>;
  confirming: boolean;
  /** Puts a change to the field on the page before it is saved. */
  show: (set: Partial<BoardField>) => void;
  save: Save;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
  onKeep: () => void;
}) {
  const rename = (name: string) => save(() => renameFieldAction(field.id, name), { show: () => show({ name }) });
  const { draft, setDraft, commit } = useDraft(field.name, rename, trimmed);
  const Icon = TYPE_ICONS[field.type];
  const pills = useRef<HTMLDivElement>(null);

  function moveOption({ id }: FieldOption, before: string | null) {
    save(() => moveFieldOptionAction(id, before), {
      show: () => show({ options: withListChange(field.options, { id, before }) }),
    });
  }

  return (
    <div
      data-row={field.id}
      className={`flex flex-col gap-[6px] rounded-xl bg-panel-field p-[10px] ${flash ? "shadow-[inset_0_0_0_2px_var(--color-accent),0_0_0_3px_var(--color-accent-ring)]" : ""}`}
    >
      <div className="flex items-center gap-[6px]">
        <div className="flex flex-col max-md:flex-row pointer-coarse:flex-row md:pointer-fine:-my-[6px]">
          <ReorderButton disabled={first} label={`Move ${field.name} up`} onClick={onUp}>
            <ChevronUp size={14} strokeWidth={3} aria-hidden="true" />
          </ReorderButton>
          <ReorderButton disabled={last} label={`Move ${field.name} down`} onClick={onDown}>
            <ChevronDown size={14} strokeWidth={3} aria-hidden="true" />
          </ReorderButton>
        </div>
        <Icon size={16} aria-hidden="true" className="flex-none text-ink-muted" />
        <input
          aria-label="Field name"
          autoFocus={flash}
          onFocus={(event) => flash && event.currentTarget.select()}
          value={draft}
          maxLength={40}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => isEnter(event) && event.currentTarget.blur()}
          className="h-11 min-w-0 flex-1 rounded-[12px] border border-transparent bg-transparent px-2 text-[16px] font-semibold text-ink outline-none hover:bg-surface/60 focus:border-accent focus:bg-surface focus:shadow-[0_0_0_3px_var(--color-accent-ring)] md:text-[14px] md:pointer-fine:h-9"
        />
        <span className={`flex-none ${FIELD.hint}`}>{FIELD_TYPE_LABELS[field.type]}</span>
        <button type="button" aria-label={`Remove ${field.name}`} onClick={onRemove} className={FIELD.iconButton}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      {field.type === "choice" && (
        // Their order is the order a card offers them in, and the order the board's groups stand in.
        <CardGlide root={pills} of="data-pill">
          <div ref={pills} role="group" aria-label={`Choices for ${field.name}`} className="flex flex-wrap items-center gap-2">
            {field.options.map((option, index) => (
              <PillEditor
                key={option.id}
                pill={option}
                what="choice"
                worn={chosen[option.id] ?? 0}
                move={{
                  earlier: index > 0 ? () => moveOption(option, field.options[index - 1].id) : null,
                  later: index < field.options.length - 1 ? () => moveOption(option, field.options[index + 2]?.id ?? null) : null,
                }}
                onSave={(name, colour) =>
                  save(() => updateFieldOptionAction(option.id, name, colour), {
                    show: () => show({ options: withListChange(field.options, { id: option.id, set: { name, colour } }) }),
                  })
                }
                onRemove={() =>
                  save(() => removeFieldOptionAction(option.id), {
                    show: () => show({ options: withListChange(field.options, { id: option.id, gone: true }) }),
                    after: () => toast(`Removed the choice “${option.name}”`),
                  })
                }
              />
            ))}
            {field.options.length < MAX_FIELD_OPTIONS && (
              <AddPill what="choice" onAdd={(name) => save(() => addFieldOptionAction(field.id, name))} />
            )}
          </div>
        </CardGlide>
      )}
      {confirming && (
        <div className="arrive-soft flex flex-col gap-[10px] rounded-[14px] bg-danger-soft p-3">
          <p className="m-0 text-[13px] leading-[18px] text-ink">
            {filled === 1 ? "One card has" : `${filled} cards have`} &ldquo;{field.name}&rdquo; filled in. Removing the field takes
            that away for good.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRemove}
              className="flex h-11 items-center rounded-[10px] bg-surface px-3 text-[13px] font-semibold text-danger hover:bg-ghost-hover md:pointer-fine:h-9"
            >
              Remove the field
            </button>
            <button
              type="button"
              autoFocus
              onClick={onKeep}
              className="flex h-11 items-center rounded-[10px] px-3 text-[13px] font-medium text-ink hover:bg-surface/60 md:pointer-fine:h-9"
            >
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
