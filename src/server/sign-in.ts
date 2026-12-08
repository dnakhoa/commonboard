// Sign-in service: a link sent by email, no password. New and returning people sign in the
// same way; a person is created the first time their email signs in.

import { safeNextPath } from "@/lib/auth/next-path";
import type { Db } from "@/lib/supabase/db";

export type SendResult = { ok: true } | { ok: false; reason: string };

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Emails a sign-in link. The link opens `appOrigin`/auth/confirm, which signs the person in and
 * then takes them to `next` (a path inside the app).
 */
export async function sendSignInLink(
  db: Db,
  email: string,
  { appOrigin, next }: { appOrigin: string; next?: string | null },
): Promise<SendResult> {
  const address = email.trim();
  if (!EMAIL_SHAPE.test(address)) return { ok: false, reason: "Enter a valid email address." };

  const confirm = new URL("/auth/confirm", appOrigin);
  confirm.searchParams.set("next", safeNextPath(next));

  const { error } = await db.auth.signInWithOtp({
    email: address,
    options: { shouldCreateUser: true, emailRedirectTo: confirm.toString() },
  });
  if (!error) return { ok: true };

  switch (error.code) {
    case "email_address_invalid":
    case "validation_failed":
      return { ok: false, reason: "Enter a valid email address." };
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return { ok: false, reason: "Too many sign-in emails just now. Wait a minute and try again." };
    default:
      return { ok: false, reason: "We couldn't send the sign-in email. Try again." };
  }
}

/**
 * Signs `db` in with the token hash from an emailed link. False when the link is missing,
 * already used or expired.
 */
export async function confirmSignIn(db: Db, tokenHash: string | null): Promise<boolean> {
  if (!tokenHash) return false;
  const { error } = await db.auth.verifyOtp({ type: "email", token_hash: tokenHash });
  return !error;
}

/** Ends the person's session. */
export async function signOut(db: Db): Promise<void> {
  const { error } = await db.auth.signOut();
  if (error) throw error;
}
