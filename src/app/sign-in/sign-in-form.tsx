"use client";

import { useActionState, useState } from "react";
import { requestSignInLink, type SignInState } from "./actions";

const LINK_FAILED = "That sign-in link has expired or was already used. Send yourself a new one.";

export function SignInForm({ next, linkFailed }: { next: string; linkFailed: boolean }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(
    requestSignInLink,
    { status: "idle" },
  );
  const [startOver, setStartOver] = useState(false);

  if (state.status === "sent" && !startOver) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <h2 className="text-[17px] font-bold">Check your email</h2>
        <p className="text-[14px] leading-[22px] text-ink-muted">
          We sent a sign-in link to <strong className="text-ink">{state.email}</strong>. Open it on
          this device or any other to sign in.
        </p>
        <button
          type="button"
          onClick={() => setStartOver(true)}
          className="self-start text-[13px] font-semibold text-accent hover:text-accent-hover"
        >
          Use a different email
        </button>
      </div>
    );
  }

  const error = state.status === "error" ? state.reason : linkFailed ? LINK_FAILED : null;

  return (
    <form
      action={(form) => {
        setStartOver(false);
        // A newcomer's workspace takes this browser's time zone.
        form.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
        formAction(form);
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email" className="text-[13px] font-semibold">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        required
        autoFocus
        defaultValue={state.status === "idle" ? "" : state.email}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "sign-in-error" : undefined}
        placeholder="you@example.com"
        className="h-10 rounded-lg border border-field-line bg-white px-3 text-[14px] text-ink"
      />
      {error && (
        <p
          id="sign-in-error"
          role="alert"
          className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] font-semibold text-danger"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-1 flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-[13px] font-bold text-white shadow-[0_1px_2px_rgba(4,16,45,0.06),0_1px_3px_rgba(4,16,45,0.08)] hover:bg-accent-hover disabled:opacity-70"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
