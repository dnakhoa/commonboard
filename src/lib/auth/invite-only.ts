// Invite-only sites. A site is open unless told otherwise: anyone signs in with their email and
// that first sign-in makes their account. Setting ASK_FOR_ACCESS_URL makes the site invite-only:
// the landing page offers "Ask for access" (which opens that address) in place of "Get started",
// and the sign-in form stops making accounts for emails it doesn't know.
//
// The form is not the lock. The publishable key is public, so someone can ask Supabase for an
// account without the form: also turn off "Allow new users to sign up" in the Supabase project.

const ALLOWED = new Set(["https:", "http:", "mailto:"]);

/**
 * Where "Ask for access" sends people on an invite-only site; null when anyone can sign up.
 * Throws on a value that isn't a web or mailto address, so a typo stops the build instead of
 * quietly leaving sign-up open.
 */
export function askForAccessUrl(value: string | undefined = process.env.ASK_FOR_ACCESS_URL): string | null {
  const address = value?.trim();
  if (!address) return null;

  if (!URL.canParse(address) || !ALLOWED.has(new URL(address).protocol)) {
    throw new Error("ASK_FOR_ACCESS_URL must be an https:// or mailto: address, or left unset for open sign-up.");
  }
  return address;
}
