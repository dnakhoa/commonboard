// Who the signed-in person is, as the app shows them. Their name is the one they gave on their
// first visit (kept with their account); until then the app has only their email.

export type Person = {
  email: string;
  /** The name they asked to be called, or null when they haven't given one. */
  name: string | null;
  /** One capital letter for their avatar. */
  initial: string;
};

export function personFromClaims(claims: {
  email?: string;
  user_metadata?: Record<string, unknown> | null;
}): Person {
  const email = claims.email ?? "";
  const given = claims.user_metadata?.display_name;
  const name = typeof given === "string" && given.trim() ? given.trim() : null;
  const initial = (name ?? email).match(/\p{L}/u)?.[0]?.toUpperCase() ?? "?";
  return { email, name, initial };
}

const MAX_NAME = 40;

/** A typed name made tidy, or the reason it can't be used. */
export function cleanName(typed: string): { name: string } | { reason: string } {
  const name = typed.trim().replace(/\s+/g, " ");
  if (!name) return { reason: "Type the name you'd like to be called." };
  if (name.length > MAX_NAME) return { reason: `Keep your name to ${MAX_NAME} characters.` };
  return { name };
}
