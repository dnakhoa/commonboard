"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { answered } from "@/lib/answered";
import { NUDGE_CHOICES, type NudgeAt, nudgeSaid } from "@/lib/home/nudge";
import { setNudgeTimeAction } from "./nudge-actions";

const LOOKS = {
  // At the foot of Close the day, beside the tea button. The phone's foot has no room for it.
  foot: {
    wrap: "flex items-center gap-[10px] max-md:hidden",
    label: "text-[13px] font-medium text-ink-muted",
    select: "h-11 rounded-xl bg-nudge-select pr-8 pl-3 text-[13px] font-semibold",
    chevron: "right-[10px]",
  },
  // A setting on the You page, laid out like Appearance.
  row: {
    wrap: "flex flex-col gap-2",
    label: "text-[13px] font-medium",
    select: "h-11 w-full rounded-[10px] border border-field-line bg-surface pr-10 pl-3 text-[16px] font-medium md:text-[14px]",
    chevron: "right-[14px]",
  },
} as const;

/** "Nudge me at": when Home shows the nudge to close the day, or no nudge. A toast confirms it. */
export function NudgePicker({ nudgeAt, look }: { nudgeAt: NudgeAt; look: keyof typeof LOOKS }) {
  const id = useId();
  const [shown, setShown] = useState(nudgeAt);
  const [, startSaving] = useTransition();
  const style = LOOKS[look];

  function pick(value: string) {
    const next = NUDGE_CHOICES.find((choice) => (choice.value ?? "") === value)?.value ?? null;
    const before = shown;
    setShown(next);
    startSaving(async () => {
      const { reason } = await answered(setNudgeTimeAction(next));
      if (reason) {
        setShown(before);
        toast.error(reason);
        return;
      }
      toast(nudgeSaid(next));
    });
  }

  return (
    <div className={style.wrap}>
      <label htmlFor={id} className={style.label}>
        Nudge me at
      </label>
      <div className="relative">
        <select
          id={id}
          value={shown ?? ""}
          onChange={(event) => pick(event.target.value)}
          aria-describedby={look === "row" ? `${id}-note` : undefined}
          className={`${style.select} w-full appearance-none text-ink outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent`}
        >
          {NUDGE_CHOICES.map((choice) => (
            <option key={choice.label} value={choice.value ?? ""}>
              {choice.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          strokeWidth={2.2}
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-muted ${style.chevron}`}
        />
      </div>
      {look === "row" && (
        <p id={`${id}-note`} className="m-0 text-[13px] text-ink-muted">
          A quiet line on Home to close the day, while it&apos;s still open. Nothing is sent.
        </p>
      )}
    </div>
  );
}
