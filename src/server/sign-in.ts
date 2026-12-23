// Sign-in service: an email with a link and a 6-digit code, no password. New and returning people
// sign in the same way; a person is created the first time their email signs in. On an
// invite-only site (lib/auth/invite-only) nobody is created here: only people who already have
// an account are sent the email.

import { safeNextPath } from "@/lib/auth/next-path";
import type { Db } from "@/lib/supabase/db";

export type SendResult = { ok: true } | { ok: false; reason: string };

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The reason when an email has no account and none may be made for it. */
export const NOT_INVITED = "CommonBoard is invite-only for now, and this email isn’t on the list yet.";

/**
 * Emails a sign-in link. The link opens `appOrigin`/auth/confirm, which signs the person in and
 * then takes them to `next` (a path inside the app). `timeZone` is the browser's IANA time zone:
 * kept for a newcomer (Supabase ignores it for someone who already has an account), it becomes
 * the zone of the workspace their first sign-in creates. With `inviteOnly`, an email that has no
 * account is told the site is invite-only and no email is sent. `invite` says who shared which
 * board: kept with a new account, the email's template uses it to say so.
 */
export async function sendSignInLink(
  db: Db,
  email: string,
  {
    appOrigin,
    next,
    timeZone,
    inviteOnly = false,
    invite,
  }: {
    appOrigin: string;
    next?: string | null;
    timeZone?: string | null;
    inviteOnly?: boolean;
    invite?: { by: string; board: string };
  },
): Promise<SendResult> {
  const address = email.trim();
  if (!EMAIL_SHAPE.test(address)) return { ok: false, reason: "Enter a valid email address." };

  const confirm = new URL("/auth/confirm", appOrigin);
  confirm.searchParams.set("next", safeNextPath(next));

  const { error } = await db.auth.signInWithOtp({
    email: address,
    options: {
      shouldCreateUser: !inviteOnly,
      emailRedirectTo: confirm.toString(),
      data:
        timeZone || invite
          ? {
              ...(timeZone ? { time_zone: timeZone } : {}),
              ...(invite ? { invited_by: invite.by, invited_to: invite.board } : {}),
            }
          : undefined,
    },
  });
  if (!error) return { ok: true };

  switch (error.code) {
    case "email_address_invalid":
    case "validation_failed":
      return { ok: false, reason: "Enter a valid email address." };
    // No account and none may be made: this form was told not to (`otp_disabled`), or the
    // Supabase project has new sign-ups switched off (`signup_disabled`).
    case "otp_disabled":
    case "signup_disabled":
      return { ok: false, reason: NOT_INVITED };
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return { ok: false, reason: "Too many sign-in emails just now. Wait a minute and try again." };
    default:
      return { ok: false, reason: "We couldn't send the sign-in email. Try again." };
  }
}

/**
 * Signs `db` in with the query parameters an emailed link arrived with. Our own email template
 * sends a `token_hash`; Supabase's default email (a hosted project without the custom template)
 * goes through Supabase's verify endpoint and arrives with a one-time `code` instead, which only
 * the browser that asked for the link can exchange. False when the link is missing, already
 * used, expired or opened elsewhere.
 */
export async function confirmSignIn(db: Db, link: URLSearchParams): Promise<boolean> {
  const tokenHash = link.get("token_hash");
  if (tokenHash) {
    const { data, error } = await db.auth.verifyOtp({ type: "email", token_hash: tokenHash });
    if (!error) await forgetInvite(db, data.user?.user_metadata);
    return !error;
  }

  const code = link.get("code");
  if (code) {
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (!error) await forgetInvite(db, data.user?.user_metadata);
    return !error;
  }

  return false;
}

const CODE_SHAPE = /^\d{6}$/;

/**
 * Signs `db` in with the 6-digit code from the sign-in email, typed into the tab that asked for
 * it. This is how someone signs in when their mail app opens the link in another browser: only
 * the person reading the email can type the code here, so a click elsewhere never signs in a tab
 * someone else started. The code and the link are one token, so using either spends both. Spaces
 * and dashes in a pasted code are ignored.
 */
export async function signInWithCode(db: Db, email: string, code: string): Promise<SendResult> {
  const token = code.replace(/[\s-]/g, "");
  if (!CODE_SHAPE.test(token)) return { ok: false, reason: "Enter the 6-digit code from the email." };

  const { data, error } = await db.auth.verifyOtp({ email: email.trim(), token, type: "email" });
  if (!error) {
    await forgetInvite(db, data.user?.user_metadata);
    return { ok: true };
  }

  if (error.code === "over_request_rate_limit") {
    return { ok: false, reason: "Too many tries just now. Wait a minute and try again." };
  }
  return { ok: false, reason: "That code is wrong or has expired. Check it’s from the newest email, or send another." };
}

/**
 * Clears the invite an account was made with, once its owner has signed in. The email template
 * reads it from the account's metadata, which lasts: left there, every later sign-in email would
 * still say someone shared a board with them. The board itself was already theirs on sign-in.
 */
async function forgetInvite(db: Db, metadata: Record<string, unknown> | undefined): Promise<void> {
  if (!metadata?.invited_to && !metadata?.invited_by) return;
  const { error } = await db.auth.updateUser({ data: { invited_to: null, invited_by: null } });
  // Signing in worked; an invite line in a later email is not worth failing it for.
  if (error) console.error("clearing the invite from the account failed", error);
}

/** Ends this session only: the person stays signed in on their other devices, and so do their agents. */
export async function signOut(db: Db): Promise<void> {
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw error;
}

/** Ends every session the person has, on this device and all others, and their agents' too. */
export async function signOutEverywhere(db: Db): Promise<void> {
  const { error } = await db.auth.signOut({ scope: "global" });
  if (error) throw error;
}
