"use client";

import { useActionState } from "react";
import { type NameState, saveMyNameAction } from "./actions";

/** "What should we call you?": the name the app shows for the person, kept with their account. */
export function NameForm({ defaultName, submitLabel }: { defaultName: string; submitLabel: string }) {
  const [state, formAction, pending] = useActionState<NameState, FormData>(saveMyNameAction, {
    name: defaultName,
    reason: null,
    saved: false,
  });

  return (
    <form action={formAction} className="flex flex-col gap-[6px]">
      <label htmlFor="your-name" className="text-[13px] font-medium">
        What should we call you?
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="your-name"
          name="name"
          autoComplete="given-name"
          maxLength={60}
          defaultValue={state.name}
          placeholder="Your first name"
          aria-invalid={state.reason ? true : undefined}
          aria-describedby={state.reason ? "your-name-error" : undefined}
          className="h-11 min-w-0 flex-[1_1_200px] rounded-[10px] border border-field-line bg-surface px-3 text-[16px] md:text-[15px]"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-[10px] bg-accent px-4 text-[14px] font-medium text-on-accent hover:bg-accent-hover disabled:opacity-70"
        >
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
      {state.reason && (
        <p id="your-name-error" role="alert" className="text-[13px] font-medium text-danger">
          {state.reason}
        </p>
      )}
      {state.saved && !pending && (
        <p role="status" className="text-[13px] font-medium text-done">
          Saved. Hello, {state.name}.
        </p>
      )}
    </form>
  );
}
