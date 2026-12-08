"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { NEW_CARD_EVENT } from "@/lib/new-card-event";
import { toast } from "sonner";
import type { AddTarget } from "@/server/work";
import { quickAddCardAction } from "./b/[board]/actions";

/**
 * Home's one-line add: type a card, pick which board it lands on (each board's first to-do
 * column), press Enter. The field stays focused so several can go in one after another.
 */
export function HomeQuickAdd({ targets }: { targets: AddTarget[] }) {
  const [columnId, setColumnId] = useState(targets[0]?.columnId ?? "");
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState<string | null>(null);

  // The N shortcut starts a card here.
  useEffect(() => {
    const focus = () => document.getElementById("home-add")?.focus();
    window.addEventListener(NEW_CARD_EVENT, focus);
    return () => window.removeEventListener(NEW_CARD_EVENT, focus);
  }, []);
  const [pending, startTransition] = useTransition();
  const field = useRef<HTMLInputElement>(null);
  const target = targets.find((each) => each.columnId === columnId) ?? targets[0];

  if (!target) return null;

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = title.trim();
    if (!typed || pending) return;
    startTransition(async () => {
      const result = await quickAddCardAction(target.columnId, typed);
      setReason(result.reason);
      if (result.reason) return;
      setTitle("");
      toast(`Added to ${target.board.name} · ${target.columnName}`);
      field.current?.focus();
    });
  }

  const label = (each: AddTarget) => `${each.board.icon ? `${each.board.icon} ` : ""}${each.board.name} · ${each.columnName}`;

  return (
    <div className="flex flex-col gap-[6px]">
      <form
        onSubmit={add}
        className="flex flex-wrap items-center gap-2 rounded-[14px] border border-line bg-surface py-[6px] pr-[6px] pl-[14px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-glow)]"
      >
        <Plus aria-hidden="true" className="size-[18px] text-ink-faint" strokeWidth={2} />
        <label htmlFor="home-add" className="sr-only">
          Add a card
        </label>
        <input
          ref={field}
          id="home-add"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Add something to do…"
          autoComplete="off"
          maxLength={500}
          aria-invalid={reason ? true : undefined}
          aria-describedby={reason ? "home-add-error" : undefined}
          className="h-10 min-w-0 flex-[1_1_180px] bg-transparent text-[15px] outline-none placeholder:text-ink-faint focus-visible:shadow-none"
        />
        {targets.length === 1 ? (
          <span className="inline-flex h-8 items-center rounded-lg bg-soft px-[10px] text-[13px] font-semibold whitespace-nowrap text-ink-soft">
            {label(target)}
          </span>
        ) : (
          <>
            <label htmlFor="home-add-to" className="sr-only">
              Add to
            </label>
            <select
              id="home-add-to"
              value={target.columnId}
              onChange={(event) => setColumnId(event.target.value)}
              className="h-8 max-w-[220px] cursor-pointer truncate rounded-lg bg-soft px-[10px] text-[13px] font-semibold text-ink-soft hover:bg-ghost-hover"
            >
              {targets.map((each) => (
                <option key={each.columnId} value={each.columnId}>
                  {label(each)}
                </option>
              ))}
            </select>
          </>
        )}
        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-[10px] bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-70"
        >
          {pending ? "Adding…" : "Add"}
        </button>
      </form>
      {reason && (
        <p id="home-add-error" role="alert" className="px-1 text-[13px] font-semibold text-danger">
          {reason}
        </p>
      )}
    </div>
  );
}
