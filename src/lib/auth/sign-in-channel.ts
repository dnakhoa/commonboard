// The emailed sign-in link always opens a new tab. That tab says so on this channel, and the tab
// the person asked from (still showing "Check your email") answers and signs itself in, so the
// person carries on where they were. Both tabs share one browser, so they share the session.

export const SIGN_IN_CHANNEL = "commonboard:sign-in";

export type SignInMessage =
  /** From the link's tab, as soon as it has a session. */
  | { kind: "signed-in"; id: string }
  /** From the waiting tab: it has taken over, so the link's tab can be closed. */
  | { kind: "taken"; id: string };

export function isSignInMessage(data: unknown): data is SignInMessage {
  return (
    typeof data === "object" &&
    data !== null &&
    "kind" in data &&
    (data.kind === "signed-in" || data.kind === "taken") &&
    "id" in data &&
    typeof data.id === "string"
  );
}
