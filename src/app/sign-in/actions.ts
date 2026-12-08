"use server";

import { headers } from "next/headers";
import { createRequestDb } from "@/lib/supabase/server";
import { sendSignInLink } from "@/server/sign-in";

export type SignInState =
  | { status: "idle" }
  /** `sentAt` tells one sent link from the next. */
  | { status: "sent"; email: string; sentAt: number }
  | { status: "error"; email: string; reason: string };

export async function requestSignInLink(
  _previous: SignInState,
  form: FormData,
): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim();
  const next = String(form.get("next") ?? "");
  const timeZone = String(form.get("timeZone") ?? "");

  const result = await sendSignInLink(await createRequestDb(), email, {
    appOrigin: await requestOrigin(),
    next,
    timeZone,
  });
  return result.ok ? { status: "sent", email, sentAt: Date.now() } : { status: "error", email, reason: result.reason };
}

/** Whether this browser has a session now: the waiting tab asks when the person comes back to it. */
export async function isSignedInAction(): Promise<boolean> {
  const { data } = await (await createRequestDb()).auth.getClaims();
  return Boolean(data?.claims.email);
}

/** The origin the person opened the app on, so the emailed link returns to the same host. */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const protocol = h.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}
