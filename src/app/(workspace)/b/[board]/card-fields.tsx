"use client";

import { CircleDot, ExternalLink, UserRound } from "lucide-react";
import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { useDraft } from "@/components/use-draft";
import { answered } from "@/lib/answered";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import {
  type BoardField,
  type FieldValue,
  type FieldValues,
  type NewFieldValue,
  numberText,
  typedNumber,
  withFieldValue,
} from "@/lib/boards/fields";
import { isEnter } from "@/lib/keys";
import type { OnBoard } from "@/lib/people/on-board";
import type { Card } from "@/server/cards";
import { setCardFieldAction } from "../../card-actions";
import { DayField, SelectBox } from "./panel-controls";

/** A field's words can be long, so it gets the panel's whole width; the others go two to a row. */
const WIDE: BoardField["type"][] = ["text", "link"];

/** The board's custom fields on the open card, each in the control its type needs. Every change saves. */
export function CardFields({
  card,
  fields,
  people,
  onSaved,
}: {
  card: Pick<Card, "id" | "fields">;
  fields: BoardField[];
  people: OnBoard[];
  /** The card's history has a new line. */
  onSaved: () => void;
}) {
  const [values, show] = useOptimistic(
    card.fields,
    (current: FieldValues, { fieldId, value }: { fieldId: string; value: NewFieldValue }) =>
      withFieldValue(current, fieldId, value),
  );

  function set(fieldId: string, value: NewFieldValue) {
    startTransition(async () => {
      show({ fieldId, value });
      const { reason } = await answered(setCardFieldAction(card.id, fieldId, value));
      if (reason) toast.error(reason);
      onSaved();
    });
  }

  return <FieldGrid of="card" fields={fields} values={values} people={people} onSet={set} />;
}

/** Fields two to a row, each named and in its control. `of` keeps the ids of one page's grids apart. */
export function FieldGrid({
  of,
  fields,
  values,
  people,
  onSet,
}: {
  of: string;
  fields: BoardField[];
  values: FieldValues;
  people: OnBoard[];
  onSet: (fieldId: string, value: NewFieldValue) => void;
}) {
  if (fields.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-[18px]">
      {fields.map((field) => {
        const id = `${of}-field-${field.id}`;
        return (
          <div key={field.id} className={`flex min-w-0 flex-col gap-2 ${WIDE.includes(field.type) ? "col-span-2" : ""}`}>
            <label htmlFor={id} title={field.name} className={`${FIELD.label} truncate`}>
              {field.name}
            </label>
            <FieldControl
              id={id}
              field={field}
              value={values[field.id]}
              people={people}
              onSet={(value) => onSet(field.id, value)}
            />
          </div>
        );
      })}
    </div>
  );
}

function FieldControl({
  id,
  field,
  value,
  people,
  onSet,
}: {
  id: string;
  field: BoardField;
  value: FieldValue | undefined;
  people: OnBoard[];
  onSet: (value: NewFieldValue) => void;
}) {
  const text = value === undefined ? "" : String(value);
  switch (field.type) {
    case "choice": {
      const colour = field.options.find((option) => option.id === value)?.colour;
      return (
        <SelectBox
          id={id}
          icon={
            colour ? (
              <span className={`m-1 size-[10px] rounded-full ${BOARD_COLOUR_CLASSES[colour].mark}`} />
            ) : (
              <CircleDot size={18} strokeWidth={2.2} />
            )
          }
          value={text}
          onChange={(next) => onSet(next || null)}
        >
          <option value="">Not set</option>
          {field.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </SelectBox>
      );
    }
    case "person":
      return (
        <SelectBox id={id} icon={<UserRound size={18} strokeWidth={2.2} />} value={text} onChange={(next) => onSet(next || null)}>
          <option value="">Nobody</option>
          {text && !people.some((person) => person.id === text) && <option value={text}>Someone who has left the board</option>}
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </SelectBox>
      );
    case "date":
      return (
        <DayField
          id={id}
          day={text || null}
          empty="No date"
          clearLabel={`Take off the date from ${field.name}`}
          onPick={onSet}
        />
      );
    case "checkbox":
      return (
        <span className="relative flex h-12 items-center gap-[10px] rounded-[14px] bg-panel-field px-[14px] text-[15px] font-semibold text-ink has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)]">
          <input
            id={id}
            type="checkbox"
            checked={value === true}
            onChange={(event) => onSet(event.target.checked)}
            className="size-[18px] flex-none cursor-pointer accent-(--color-accent) after:absolute after:inset-0 after:content-['']"
          />
          <span aria-hidden="true">{value === true ? "Yes" : "No"}</span>
        </span>
      );
    case "number":
      return (
        <TextField
          id={id}
          saved={typeof value === "number" ? numberText(value) : ""}
          inputMode="decimal"
          tidy={(typed) => {
            if (!typed.trim()) return "";
            const number = typedNumber(typed);
            if (number === null) toast.error(`${field.name} is a number.`);
            return number === null ? null : numberText(number);
          }}
          onSave={(typed) => onSet(typedNumber(typed))}
        />
      );
    case "link":
      return (
        <div className="flex gap-2">
          <TextField id={id} saved={text} inputMode="url" placeholder="https://" onSave={(typed) => onSet(typed || null)} />
          {/^https?:\/\//i.test(text) && (
            <a
              href={text}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${field.name}`}
              className="flex size-12 flex-none items-center justify-center rounded-[14px] bg-panel-field text-ink-soft hover:bg-ghost-hover hover:text-ink"
            >
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          )}
        </div>
      );
    case "text":
      return <TextField id={id} saved={text} onSave={(typed) => onSet(typed || null)} />;
  }
}

/** One line of text that saves when it is left. */
function TextField({
  id,
  saved,
  onSave,
  tidy = (typed) => typed.trim(),
  ...input
}: {
  id: string;
  saved: string;
  onSave: (text: string) => void;
  tidy?: (typed: string) => string | null;
  inputMode?: "decimal" | "url";
  placeholder?: string;
}) {
  const { draft, setDraft, commit } = useDraft(saved, onSave, tidy);
  return (
    <input
      id={id}
      autoComplete="off"
      placeholder="Not set"
      {...input}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => isEnter(event) && event.currentTarget.blur()}
      className={`${FIELD.input} font-semibold placeholder:font-medium lg:text-[15px]`}
    />
  );
}
