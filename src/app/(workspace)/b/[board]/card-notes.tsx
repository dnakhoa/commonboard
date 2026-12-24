"use client";

import "./card-panel.css";
import { Bold, Italic, List, ListTodo, type LucideIcon, Pencil } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { FIELD } from "@/components/drawer";
import { useDraft } from "@/components/use-draft";
import {
  type FieldEdit,
  type ListItem,
  nextItem,
  type NoteBlock,
  noteBlocks,
  type Span,
  toggledLines,
  withTodo,
  wrapped,
} from "@/lib/cards/note-format";
import { isEnter } from "@/lib/keys";

/** Notes longer than this many lines start folded. */
const FOLD_AT = 24;

const TOOLS: { label: string; icon: LucideIcon; edit: (text: string, from: number, to: number) => FieldEdit }[] = [
  { label: "Bold", icon: Bold, edit: (text, from, to) => wrapped(text, from, to, "**") },
  { label: "Italic", icon: Italic, edit: (text, from, to) => wrapped(text, from, to, "*") },
  { label: "List", icon: List, edit: (text, from, to) => toggledLines(text, from, to, "- ") },
  { label: "To-dos", icon: ListTodo, edit: (text, from, to) => toggledLines(text, from, to, "- [ ] ") },
];

const BOX =
  "w-full rounded-[14px] border border-transparent bg-panel-field px-[14px] py-3 text-[16px] leading-[24px] font-normal text-ink lg:text-[14px] lg:leading-[22px]";

/**
 * A card's notes. They read as they were meant: headings, lists, links that open, to-dos that tick.
 * Pressing them, or Edit, gives the text itself to change, at the place that was pressed, and
 * leaving it saves. Esc leaves the text and keeps the card open.
 */
export function CardNotes({
  notes,
  readOnly,
  onSave,
}: {
  notes: string;
  readOnly: boolean;
  onSave: (notes: string, startedFrom: string) => Promise<boolean>;
}) {
  const { draft, setDraft, commit, save } = useDraft(notes, onSave);
  const [writing, setWriting] = useState(false);
  const [unfolded, setUnfolded] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  /** Where the caret goes once the text is there; "button" once it has been left by the keyboard. */
  const next = useRef<number | "button" | null>(null);
  const id = useId();
  const isBlank = draft.trim() === "";
  const asText = !readOnly && (writing || isBlank);

  useLayoutEffect(() => {
    const to = next.current;
    next.current = null;
    if (to === "button") editButton.current?.focus();
    else if (to !== null && field.current) {
      field.current.focus();
      field.current.setSelectionRange(to, to);
    }
  }, [asText]);

  function write(at: number) {
    next.current = at;
    setWriting(true);
  }

  function leave() {
    commit();
    setWriting(false);
  }

  /** Pressing the notes edits them where they were pressed; links, to-dos and picking out words don't. */
  function onPress(event: MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (readOnly || target.closest("a, button") || window.getSelection()?.toString()) return;
    const line = Number(target.closest<HTMLElement>("[data-line]")?.dataset.line ?? -1);
    const lines = draft.split("\n");
    write(line < 0 ? draft.length : lines.slice(0, line + 1).join("\n").length);
  }

  /** Esc leaves the text, from the field or a button over it, and keeps the card open. */
  function onEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || !writing) return;
    event.stopPropagation();
    if (isBlank) return (document.activeElement as HTMLElement | null)?.blur();
    next.current = "button";
    leave();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const { value, selectionStart: from, selectionEnd: to } = event.currentTarget;
    const isCommand = event.metaKey || event.ctrlKey;
    if (isEnter(event) && isCommand) {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (isEnter(event) && !event.shiftKey && from === to) {
      const edit = nextItem(value, from);
      if (!edit) return;
      event.preventDefault();
      type(event.currentTarget, edit);
    } else if (isCommand && !event.shiftKey && !event.altKey && (event.key === "b" || event.key === "i")) {
      event.preventDefault();
      type(event.currentTarget, wrapped(value, from, to, event.key === "b" ? "**" : "*"));
    }
  }

  const blocks = asText ? [] : noteBlocks(draft);
  const folded = !unfolded && !asText && draft.split("\n").length > FOLD_AT;

  return (
    <section
      aria-labelledby={`${id}-name`}
      onKeyDown={onEscape}
      onBlur={(event) => writing && !event.currentTarget.contains(event.relatedTarget) && leave()}
      className="flex flex-col gap-2"
    >
      <div className="flex min-h-7 items-center gap-1">
        <label id={`${id}-name`} htmlFor={asText ? id : undefined} className={`flex-1 ${FIELD.label}`}>
          Notes
        </label>
        {asText && writing && (
          <div role="toolbar" aria-label="Format the notes" className="-my-2 flex">
            {TOOLS.map(({ label, icon: Icon, edit }) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                title={label}
                // Pressed without taking the focus, so the caret and what is selected stay.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  const text = field.current;
                  // Pressed with the keyboard, the button has the focus.
                  text?.focus();
                  if (text) type(text, edit(text.value, text.selectionStart, text.selectionEnd));
                }}
                className={`${FIELD.iconButton} md:pointer-fine:size-8`}
              >
                <Icon size={15} strokeWidth={2.2} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {!asText && !readOnly && (
          <button
            ref={editButton}
            type="button"
            aria-label="Edit the notes"
            onClick={() => write(draft.length)}
            className={`${FIELD.ghost} -my-2 -mr-[10px] md:h-8`}
          >
            <Pencil size={13} strokeWidth={2.2} aria-hidden="true" />
            Edit
          </button>
        )}
      </div>
      {asText ? (
        <textarea
          ref={field}
          id={id}
          value={draft}
          placeholder="Anything worth remembering"
          maxLength={20000}
          onChange={(event) => {
            setDraft(event.target.value);
            setWriting(true);
          }}
          onFocus={() => setWriting(true)}
          onKeyDown={onKeyDown}
          className={`${BOX} block min-h-[96px] resize-none [field-sizing:content] outline-none placeholder:text-ink-faint focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)]`}
        />
      ) : blocks.length === 0 ? (
        <p className="m-0 text-[13px] text-ink-muted">No notes.</p>
      ) : (
        <div className="relative">
          <div
            onClick={onPress}
            data-folded={folded || undefined}
            className={`note ${BOX} ${readOnly ? "" : "cursor-text hover:border-line"}`}
          >
            {blocks.map((block) => (
              <Block key={block.line} block={block} onTick={(line, done) => save(withTodo(draft, line, done))} />
            ))}
          </div>
          {folded && (
            <button
              type="button"
              onClick={() => setUnfolded(true)}
              className="absolute bottom-2 left-1/2 flex h-11 -translate-x-1/2 items-center rounded-full bg-surface px-4 text-[13px] font-semibold text-ink shadow-[0_4px_14px_rgba(16,24,40,0.14),inset_0_0_0_1px_var(--color-line)] hover:bg-soft md:h-9"
            >
              Show all of it
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Puts an edit in a text field as if it had been typed, so the browser's own Undo takes it back. */
function type(field: HTMLTextAreaElement, { from, to, text, select }: FieldEdit) {
  field.setSelectionRange(from, to);
  if (!document.execCommand(text ? "insertText" : "delete", false, text)) {
    field.setRangeText(text, from, to, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (select) field.setSelectionRange(...select);
}

function Block({ block, onTick }: { block: NoteBlock; onTick: (line: number, done: boolean) => void }) {
  switch (block.kind) {
    case "heading":
      // The panel's own sections are headed by h3s, and these are inside one.
      return (
        <h4 data-line={block.line} data-level={block.level}>
          <Spans spans={block.spans} />
        </h4>
      );
    case "rule":
      return <hr data-line={block.line} />;
    case "code":
      return (
        <pre data-line={block.line}>
          <code>{block.text}</code>
        </pre>
      );
    case "list":
      return (
        <ul>
          {block.items.map((item) => (
            <Item key={item.line} item={item} onTick={(done) => onTick(item.line, done)} />
          ))}
        </ul>
      );
    default: {
      const lines = block.lines.map((spans, i) => (
        <span key={i} data-line={block.line + i} className="block">
          <Spans spans={spans} />
        </span>
      ));
      return block.kind === "quote" ? <blockquote>{lines}</blockquote> : <p>{lines}</p>;
    }
  }
}

function Item({ item, onTick }: { item: ListItem; onTick: (done: boolean) => void }) {
  const { done } = item;
  return (
    <li data-line={item.line} data-done={done || undefined} style={{ paddingLeft: item.depth * 20 }}>
      {done === null ? (
        <span className="note-mark">{item.number ?? "•"}</span>
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={plain(item.spans)}
          onClick={() => onTick(!done)}
          data-print="keep"
          className="note-box"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </button>
      )}
      <span className="min-w-0 flex-1">
        <Spans spans={item.spans} />
      </span>
    </li>
  );
}

function Spans({ spans }: { spans: Span[] }): ReactNode {
  return spans.map((span, i) => {
    switch (span.kind) {
      case "text":
        return span.text;
      case "code":
        return <code key={i}>{span.text}</code>;
      case "link":
        return (
          <a key={i} href={span.href} target="_blank" rel="noopener noreferrer" title={span.href}>
            {span.text}
          </a>
        );
      case "bold":
        return (
          <strong key={i}>
            <Spans spans={span.spans} />
          </strong>
        );
      case "italic":
        return (
          <em key={i}>
            <Spans spans={span.spans} />
          </em>
        );
      case "struck":
        return (
          <s key={i}>
            <Spans spans={span.spans} />
          </s>
        );
    }
  });
}

function plain(spans: Span[]): string {
  return spans.map((span) => ("spans" in span ? plain(span.spans) : span.text)).join("");
}
