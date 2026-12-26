import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { personFromClaims } from "@/lib/people/person";
import { createRequestDb } from "@/lib/supabase/server";
import { readMySettings, readReminderPreferences } from "@/server/settings";
import { ensureMyWorkspace } from "@/server/workspaces";
import { signOutAction, signOutEverywhereAction } from "../actions";
import { NameForm } from "../name-form";
import { NudgePicker } from "../nudge-picker";
import { ReminderPreferencesForm } from "../reminder-preferences";
import { Agents } from "./agents";
import { ThemePicker } from "./theme-picker";

export const metadata: Metadata = { title: "You · CommonBoard" };

// The signed-in person: the name the app calls them, their email, how the app looks, when Home
// nudges them to close the day, the agents that may work as them, and signing out.
export default async function YouPage() {
  const db = await createRequestDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims.email) redirect("/sign-in");
  const person = personFromClaims(data.claims);
  const [{ nudgeAt }, { remindDue, remindPlan }, workspace] = await Promise.all([
    readMySettings(db),
    readReminderPreferences(db),
    ensureMyWorkspace(db),
  ]);

  return (
    <div className="flex w-full max-w-[520px] flex-col gap-6 px-4 pt-5 pb-10 md:px-12 md:pt-10">
      <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[28px] md:leading-[34px]">You</h1>
      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
        <NameForm defaultName={person.name ?? ""} submitLabel="Save" />
        <div className="flex flex-col gap-1 border-t border-line-soft pt-4">
          <span className="text-[13px] font-medium">Email</span>
          <span className="text-[14px] text-ink-muted">{person.email}</span>
        </div>
        <div className="border-t border-line-soft pt-4">
          <ThemePicker />
        </div>
        <div className="border-t border-line-soft pt-4">
          <NudgePicker nudgeAt={nudgeAt} look="row" />
        </div>
        <div className="border-t border-line-soft pt-4">
          <ReminderPreferencesForm remindDue={remindDue} remindPlan={remindPlan} />
        </div>
      </section>
      <Suspense>
        <Agents db={db} timeZone={workspace.timeZone} />
      </Suspense>
      <form className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <button
          type="submit"
          formAction={signOutAction}
          className="flex h-11 items-center rounded-[10px] border border-field-line bg-surface px-4 text-[14px] font-medium hover:bg-soft"
        >
          Sign out
        </button>
        <button
          type="submit"
          formAction={signOutEverywhereAction}
          className="flex h-11 items-center rounded-[10px] px-4 text-[14px] text-ink-muted hover:bg-soft hover:text-ink"
        >
          Sign out everywhere
        </button>
        <p className="m-0 basis-full text-[13px] leading-5 text-ink-muted">
          Everywhere is every device you signed in on, and any agent you connected.
        </p>
      </form>
    </div>
  );
}
