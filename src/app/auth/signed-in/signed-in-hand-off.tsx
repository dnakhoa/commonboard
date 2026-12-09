"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isSignInMessage, SIGN_IN_CHANNEL, type SignInMessage } from "@/lib/auth/sign-in-channel";

/** How long to wait for the tab the person asked from to answer before carrying on here. */
const ANSWER_MS = 600;

export function SignedInHandOff({ next }: { next: string }) {
  const router = useRouter();
  const [handedOff, setHandedOff] = useState(false);
  const [closeRefused, setCloseRefused] = useState(false);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      router.replace(next);
      return;
    }
    const channel = new BroadcastChannel(SIGN_IN_CHANNEL);
    const id = crypto.randomUUID();
    const carryOn = window.setTimeout(() => router.replace(next), ANSWER_MS);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (isSignInMessage(event.data) && event.data.kind === "taken" && event.data.id === id) {
        window.clearTimeout(carryOn);
        setHandedOff(true);
      }
    };
    channel.postMessage({ kind: "signed-in", id } satisfies SignInMessage);
    return () => {
      window.clearTimeout(carryOn);
      channel.close();
    };
  }, [next, router]);

  if (!handedOff) {
    return (
      <p role="status" className="text-[15px] text-ink-muted">
        Signing you in…
      </p>
    );
  }

  function close() {
    window.close();
    // A browser only lets a page close a tab that a page opened; this one was opened by a click.
    window.setTimeout(() => setCloseRefused(true), 200);
  }

  return (
    <div role="status" className="flex w-full max-w-[380px] flex-col items-start gap-[18px]">
      <svg width="48" height="48" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" className="fill-done-fill" />
        <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em]">You&rsquo;re signed in</h1>
        <p className="text-[15px] leading-6 text-ink-soft">
          {closeRefused
            ? "Your browser keeps this tab open, so close it from its tab. Your other CommonBoard tab is signed in."
            : "Your other CommonBoard tab has picked this up. You can close this one."}
        </p>
      </div>
      <div className="flex flex-wrap gap-[10px]">
        {!closeRefused && (
          <button
            type="button"
            onClick={close}
            className="h-11 rounded-[10px] bg-accent px-[18px] text-[15px] font-medium text-on-accent hover:bg-accent-hover"
          >
            Close this tab
          </button>
        )}
        <button
          type="button"
          onClick={() => router.replace(next)}
          className="h-11 rounded-[10px] border border-field-line bg-surface px-4 text-[15px] font-medium hover:bg-soft"
        >
          Continue here instead
        </button>
      </div>
    </div>
  );
}
