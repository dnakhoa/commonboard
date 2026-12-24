"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BoardMark } from "@/components/board-mark";
import { longDay } from "@/lib/calendar/calendar";
import type { AddTarget } from "@/server/work";

const BUTTON = {
  week: "h-8 gap-[6px] rounded-lg px-2 text-[13px]",
  phone: "h-11 gap-[6px] rounded-lg px-2 text-[14px]",
  // In a month's day it stands in the corner, once the pointer or the keyboard is on that day.
  month:
    "absolute top-[5px] right-[5px] size-6 justify-center rounded-md opacity-0 group-focus-within/day:opacity-100 group-hover/day:opacity-100 pointer-coarse:size-9 pointer-coarse:opacity-100",
};

/**
 * Adds cards due on `day`: a button that becomes a line to type in, which stays open for the next
 * one until Esc, or until it is left empty. A refused card comes back into the line with the reason.
 */
export function AddOnDay({
  day,
  target,
  place,
  label,
  onAdd,
}: {
  day: string;
  /** Where the card goes. */
  target: AddTarget;
  place: keyof typeof BUTTON;
  /** What the button says; without it, only a plus. */
  label?: string;
  /** Adds the card, and answers with the reason if that was refused. */
  onAdd: (title: string, day: string) => Promise<string | null>;
}) {
  const [isOpen, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [reason, setReason] = useState<string | null>(null);
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={place === "phone" ? undefined : `Add a card due ${longDay(day)}`}
        className={`flex items-center text-left font-normal text-ink-muted transition-opacity duration-150 hover:bg-ghost-hover hover:text-ink focus-visible:opacity-100 motion-reduce:transition-none ${BUTTON[place]}`}
      >
        <Plus size={place === "phone" ? 16 : 14} aria-hidden="true" />
        {label}
      </button>
    );
  }

  async function add() {
    const title = draft.trim();
    if (!title) return;
    setDraft("");
    setReason(null);
    const refused = await onAdd(title, day);
    if (!refused) return;
    // The calendar was turned to other days, or left, before the answer came.
    if (!isHere.current) return void toast.error(`“${title}” wasn’t added. ${refused}`);
    // The line may have been closed by now, empty as it was.
    setOpen(true);
    setReason(refused);
    // Not over what is being typed by now.
    setDraft((now) => now || title);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
      onBlur={(event) => {
        if (!draft.trim() && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      className="cal-add flex flex-col gap-[6px] rounded-xl border border-accent bg-surface p-2 shadow-[0_0_0_3px_var(--color-accent-glow)]"
    >
      <label className="sr-only" htmlFor={`add-${place}-${day}`}>
        New card due {longDay(day)}
      </label>
      <input
        id={`add-${place}-${day}`}
        autoFocus
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setReason(null);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          setDraft("");
          setReason(null);
          setOpen(false);
        }}
        enterKeyHint="done"
        maxLength={200}
        placeholder="What's due?"
        className={`w-full border-0 bg-transparent p-[2px] outline-none focus-visible:shadow-none ${place === "phone" ? "text-[16px] leading-[22px]" : "text-[13px] leading-[18px]"}`}
      />
      {reason ? (
        <span role="alert" className="text-[12px] leading-4 font-medium text-danger">
          {reason}
        </span>
      ) : (
        <span className="flex items-center gap-1 text-[11px] leading-4 text-ink-muted">
          {place !== "month" && <span className="flex-none">Goes into</span>}
          {target.board.icon && <BoardMark icon={target.board.icon} />}
          <span className="min-w-0 truncate">
            {target.board.name} · {target.columnName}
          </span>
        </span>
      )}
    </form>
  );
}
