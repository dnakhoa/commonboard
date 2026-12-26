"use client";

import { useActionState } from "react";
import { setReminderPreferencesAction, type ReminderPreferencesState } from "./reminder-actions";

export function ReminderPreferencesForm({ remindDue, remindPlan }: { remindDue: boolean; remindPlan: boolean }) {
  const [state, formAction, pending] = useActionState<ReminderPreferencesState, FormData>(
    setReminderPreferencesAction,
    { reason: null },
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-[13px] font-medium">Reminders</legend>
        <label className="flex min-h-11 items-center gap-2 text-[14px] text-ink-soft">
          <input type="checkbox" name="due" defaultChecked={remindDue} className="size-4 accent-[var(--color-accent)]" />
          Due today and overdue cards
        </label>
        <label className="flex min-h-11 items-center gap-2 text-[14px] text-ink-soft">
          <input type="checkbox" name="plan" defaultChecked={remindPlan} className="size-4 accent-[var(--color-accent)]" />
          Unfinished earlier plans
        </label>
      </fieldset>
      {state.reason && <p role="alert" className="m-0 text-[13px] text-danger">{state.reason}</p>}
      <button
        type="submit"
        disabled={pending}
        className="flex h-10 items-center self-start rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold text-ink hover:bg-soft disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save reminder preferences"}
      </button>
    </form>
  );
}
