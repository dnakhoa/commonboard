// Mentions in a comment. A comment is plain text: "@Tom Baxter" is typed or picked into it, and the
// people it names are worked out from the text when it is sent, so deleting a name un-mentions them.

export type Mentionable = { id: string; name: string };

export type CommentPart = { kind: "text" | "mention" | "link"; text: string };

/** The longest name worth looking for behind an "@". */
const MAX_QUERY = 40;

/** The "@To" being typed right before the caret: where its "@" is, and what follows it. */
export function mentionAt(text: string, caret: number): { from: number; query: string } | null {
  const before = text.slice(0, caret);
  const from = before.lastIndexOf("@");
  if (from < 0) return null;
  // An "@" inside a word is an email address, not a mention.
  if (from > 0 && !/[\s("'“‘]/.test(before[from - 1] ?? "")) return null;
  const query = before.slice(from + 1);
  if (query.length > MAX_QUERY || /^\s|\n/.test(query)) return null;
  return { from, query };
}

/** The people whose name, or a word of it, starts with what's typed. Accents don't matter. */
export function peopleMatching<T extends Mentionable>(people: T[], query: string): T[] {
  const typed = plain(query);
  return people.filter(({ name }) => {
    const whole = plain(name);
    return whole.startsWith(typed) || whole.split(/\s+/).some((word) => word.startsWith(typed));
  });
}

/** `text` with the "@..." from `from` to the caret made into a whole name, and where the caret goes. */
export function withMention(text: string, from: number, caret: number, name: string): { text: string; caret: number } {
  const after = text.slice(caret);
  const gap = /^\s/.test(after) ? "" : " ";
  const upTo = `${text.slice(0, from)}@${name}${gap}`;
  return { text: upTo + after, caret: upTo.length + (gap ? 0 : 1) };
}

/** The ids of the people a comment names. "@Tom Baxter" names Tom Baxter, not another Tom. */
export function mentionedIn(text: string, people: Mentionable[]): string[] {
  const named = new Set(
    commentParts(text, people)
      .filter((part) => part.kind === "mention")
      .map((part) => part.text.slice(1).toLowerCase()),
  );
  return people.filter(({ name }) => named.has(name.toLowerCase())).map(({ id }) => id);
}

/** A comment cut into plain text, the people it names and the web links in it, in order. */
export function commentParts(text: string, people: Mentionable[]): CommentPart[] {
  // The longest name first, so a name that starts with another isn't cut short.
  const names = people
    .map(({ name }) => name)
    .filter(Boolean)
    .toSorted((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const link = String.raw`https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'’”]`;
  const mention = names.length > 0 ? String.raw`|(?<![\p{L}\p{N}])@(?:${names.join("|")})(?![\p{L}\p{N}])` : "";
  const parts: CommentPart[] = [];
  let at = 0;
  for (const found of text.matchAll(new RegExp(`${link}${mention}`, "giu"))) {
    if (found.index > at) parts.push({ kind: "text", text: text.slice(at, found.index) });
    parts.push({ kind: found[0].startsWith("@") ? "mention" : "link", text: found[0] });
    at = found.index + found[0].length;
  }
  if (at < text.length) parts.push({ kind: "text", text: text.slice(at) });
  return parts;
}

function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase();
}
