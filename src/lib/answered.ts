import { unstable_rethrow } from "next/navigation";

/** What someone is told when a change got no answer: a fault on the site, or a page from before a new version of it. */
export const NO_ANSWER = "That didn't go through. Try again, or reload the page if it keeps happening.";

type Answer = { reason: string | null };
/** What an answer holds besides its reason, asked for only when there is anything. */
type Otherwise<T extends Answer> = keyof T extends "reason" ? [] : [Omit<T, "reason">];

/**
 * Waits for a server action, and turns its failing into the answer every caller already handles: a
 * `reason` to show. Without it a failure goes unsaid, or replaces the whole page with an error.
 * `otherwise` is the rest of the answer when there was none, for an action that says more than a
 * reason. (With no connection there is nothing to catch: Next holds the action until it is back.)
 */
export function answered<T extends Answer>(action: Promise<T>, ...otherwise: Otherwise<T>): Promise<T>;
export async function answered(action: Promise<Answer>, otherwise?: object): Promise<Answer> {
  try {
    return await action;
  } catch (error) {
    unstable_rethrow(error); // an action that sends the person to another page
    console.error("No answer from the site", error);
    return { ...otherwise, reason: NO_ANSWER };
  }
}
