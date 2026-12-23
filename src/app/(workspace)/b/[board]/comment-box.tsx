"use client";

import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { Face } from "@/components/face";
import { MENU_POPUP } from "@/components/ui/styles";
import { mentionAt, peopleMatching, withMention } from "@/lib/cards/mentions";
import { isEnter } from "@/lib/keys";
import type { OnBoard } from "@/lib/people/on-board";

/** The longest a comment can be; the database holds the same line. */
const MAX_LENGTH = 5000;

/**
 * Where a comment is written. What's typed is kept for this browser tab under `draftKey`, so closing
 * the card half way through a sentence loses nothing; it is never sent by itself. Typing "@" offers
 * the people on the board: arrows and Enter pick one, Escape goes on typing. ⌘ or Ctrl and Enter
 * sends.
 */
export function CommentBox({
  label,
  draftKey,
  initial = "",
  people,
  sendLabel,
  onSend,
  onCancel,
  focusFirst = false,
}: {
  /** What the box is for; it is also its placeholder. */
  label: string;
  draftKey: string;
  /** The text to start from, when changing a comment. */
  initial?: string;
  /** Who can be mentioned. */
  people: OnBoard[];
  sendLabel: string;
  /** Sends the text; false when it didn't go through, and the text comes back. */
  onSend: (text: string) => Promise<boolean>;
  /** Given, the box can be put away without sending. */
  onCancel?: () => void;
  focusFirst?: boolean;
}) {
  const [text, setText] = useState(() => readDraft(draftKey) ?? initial);
  const [typing, setTyping] = useState<{ from: number; query: string } | null>(null);
  const [at, setAt] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const caretTo = useRef<number | null>(null);
  const id = useId();
  const matches = typing ? peopleMatching(people, typing.query).slice(0, 6) : [];
  const picking = matches.length > 0;
  const active = Math.min(at, matches.length - 1);
  const ready = text.trim() !== "" && text.trim() !== initial.trim();

  // The caret goes after a name once React has put the name in the field.
  useLayoutEffect(() => {
    if (caretTo.current === null) return;
    field.current?.setSelectionRange(caretTo.current, caretTo.current);
    caretTo.current = null;
  });

  function write(next: string) {
    setText(next);
    keepDraft(draftKey, next === initial ? "" : next);
  }

  function look(next: string, caret: number) {
    setTyping(mentionAt(next, caret));
    setAt(0);
  }

  function pick(person: OnBoard) {
    if (!typing || !field.current) return;
    const made = withMention(text, typing.from, field.current.selectionStart, person.name);
    caretTo.current = made.caret;
    write(made.text);
    setTyping(null);
    field.current.focus();
  }

  function put() {
    write("");
    setTyping(null);
    onCancel?.();
  }

  async function send() {
    if (!ready) return;
    const sent = text.trim();
    write("");
    setTyping(null);
    if (!(await onSend(sent))) write(sent);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (picking) {
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (step) {
        event.preventDefault();
        setAt((active + step + matches.length) % matches.length);
        return;
      }
      if ((isEnter(event) && !event.metaKey && !event.ctrlKey) || event.key === "Tab") {
        event.preventDefault();
        pick(matches[active]!);
        return;
      }
    }
    if (event.key === "Escape" && (typing || onCancel)) {
      // Puts away the list, or the box, and leaves the card open.
      event.stopPropagation();
      if (typing) setTyping(null);
      else put();
      return;
    }
    if (isEnter(event) && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <div className="relative flex flex-col gap-2">
      {picking && (
        <ul
          id={`${id}-people`}
          role="listbox"
          aria-label="Mention someone"
          className={`${MENU_POPUP} absolute bottom-[calc(100%+6px)] left-0 z-10 m-0 w-[min(260px,100%)] list-none`}
        >
          {matches.map((person, i) => (
            <li
              key={person.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Before the field loses the focus, so the caret is still where the name goes.
              onPointerDown={(event) => {
                event.preventDefault();
                pick(person);
              }}
              onPointerMove={() => setAt(i)}
              className={`flex h-9 cursor-pointer items-center gap-[10px] rounded-lg px-[10px] text-[14px] select-none pointer-coarse:h-11 ${i === active ? "bg-soft" : ""}`}
            >
              <Face id={person.id} label={person.name} size={22} />
              <span className="min-w-0 truncate">{person.name}</span>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={field}
        autoFocus={focusFirst}
        aria-label={label}
        aria-autocomplete="list"
        aria-controls={picking ? `${id}-people` : undefined}
        aria-activedescendant={picking ? `${id}-${active}` : undefined}
        placeholder={label}
        value={text}
        maxLength={MAX_LENGTH}
        rows={2}
        onChange={(event) => {
          write(event.target.value);
          look(event.target.value, event.target.selectionStart);
        }}
        onSelect={(event) => {
          const { value, selectionStart, selectionEnd } = event.currentTarget;
          const now = selectionStart === selectionEnd ? mentionAt(value, selectionStart) : null;
          if (!now) setTyping(null);
        }}
        onFocus={(event) => {
          if (focusFirst) event.currentTarget.setSelectionRange(text.length, text.length);
        }}
        onBlur={() => setTyping(null)}
        onKeyDown={onKeyDown}
        className="block min-h-[70px] w-full resize-none rounded-[14px] border border-transparent bg-panel-field px-[14px] py-3 text-[16px] leading-[22px] font-normal text-ink [field-sizing:content] outline-none placeholder:text-ink-faint focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-ring)] lg:text-[14px]"
      />
      <span role="status" className="sr-only">
        {picking ? `${matches.length} ${matches.length === 1 ? "person" : "people"} to mention` : ""}
      </span>
      {(text.trim() !== "" || onCancel) && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!ready}
            onClick={() => void send()}
            className="inline-flex h-11 items-center rounded-[14px] bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50 lg:pointer-fine:h-10"
          >
            {sendLabel}
          </button>
          <button
            type="button"
            onClick={put}
            className="inline-flex h-11 items-center rounded-[14px] px-4 text-[14px] font-semibold text-ink-muted hover:bg-soft hover:text-ink lg:pointer-fine:h-10"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

// A half-written comment lives in the tab's own storage: gone when the tab is, and never sent
// anywhere. A browser that keeps none of it (private windows, a full disk) just forgets it.
const keyOf = (draftKey: string) => `commonboard:comment:${draftKey}`;

function readDraft(draftKey: string): string | null {
  try {
    return window.sessionStorage.getItem(keyOf(draftKey));
  } catch {
    return null;
  }
}

function keepDraft(draftKey: string, text: string) {
  try {
    if (text) window.sessionStorage.setItem(keyOf(draftKey), text);
    else window.sessionStorage.removeItem(keyOf(draftKey));
  } catch {
    // Kept only as long as the card is open, then.
  }
}
