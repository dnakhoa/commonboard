// The people on a board, as its cards name them.

export type OnBoard = {
  id: string;
  /** The name they gave, or their email until they give one. */
  name: string;
  isMe: boolean;
};

/** What a board's list of people says about each, cut to what its cards need. */
export function onBoard(person: { id: string; name: string | null; email: string; isMe: boolean }): OnBoard {
  return { id: person.id, name: person.name ?? person.email, isMe: person.isMe };
}

/**
 * What to call each person where there is little room: "Tom", or their whole name when two people on
 * the board share a first name. An email stays whole.
 */
export function shortNames(people: OnBoard[]): Map<string, string> {
  const first = (name: string) => (name.includes("@") ? name : (name.split(/\s+/)[0] ?? name));
  return new Map(
    people.map((person) => {
      const short = first(person.name);
      const shared = people.some((other) => other.id !== person.id && first(other.name) === short);
      return [person.id, shared ? person.name : short];
    }),
  );
}
