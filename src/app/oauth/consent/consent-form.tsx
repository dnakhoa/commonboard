"use client";

import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";
import { Face } from "@/components/face";
import { answered } from "@/lib/answered";
import type { AskingApp } from "@/server/agents";
import { answerAppAction, someoneElseAction } from "./actions";
import { BackToApp, GateCrane } from "./answered-app";

/** What the agent tools do, and what the database refuses any app (supabase/migrations, app limits). */
const CAN = [
  "See the boards you can open, and their cards",
  "Add, change, move and archive cards",
  "Give cards to people and comment, under your name",
  "Make and rename boards, and set up columns",
  "Plan your day and close it",
];
const CANNOT = ["Share a board or change who’s on it", "Archive a board or remove a column", "Delete a card"];

const BUTTON =
  "flex h-[46px] flex-1 items-center justify-center rounded-[10px] px-4 text-[15px] font-medium transition-transform duration-[120ms] ease-out active:scale-[0.97] disabled:opacity-70 motion-reduce:transition-none motion-reduce:active:scale-100";

/** Asks whether an app may work as the person. Only Allow lets it in. */
export function ConsentForm({ app, person }: { app: AskingApp; person: { id: string; name: string | null; email: string } }) {
  const [answer, setAnswer] = useState<{ allowed: boolean; goTo: string } | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reply(allow: boolean) {
    startTransition(async () => {
      const { reason, goTo } = await answered(answerAppAction(app.id, allow), { goTo: null });
      setReason(reason);
      if (goTo) setAnswer({ allowed: allow, goTo });
    });
  }

  if (answer) return <BackToApp {...answer} name={app.name} place={app.place} />;

  return (
    <div className="flex w-full flex-col gap-5">
      <GateCrane fly="wait" />
      <div className="flex flex-col gap-[6px]">
        <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] break-words">Let {app.name} in?</h1>
        <p className="text-[15px] leading-[22px] text-ink-muted">
          {app.name} wants to work on your boards, as you. Afterwards you go back to{" "}
          <strong className="font-medium break-all text-ink">{app.place}</strong>.
        </p>
      </div>
      <div className="flex min-h-14 items-center gap-3 rounded-xl bg-panel-field px-3">
        <Face id={person.id} label={person.name ?? person.email} size={32} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] font-medium">{person.name ?? person.email}</span>
          {person.name && <span className="truncate text-[13px] text-ink-muted">{person.email}</span>}
        </span>
        <form action={someoneElseAction.bind(null, app.id)}>
          <button type="submit" className="flex h-11 items-center text-[13px] font-medium text-accent hover:underline">
            Not you?
          </button>
        </form>
      </div>
      <div className="flex flex-col gap-[14px]">
        <List heading="It can" lines={CAN} yes />
        <List heading="It can’t" lines={CANNOT} />
      </div>
      <p className="rounded-[10px] bg-sun-soft px-3 py-2 text-[13px] leading-[19px] text-sun-ink">
        Only allow this if you just asked {app.name} to connect. Any app can call itself {app.name}.
      </p>
      <div className="flex flex-col gap-3">
        {reason && (
          <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger">
            {reason}
          </p>
        )}
        <div className="flex gap-[10px]">
          <button
            type="button"
            disabled={pending}
            onClick={() => reply(false)}
            className={`${BUTTON} border border-field-line bg-surface hover:bg-soft`}
          >
            Don&rsquo;t allow
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => reply(true)}
            className={`${BUTTON} bg-accent text-on-accent hover:bg-accent-hover`}
          >
            Allow
          </button>
        </div>
        <p className="text-center text-[13px] text-ink-muted">It stays connected until you disconnect it on your You page.</p>
      </div>
    </div>
  );
}

function List({ heading, lines, yes = false }: { heading: string; lines: string[]; yes?: boolean }) {
  const Mark = yes ? Check : X;
  return (
    <div className="flex flex-col gap-2">
      <h2 className="m-0 text-[13px] font-medium text-ink-muted">{heading}</h2>
      <ul className="flex flex-col gap-[6px]">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-2 text-[14px] leading-5">
            <Mark size={16} strokeWidth={2.4} aria-hidden="true" className={`mt-[2px] flex-none ${yes ? "text-done" : "text-ink-muted"}`} />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
