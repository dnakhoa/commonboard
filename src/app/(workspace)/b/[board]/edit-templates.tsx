"use client";

// Edit board's card templates: what a kind of card starts with on this board.

import { Check, ChevronDown, LayoutTemplate, Plus, Trash2, X } from "lucide-react";
import { type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/drawer";
import { answered } from "@/lib/answered";
import { MAX_TEMPLATES, templateLine } from "@/lib/boards/card-template";
import { BOARD_COLOUR_CLASSES } from "@/lib/boards/colours";
import { type BoardField, withFieldValue } from "@/lib/boards/fields";
import { isEnter } from "@/lib/keys";
import type { OnBoard } from "@/lib/people/on-board";
import { TOAST_MS } from "@/lib/undo-last";
import type { Label } from "@/server/boards";
import type { CardTemplate, NewCardTemplate } from "@/server/templates";
import { FieldGrid } from "./card-fields";
import type { Save } from "./edit-board-parts";
import { removeTemplateAction, saveTemplateAction } from "./travel-actions";

/** The most items a checklist takes (the database refuses more). */
const MOST_ITEMS = 50;

type Makeup = { labels: Label[]; fields: BoardField[]; people: OnBoard[] };

/** The form that is open: a template's id, or "new". */
type OpenForm = { id: string; from?: Typed };

/** What the open form holds that isn't saved, and isn't on its way to be. */
type Unsaved = RefObject<(() => { id: string; typed: Typed } | null) | null>;

/**
 * Which template's form is open. Edit board keeps this rather than the list of templates, which
 * goes when Edit board closes: a half-written template can still be had back then, with Undo.
 */
export function useTemplateForms(showEditBoard: () => void) {
  const [form, setForm] = useState<OpenForm | null>(null);
  // The line that has the focus again after its form closed.
  const [leftId, setLeftId] = useState<string | null>(null);
  const unsavedRef: Unsaved = useRef(null);

  /** Says why a form isn't there any more, with Undo to open it as it was. */
  function offerBack(id: string, typed: Typed, why: string) {
    toast(why, {
      duration: TOAST_MS,
      action: {
        label: "Undo",
        onClick: () => {
          leave();
          showEditBoard();
          open(id, typed);
        },
      },
    });
  }

  /** Closes the form that is open, whichever it is. */
  function leave() {
    const left = unsavedRef.current?.();
    setForm(null);
    setLeftId(null);
    if (left) offerBack(left.id, left.typed, left.id === "new" ? "The new template wasn’t saved" : "The template stays as it was");
  }

  function open(id: string, from?: Typed) {
    setLeftId(null);
    setForm({ id, from });
  }

  return {
    form,
    leftId,
    unsavedRef,
    offerBack,
    leave,
    /** Opens a form in place of the one that is open. */
    open: (id: string) => {
      leave();
      open(id);
    },
    /** Closes this form if it is still the one that is open, and gives its line the focus. */
    close: (id: string) => {
      setLeftId(id);
      setForm((now) => (now?.id === id ? null : now));
    },
  };
}

type TemplateForms = ReturnType<typeof useTemplateForms>;

/**
 * The board's templates, one line each. A line opens into a form that is saved as a whole with its
 * own button, unlike the rest of Edit board: half a template is no use to anyone adding a card.
 * Removing one happens at once, with Undo.
 */
export function CardTemplates({
  boardId,
  templates,
  makeup,
  forms,
  first,
  save,
}: {
  boardId: string;
  templates: CardTemplate[];
  makeup: Makeup;
  forms: TemplateForms;
  /** Edit board was opened for these: bring them into view. */
  first: boolean;
  save: Save;
}) {
  const { form, leftId } = forms;
  const section = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (first) section.current?.scrollIntoView({ block: "start" });
  }, [first]);

  function remove(template: CardTemplate) {
    forms.close(template.id);
    save(() => removeTemplateAction(template.id), {
      after: () =>
        toast(`Removed the template “${template.name}”`, {
          duration: TOAST_MS,
          action: { label: "Undo", onClick: () => save(() => saveTemplateAction(boardId, null, template)) },
        }),
    });
  }

  return (
    <div ref={section} className="flex scroll-mt-2 flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={FIELD.label}>Card templates</span>
        <span className={FIELD.hint}>What a new card can start with.</span>
      </div>
      {templates.map((template) =>
        form?.id === template.id ? (
          <TemplateForm
            key={template.id}
            boardId={boardId}
            template={template}
            from={form.from}
            makeup={makeup}
            forms={forms}
            onRemove={() => remove(template)}
          />
        ) : (
          <button
            key={template.id}
            type="button"
            autoFocus={leftId === template.id}
            aria-expanded={false}
            aria-label={`Change ${template.name}`}
            onClick={() => forms.open(template.id)}
            className="flex min-h-[52px] items-center gap-[10px] rounded-xl bg-panel-field px-3 py-2 text-left hover:bg-ghost-hover"
          >
            <LayoutTemplate size={16} aria-hidden="true" className="flex-none text-ink-muted" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] leading-5 font-semibold">{template.name}</span>
              <span className="block truncate text-[12px] leading-4 text-ink-muted">{templateLine(template, makeup)}</span>
            </span>
            <ChevronDown size={15} strokeWidth={2.2} aria-hidden="true" className="flex-none text-ink-muted" />
          </button>
        ),
      )}
      {form?.id === "new" ? (
        <TemplateForm boardId={boardId} from={form.from} makeup={makeup} forms={forms} />
      ) : templates.length >= MAX_TEMPLATES ? (
        <p className={`m-0 ${FIELD.hint}`}>A board keeps up to {MAX_TEMPLATES} templates.</p>
      ) : (
        <button
          type="button"
          autoFocus={leftId === "new"}
          onClick={() => forms.open("new")}
          className="flex h-12 items-center justify-center gap-2 rounded-tile text-[14px] font-semibold text-ink-muted shadow-[inset_0_0_0_2px_var(--color-line)] hover:bg-surface/60 hover:text-ink"
        >
          <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
          Add a card template
        </button>
      )}
    </div>
  );
}

/** What the form holds: a template without an id, its fields as they are read. */
type Typed = Omit<NewCardTemplate, "fields"> & { fields?: CardTemplate["fields"] };

const BLANK: Typed = { name: "" };

function TemplateForm({
  boardId,
  template,
  from = template ?? BLANK,
  makeup,
  forms,
  onRemove,
}: {
  boardId: string;
  /** The one to change; a new one when left out. */
  template?: CardTemplate;
  /** What the form starts with, when it isn't the template as it is. */
  from?: Typed;
  makeup: Makeup;
  forms: TemplateForms;
  onRemove?: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(from.name);
  const [title, setTitle] = useState(from.title ?? "");
  const [notes, setNotes] = useState(from.notes ?? "");
  const [steps, setSteps] = useState(() => (from.checklist ?? []).map((text, key) => ({ key, text })));
  const [labelIds, setLabelIds] = useState(from.labelIds ?? []);
  const [values, setValues] = useState(from.fields ?? {});
  const [reason, setReason] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const formId = template?.id ?? "new";
  const box = useRef<HTMLDivElement>(null);

  const next = { name, title, notes, checklist: steps.map((step) => step.text.trim()).filter(Boolean), labelIds, fields: values };

  function submit() {
    startTransition(async () => {
      const result = await answered(saveTemplateAction(boardId, template?.id ?? null, next));
      startTransition(() => {
        if (!result.reason) forms.close(formId);
        else if (box.current) setReason(result.reason);
        // Closed while it was being saved, and then refused.
        else forms.offerBack(formId, next, result.reason);
      });
    });
  }

  function whatIsUnsaved() {
    const { name: savedName, title = "", notes = "", checklist = [], labelIds = [], fields = {} } = template ?? BLANK;
    const saved = { name: savedName, title, notes, checklist, labelIds, fields };
    return pending || JSON.stringify(next) === JSON.stringify(saved) ? null : { id: formId, typed: next };
  }
  const { unsavedRef } = forms;
  useEffect(() => {
    unsavedRef.current = whatIsUnsaved;
    return () => {
      unsavedRef.current = null;
    };
  });

  function leave() {
    forms.leave();
    forms.close(formId);
  }

  return (
    <div
      ref={box}
      role="group"
      aria-label={template ? `The template ${template.name}` : "A new template"}
      onKeyDown={(event) => {
        // Esc leaves the form, and Edit board stays open.
        if (event.key !== "Escape") return;
        event.stopPropagation();
        leave();
      }}
      className="arrive-soft flex flex-col gap-4 rounded-xl p-3 shadow-[inset_0_0_0_2px_var(--color-line)]"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-name`} className={FIELD.label}>
          Name
        </label>
        <input
          id={`${id}-name`}
          autoFocus
          autoComplete="off"
          maxLength={80}
          placeholder="Supplier quote"
          value={name}
          aria-invalid={reason ? true : undefined}
          aria-describedby={reason ? `${id}-reason` : undefined}
          onChange={(event) => {
            setName(event.target.value);
            setReason(null);
          }}
          onKeyDown={(event) => isEnter(event) && submit()}
          className={FIELD.input}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-title`} className={FIELD.label}>
          Title its cards start with
        </label>
        <input
          id={`${id}-title`}
          autoComplete="off"
          maxLength={200}
          placeholder="Typed each time"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className={FIELD.input}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-notes`} className={FIELD.label}>
          Notes
        </label>
        <textarea
          id={`${id}-notes`}
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className={`${FIELD.input} h-auto min-h-[84px] resize-y py-3 leading-[21px]`}
        />
      </div>
      <Steps steps={steps} onChange={setSteps} />
      {makeup.labels.length > 0 && (
        <div className="flex flex-col gap-2">
          <span id={`${id}-labels`} className={FIELD.label}>
            Labels
          </span>
          <div role="group" aria-labelledby={`${id}-labels`} className="flex flex-wrap gap-2">
            {makeup.labels.map((label) => {
              const on = labelIds.includes(label.id);
              const { fill, ink } = BOARD_COLOUR_CLASSES[label.colour];
              return (
                <button
                  key={label.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setLabelIds(on ? labelIds.filter((other) => other !== label.id) : [...labelIds, label.id])}
                  className={`inline-flex h-11 max-w-full items-center gap-[6px] rounded-full px-3 text-[13px] font-medium md:h-9 ${on ? `${fill} ${ink}` : "text-ink-soft shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-ghost-hover"}`}
                >
                  {on && <Check size={13} strokeWidth={2.6} aria-hidden="true" />}
                  <span className="truncate">{label.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <FieldGrid
        of={id}
        fields={makeup.fields}
        values={values}
        people={makeup.people}
        onSet={(fieldId, value) => setValues((current) => withFieldValue(current, fieldId, value))}
      />
      {template && <p className={`m-0 ${FIELD.hint}`}>Cards already made from it stay as they are.</p>}
      {reason && (
        <p
          // Saved with Enter from the top of the form, the reason would come out of sight.
          ref={(words) => words?.scrollIntoView({ block: "nearest" })}
          id={`${id}-reason`}
          role="alert"
          className="m-0 scroll-my-16 text-[13px] leading-5 font-medium text-danger"
        >
          {reason}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={submit}
          className="flex h-11 items-center rounded-[12px] bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
        >
          Save template
        </button>
        <button type="button" onClick={leave} className={`${FIELD.ghost} md:h-11`}>
          Cancel
        </button>
        {onRemove && (
          <button type="button" disabled={pending} onClick={onRemove} className={`${FIELD.ghost} ml-auto md:h-11`}>
            <Trash2 size={15} aria-hidden="true" />
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

type Step = { key: number; text: string };

/** The checklist, to type down: Enter starts the next item, Backspace in an empty one takes it away. */
function Steps({ steps, onChange }: { steps: Step[]; onChange: (steps: Step[]) => void }) {
  // Which item the focus should go to, once it is on the page.
  const [goTo, setGoTo] = useState<{ key: number } | null>(null);
  const nextKey = useRef(steps.length);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (goTo) list.current?.querySelector<HTMLInputElement>(`[data-step="${goTo.key}"]`)?.focus();
  }, [goTo]);

  function addAfter(index: number) {
    if (steps.length >= MOST_ITEMS) return;
    const key = nextKey.current++;
    onChange(steps.toSpliced(index + 1, 0, { key, text: "" }));
    setGoTo({ key });
  }

  function drop(index: number) {
    onChange(steps.toSpliced(index, 1));
    const next = steps[index - 1] ?? steps[index + 1];
    if (next) setGoTo({ key: next.key });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (isEnter(event)) {
      event.preventDefault();
      if (steps[index].text.trim()) addAfter(index);
    } else if (event.key === "Backspace" && steps[index].text === "") {
      event.preventDefault();
      drop(index);
    }
  }

  return (
    <div ref={list} className="flex flex-col gap-2">
      <span className={FIELD.label}>Checklist</span>
      {steps.map((step, index) => (
        <div key={step.key} className="flex items-center gap-2">
          <span aria-hidden="true" className="size-[18px] flex-none rounded-full border-2 border-field-line bg-surface" />
          <input
            data-step={step.key}
            aria-label={`Checklist item ${index + 1}`}
            autoComplete="off"
            maxLength={200}
            value={step.text}
            onChange={(event) => onChange(steps.with(index, { ...step, text: event.target.value }))}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`${FIELD.input} h-11 flex-1 lg:h-10`}
          />
          <button type="button" aria-label={`Remove item ${index + 1}`} onClick={() => drop(index)} className={FIELD.iconButton}>
            <X size={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      ))}
      {steps.length < MOST_ITEMS && (
        <button type="button" onClick={() => addAfter(steps.length - 1)} className={`${FIELD.ghost} -ml-[10px] self-start`}>
          <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
          Add an item
        </button>
      )}
    </div>
  );
}
