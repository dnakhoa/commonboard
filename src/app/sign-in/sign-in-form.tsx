"use client";

import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { isSignInMessage, SIGN_IN_CHANNEL, type SignInMessage } from "@/lib/auth/sign-in-channel";
import { isSignedInAction, requestSignInLink, type SignInState } from "./actions";

const LINK_FAILED = "That sign-in link has expired or was already used. Send yourself a new one.";
/** Seconds before another link can be sent, so a second email doesn't cross the first. */
const RESEND_AFTER = 60;

const H1 = "text-[26px] leading-8 font-bold tracking-[-0.02em]";

export function SignInForm({ next, linkFailed }: { next: string; linkFailed: boolean }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(requestSignInLink, {
    status: "idle",
  });
  const [startOver, setStartOver] = useState(false);

  function send(form: FormData) {
    setStartOver(false);
    // A newcomer's workspace takes this browser's time zone.
    form.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    formAction(form);
  }

  if (state.status === "sent" && !startOver) {
    return (
      <WaitForLink
        // A new key per send restarts the resend countdown.
        key={state.sentAt}
        email={state.email}
        next={next}
        onStartOver={() => setStartOver(true)}
        resend={send}
        resending={pending}
      />
    );
  }

  const error = state.status === "error" ? state.reason : linkFailed ? LINK_FAILED : null;

  return (
    <form action={send} className="flex w-full max-w-[380px] flex-col gap-5">
      <div className="flex flex-col gap-[6px]">
        <h1 className={H1}>Sign in to CommonBoard</h1>
        <p className="text-[15px] leading-[22px] text-ink-muted">We&rsquo;ll email you a link. Nothing to remember.</p>
      </div>
      <input type="hidden" name="next" value={next} />
      <div className="flex flex-col gap-[6px]">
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
          className="h-[46px] rounded-[10px] border border-field-line bg-surface px-3 text-[15px] text-ink placeholder:text-ink-faint"
        />
      </div>
      {error && (
        <p id="sign-in-error" role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-[13px] font-semibold text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex h-[46px] items-center justify-center rounded-[10px] bg-accent px-4 text-[15px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-70"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}

/**
 * "Check your email", while listening for the link's tab to say it signed in (or, failing that,
 * checking whenever the person comes back to this tab), then carrying on here signed in.
 */
function WaitForLink({
  email,
  next,
  onStartOver,
  resend,
  resending,
}: {
  email: string;
  next: string;
  onStartOver: () => void;
  resend: (form: FormData) => void;
  resending: boolean;
}) {
  const router = useRouter();
  const [wait, setWait] = useState(RESEND_AFTER);

  useEffect(() => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      router.replace(next);
      toast("You’re signed in");
    };

    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SIGN_IN_CHANNEL);
    if (channel) {
      channel.onmessage = (event: MessageEvent<unknown>) => {
        if (!isSignInMessage(event.data) || event.data.kind !== "signed-in") return;
        channel.postMessage({ kind: "taken", id: event.data.id } satisfies SignInMessage);
        finish();
      };
    }
    // The link may have been opened in a way the channel can't reach (another window of the app,
    // say): look again whenever the person comes back here.
    const look = async () => {
      if (document.visibilityState === "visible" && !finished && (await isSignedInAction())) finish();
    };
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      channel?.close();
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [next, router]);

  useEffect(() => {
    if (wait <= 0) return;
    const tick = window.setTimeout(() => setWait((left) => left - 1), 1000);
    return () => window.clearTimeout(tick);
  }, [wait]);

  return (
    <div role="status" className="flex w-full max-w-[400px] flex-col items-start gap-[18px]">
      <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Mail className="size-[26px]" strokeWidth={1.8} />
      </span>
      <div className="flex flex-col gap-2">
        <h1 className={H1}>Check your email</h1>
        <p className="text-[15px] leading-6 text-ink-soft">
          We sent a link to <strong className="text-ink">{email}</strong>. Open it in{" "}
          <strong className="text-ink">this browser</strong> and this tab signs you in by itself. If it opens in
          another browser, you’re signed in there instead.
        </p>
      </div>
      <div className="flex h-10 items-center gap-[10px] rounded-[10px] border border-line bg-surface px-[14px] text-[14px] text-ink-soft">
        <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
        Waiting for you to click the link…
      </div>
      <div className="flex flex-wrap items-center gap-4 text-[14px] font-semibold">
        <button type="button" onClick={onStartOver} className="text-accent hover:text-accent-hover">
          Use a different email
        </button>
        {wait > 0 ? (
          <span className="text-ink-faint tabular-nums">
            Resend in {Math.floor(wait / 60)}:{String(wait % 60).padStart(2, "0")}
          </span>
        ) : (
          <form action={resend}>
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="next" value={next} />
            <button type="submit" disabled={resending} className="text-accent hover:text-accent-hover disabled:opacity-70">
              {resending ? "Sending…" : "Send another link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
