"use client";

import { useActionState } from "react";
import { createBoardAction, type NewBoardState } from "./actions";

export function NewBoardForm() {
  const [state, formAction, pending] = useActionState<NewBoardState, FormData>(
    createBoardAction,
    { name: "", reason: null },
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label htmlFor="board-name" className="text-[13px] font-semibold">
        Name
      </label>
      <input
        id="board-name"
        name="name"
        required
        maxLength={80}
        autoFocus
        autoComplete="off"
        defaultValue={state.name}
        aria-invalid={state.reason ? true : undefined}
        aria-describedby={state.reason ? "board-name-error" : "board-name-hint"}
        placeholder="Spring campaign"
        className="h-10 rounded-lg border border-field-line bg-white px-3 text-[14px] text-ink"
      />
      {state.reason ? (
        <p
          id="board-name-error"
          role="alert"
          className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] font-semibold text-danger"
        >
          {state.reason}
        </p>
      ) : (
        <p id="board-name-hint" className="text-[13px] leading-5 text-ink-muted">
          It starts with five columns: To do, Doing, Waiting, Done and Not doing. You can change
          them later.
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-1 flex h-10 items-center justify-center self-start rounded-lg bg-accent px-4 text-[13px] font-bold text-white shadow-[0_1px_2px_rgba(4,16,45,0.06),0_1px_3px_rgba(4,16,45,0.08)] hover:bg-accent-hover disabled:opacity-70"
      >
        {pending ? "Creating…" : "Create board"}
      </button>
    </form>
  );
}
