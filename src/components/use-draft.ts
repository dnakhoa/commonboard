"use client";

import { useEffect, useRef, useState } from "react";

/** A name as it would be saved; a blank one can't be. */
export function trimmed(typed: string): string | null {
  return typed.trim() || null;
}

/**
 * A text field that saves when it is left. It also saves when it is taken away with something
 * unsaved in it: Esc, Back and a swipe close a panel while the field still has the focus, and
 * React reports no blur for a field it removes. When the saved text changes, here or on another
 * screen, the field follows, unless it holds something not saved yet.
 *
 * `tidy` gives what would be saved of what's typed, or null when it can't be saved; the field then
 * goes back to the saved text.
 */
export function useDraft(
  saved: string,
  onSave: (text: string) => void,
  tidy: (typed: string) => string | null = (typed) => typed,
) {
  const [draft, setDraft] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    if (draft === lastSaved) setDraft(saved);
  }

  // What was last sent to be saved, so a panel closed right after the field was left doesn't send
  // it again.
  const sent = useRef<string | null>(null);
  const latest = useRef({ draft, saved, onSave, tidy });
  useEffect(() => {
    latest.current = { draft, saved, onSave, tidy };
  });
  useEffect(() => {
    sent.current = null;
  }, [saved]);
  useEffect(
    () => () => {
      const field = latest.current;
      const text = field.tidy(field.draft);
      if (text !== null && text !== field.saved && text !== sent.current) field.onSave(text);
    },
    [],
  );

  /** Puts a text in the field and saves it, if it differs from what's saved. */
  function save(typed: string) {
    const text = tidy(typed);
    setDraft(text ?? saved);
    if (text === null || text === saved) return;
    sent.current = text;
    onSave(text);
  }

  /** Saves what's typed. */
  const commit = () => save(draft);

  return { draft, setDraft, commit, save };
}
