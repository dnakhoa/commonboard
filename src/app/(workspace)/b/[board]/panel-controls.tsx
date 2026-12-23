"use client";

// The controls the card panel's fields are made of.

import { ChevronDown, X } from "lucide-react";
import { shortDay } from "@/lib/calendar/calendar";

/** A native select dressed as the panel's field: an icon before the choice, a chevron after. */
export function SelectBox({
  id,
  icon,
  value,
  onChange,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-[14px] flex -translate-y-1/2 text-ink-soft">
        {icon}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full appearance-none truncate rounded-[14px] bg-panel-field pr-10 pl-11 text-[16px] font-semibold text-ink outline-none lg:text-[15px]"
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        strokeWidth={2.2}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-[14px] -translate-y-1/2 text-ink-muted"
      />
    </div>
  );
}

/** A day picked with the browser's own date picker, shown as a chip; × takes it off. `today` lets a far-off day say its year. */
export function DayField({
  id,
  day,
  today,
  empty,
  clearLabel,
  onPick,
}: {
  id: string;
  day: string | null;
  today?: string;
  empty: string;
  clearLabel: string;
  onPick: (day: string | null) => void;
}) {
  return (
    <div className="relative flex h-12 min-w-0 items-center gap-2 rounded-[14px] bg-panel-field pl-3 text-[14px] font-semibold text-ink sm:gap-[10px] sm:pl-[14px] sm:text-[15px] has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)]">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-ink-soft">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </svg>
      <span className={`min-w-0 flex-1 truncate ${day ? "" : "font-medium text-ink-muted"}`}>{day ? shortDay(day, today) : empty}</span>
      <input
        id={id}
        type="date"
        value={day ?? ""}
        onChange={(event) => event.target.value && onPick(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {day && (
        <button type="button" aria-label={clearLabel} onClick={() => onPick(null)} className="relative z-10 -ml-2 flex size-11 flex-none items-center justify-center rounded-[12px] text-ink-muted hover:text-ink sm:ml-0">
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
