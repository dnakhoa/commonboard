// The people on a board, named to an agent and by one the way a person names them: by name, by
// email, or "me". The person the agent acts for is always called "you".

import type { BoardPerson } from "@/server/sharing";
import { refuse } from "./context";

/** What each person is called, by id. */
export function namesById(people: BoardPerson[]): Map<string, string> {
  return new Map(people.map((person) => [person.id, person.isMe ? "you" : called(person)]));
}

const called = (person: BoardPerson) => person.name ?? person.email;

/**
 * The one person among `people` that `ref` names: "me", an email, a whole name, or a first name only
 * one of them has. Throws a refusal naming the choices. `people` may list someone once per board.
 */
export function matchPerson(people: BoardPerson[], ref: string): BoardPerson {
  const everyone = [...new Map(people.map((person) => [person.id, person])).values()];
  if (everyone.length === 0) throw refuse("There are no boards yet, so nobody is on one.");
  const wanted = ref.trim().replace(/^@/, "").toLowerCase();
  const me = everyone.find((person) => person.isMe);
  if (me && ["me", "you", "myself"].includes(wanted)) return me;

  for (const said of [
    (person: BoardPerson) => person.email,
    (person: BoardPerson) => person.name,
    (person: BoardPerson) => person.name?.trim().split(/\s+/)[0],
  ]) {
    const found = everyone.filter((person) => said(person)?.trim().toLowerCase() === wanted);
    if (found.length === 1) return found[0];
    if (found.length > 1) {
      throw refuse(
        `${found.length} people are called "${ref}". Use the email: ${found.map((person) => person.email).join(", ")}.`,
      );
    }
  }
  const choices = everyone.map((person) => (person.isMe ? `${called(person)} (you)` : called(person)));
  throw refuse(`Nobody here is called "${ref}". The people are: ${choices.join(", ")}. Adding someone is done in CommonBoard.`);
}
