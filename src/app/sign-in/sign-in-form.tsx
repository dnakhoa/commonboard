"use client";

import { Check, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { PixelSprite } from "@/components/pixel-art/pixel-sprite";
import { bird } from "@/components/pixel-art/sprites";
import { NO_ANSWER } from "@/lib/answered";
import { isSignInMessage, SIGN_IN_CHANNEL, type SignInMessage } from "@/lib/auth/sign-in-channel";
import { isSignedInAction, requestSignInLink, type SignInState, signInWithCodeAction } from "./actions";

const LINK_FAILED = "That sign-in link has expired or was already used. Send yourself a new one.";
/** Seconds before another link can be sent, so a second email doesn't cross the first. */
const RESEND_AFTER = 60;
const CODE_LENGTH = 6;

const H1 = "text-[28px] leading-[34px] font-semibold tracking-[-0.02em]";

/** Asks for the email, and says so on the form when the site gives no answer. */
async function sendLink(previous: SignInState, form: FormData): Promise<SignInState> {
  try {
    return await requestSignInLink(previous, form);
  } catch (error) {
    console.error("No answer from the site", error);
    return { status: "error", email: String(form.get("email") ?? ""), reason: NO_ANSWER };
  }
}

export function SignInForm({ next, linkFailed }: { next: string; linkFailed: boolean }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(sendLink, {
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
        <label htmlFor="email" className="text-[13px] font-medium">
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
          className="h-[46px] rounded-[10px] border border-field-line bg-surface px-3 text-[16px] text-ink placeholder:text-ink-faint md:text-[15px]"
        />
      </div>
      {error && (
        <p id="sign-in-error" role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="flex h-[46px] items-center justify-center rounded-[10px] bg-accent px-4 text-[15px] font-medium text-on-accent transition-transform duration-[120ms] ease-out hover:bg-accent-hover active:scale-[0.97] disabled:opacity-70 motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}

/**
 * "Check your email": the person types the code from the email here, or opens the email's link in
 * this browser. As it first shows, a bird carries the link away from the top of the card (each
 * send shows it afresh, so each send has its bird). Meanwhile this tab listens for the link's tab to say it signed in (or, failing
 * that, checks whenever the person comes back to it), then carries on here signed in.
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
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    router.replace(next);
    toast("You’re signed in");
  }, [next, router]);

  useEffect(() => {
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
      if (document.visibilityState !== "visible" || finished.current) return;
      // No answer is no news: the code and the link still work, and coming back asks again.
      if (await isSignedInAction().catch(() => false)) finish();
    };
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      channel?.close();
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [finish]);

  useEffect(() => {
    if (wait <= 0) return;
    const tick = window.setTimeout(() => setWait((left) => left - 1), 1000);
    return () => window.clearTimeout(tick);
  }, [wait]);

  return (
    <div className="flex w-full max-w-[400px] flex-col items-start gap-[18px]">
      <span aria-hidden="true" className="zen-carry pointer-events-none absolute top-[-40px] left-1/2 -ml-8 size-16">
        <PixelSprite sprite={bird} className="block size-full" />
      </span>
      <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Mail className="size-[26px]" strokeWidth={1.8} />
      </span>
      <div role="status" className="flex flex-col gap-2">
        <h1 className={H1}>Check your email</h1>
        <p className="text-[15px] leading-6 text-ink-soft">
          We sent a code to <strong className="text-ink">{email}</strong>. Type it below, or open the link in that
          email in <strong className="text-ink">this browser</strong>.
        </p>
      </div>
      <CodeField email={email} onSignedIn={finish} />
      <div className="flex flex-wrap items-center gap-4 text-[14px] font-medium">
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
              {resending ? "Sending…" : "Send another email"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

/**
 * The code from the email, shown as six boxes. One real input lies over them, so typing, pasting
 * and the phone's one-time-code autofill all fill it at once; the sixth digit sends it.
 */
function CodeField({ email, onSignedIn }: { email: string; onSignedIn: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Counts refusals, so each wrong code shakes the boxes again. */
  const [refusals, setRefusals] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  const [checking, startChecking] = useTransition();

  function check(value: string) {
    startChecking(async () => {
      const result = await signInWithCodeAction(email, value).catch(() => ({ ok: false, reason: NO_ANSWER }) as const);
      if (result.ok) {
        setSignedIn(true);
        onSignedIn();
        return;
      }
      setError(result.reason);
      setRefusals((count) => count + 1);
      // Typing again replaces the refused code.
      input.current?.select();
    });
  }

  function type(value: string) {
    if (checking || signedIn) return;
    const digits = value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    setError(null);
    if (digits.length === CODE_LENGTH) check(digits);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking || signedIn) return;
    if (code.length === CODE_LENGTH) check(code);
    else {
      setError("Enter the 6-digit code from the email.");
      setRefusals((count) => count + 1);
      input.current?.focus();
    }
  }

  const active = Math.min(code.length, CODE_LENGTH - 1);

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3">
      <label htmlFor="code" className="sr-only">
        Code from the email
      </label>
      <div className="relative">
        <div key={refusals} aria-hidden="true" className={`flex gap-[10px] ${refusals > 0 && error ? "code-shake" : ""}`}>
          {Array.from({ length: CODE_LENGTH }, (_, index) => {
            const digit = code[index] ?? "";
            const isActive = focused && !checking && !signedIn && index === active;
            const look = error
              ? "border-danger"
              : signedIn
                ? "border-accent bg-accent-soft text-accent"
                : isActive
                  ? "border-accent shadow-[0_0_0_3px_var(--color-accent-ring)]"
                  : digit
                    ? "border-ink-faint"
                    : "border-field-line";
            return (
              <div
                key={index}
                className={`flex h-16 min-w-0 flex-1 items-center justify-center rounded-xl border-[1.5px] bg-surface font-display text-[28px] font-semibold text-ink tabular-nums transition-[border-color,background-color,box-shadow] duration-150 motion-reduce:transition-none ${look}`}
              >
                {digit}
                {isActive && !digit && <span className="code-caret h-7 w-0.5 rounded-[1px] bg-accent" />}
              </div>
            );
          })}
        </div>
        <input
          ref={input}
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          autoFocus
          value={code}
          onChange={(event) => type(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          readOnly={checking || signedIn}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "code-error" : undefined}
          className="absolute inset-0 size-full cursor-text opacity-0 text-[16px] caret-transparent"
        />
      </div>
      <button
        type="submit"
        disabled={checking || signedIn}
        className="flex h-[46px] items-center justify-center gap-2 rounded-[10px] bg-accent px-4 text-[15px] font-medium text-on-accent hover:bg-accent-hover disabled:opacity-70"
      >
        {signedIn && <Check className="size-[18px]" strokeWidth={2.4} aria-hidden="true" />}
        {checking ? "Checking…" : signedIn ? "Signed in" : "Sign in"}
      </button>
      {error && (
        <p id="code-error" role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
