"use client";

import { useEffect, useRef, useState } from "react";

/** A name as it would be saved; a blank one can't be. */
export function trimmed(typed: string): string | null {
  return typed.trim() || null;
}

/**
 * A text field that saves when it is left. It also saves when it is taken away with something
 * unsaved in it: Esc, Back and a swipe close a panel while the field still has the focus, and
 * React reports no blur for a field it removes. And it saves when the page itself goes with something
 * unsaved in it: another app on a phone, a reload, a closed tab. When the saved text changes, here or on another
 * screen, the field follows, unless it holds something not saved yet.
 *
 * `onSave` is told what was saved when the typing began too, so two people's changes can be put
 * together. When it answers false, it couldn't be saved: what was typed stays in the field, and is
 * sent again the next time the field is left or taken away.
 * `tidy` gives what would be saved of what's typed, or null when it can't be saved; the field then
 * goes back to the saved text.
 */
export function useDraft(
  saved: string,
  onSave: (text: string, startedFrom: string) => void | Promise<boolean>,
  tidy: (typed: string) => string | null = (typed) => typed,
) {
  const [draft, setDraft] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  const [startedFrom, setStartedFrom] = useState(saved);
  const [unsaved, setUnsaved] = useState<string | null>(null);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    const follows = draft === lastSaved && draft !== unsaved;
    if (follows) setDraft(saved);
    if (follows || draft === saved) setStartedFrom(saved);
  }

  // What was last sent to be saved, so a panel closed right after the field was left doesn't send
  // it again.
  const sent = useRef<string | null>(null);
  const latest = useRef({ draft, saved, startedFrom, onSave, tidy, save });
  useEffect(() => {
    latest.current = { draft, saved, startedFrom, onSave, tidy, save };
  });
  useEffect(() => {
    sent.current = null;
  }, [saved]);
  useEffect(
    () => () => {
      const field = latest.current;
      const text = field.tidy(field.draft);
      if (text !== null && text !== field.saved && text !== sent.current) field.onSave(text, field.startedFrom);
    },
    [],
  );

  const isTyped = draft !== saved;
  useEffect(() => {
    if (!isTyped) return;
    /** Saves what hasn't been sent yet; false when there is nothing. */
    const saveNow = () => {
      const field = latest.current;
      const text = field.tidy(field.draft);
      if (text === null || text === field.saved || text === sent.current) return false;
      field.save(field.draft);
      return true;
    };
    const onHidden = () => {
      if (document.hidden) saveNow();
    };
    // A page on its way out may not finish sending, so the browser asks first; by the time that is
    // answered, it's saved.
    const onLeaving = (event: BeforeUnloadEvent) => {
      if (saveNow()) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("beforeunload", onLeaving);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("beforeunload", onLeaving);
    };
  }, [isTyped]);

  /** Puts a text in the field and saves it, if it differs from what's saved. */
  function save(typed: string) {
    const text = tidy(typed);
    setDraft(text ?? saved);
    if (text === null || text === saved) return;
    sent.current = text;
    setUnsaved(null);
    setStartedFrom(text);
    onSave(text, startedFrom)?.then((went) => {
      if (went) return;
      sent.current = null;
      setUnsaved(text);
      setStartedFrom((now) => (now === text ? startedFrom : now));
      setDraft((now) => (now === latest.current.saved ? text : now));
    });
  }

  /** Saves what's typed. */
  const commit = () => save(draft);

  return { draft, setDraft, commit, save };
}
