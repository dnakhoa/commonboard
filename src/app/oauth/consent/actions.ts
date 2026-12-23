"use server";

import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/next-path";
import { createRequestDb } from "@/lib/supabase/server";
import { answerApp } from "@/server/agents";
import { signOut } from "@/server/sign-in";

export type AppAnswer = { reason: string | null; goTo: string | null };

/** Allows the app that asks, or doesn't. `goTo` tells the app either way. */
export async function answerAppAction(authorizationId: string, allow: boolean): Promise<AppAnswer> {
  try {
    const goTo = await answerApp(await createRequestDb(), String(authorizationId), allow === true);
    return goTo
      ? { reason: null, goTo }
      : { reason: "This request has run out. Ask your agent to connect again.", goTo: null };
  } catch (error) {
    console.error("Answering an app failed", error);
    return { reason: "That didn't go through. Try again.", goTo: null };
  }
}

/** "Not you?": signs out, and comes back to the same request once the right person is in. */
export async function someoneElseAction(authorizationId: string) {
  await signOut(await createRequestDb());
  const back = safeNextPath(`/oauth/consent?${new URLSearchParams({ authorization_id: String(authorizationId) })}`);
  redirect(`/sign-in?next=${encodeURIComponent(back)}`);
}
