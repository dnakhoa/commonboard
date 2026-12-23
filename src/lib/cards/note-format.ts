// How a card's notes are read. They are kept as the plain text they were typed as; this finds the
// headings, lists, to-dos, quotes, code and links in it, so the open card can draw them. It gives
// data, never HTML, and a link is only ever to the web.

import { WEB_LINK } from "@/lib/web-link";

export type Span =
  | { kind: "text" | "code"; text: string }
  | { kind: "bold" | "italic" | "struck"; spans: Span[] }
  | { kind: "link"; href: string; text: string };

export type ListItem = {
  /** Which line of the notes it is, counted from 0. */
  line: number;
  /** How far in it sits: 0 for the outer list. */
  depth: number;
  /** "3." for a numbered item, null for a dot. */
  number: string | null;
  /** For a to-do, whether it is ticked; null for any other item. */
  done: boolean | null;
  spans: Span[];
};

export type NoteBlock =
  | { kind: "heading"; line: number; level: 1 | 2 | 3; spans: Span[] }
  | { kind: "text" | "quote"; line: number; lines: Span[][] }
  | { kind: "list"; line: number; items: ListItem[] }
  | { kind: "code"; line: number; text: string }
  | { kind: "rule"; line: number };

const HEADING = /^(#{1,3})\s+(\S.*)$/;
const ITEM = /^(\s*)(?:[-*•]|(\d{1,3}[.)]))\s+(?:\[([ xX])\]\s+)?(\S.*)$/;
const QUOTE = /^>\s?(.*)$/;
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE = /^\s*```/;
const DEEPEST = 4;

/** A card's notes as blocks, in order. */
export function noteBlocks(notes: string): NoteBlock[] {
  const lines = notes.split(/\r?\n/);
  const blocks: NoteBlock[] = [];
  /** Whether the next line carries on the last block: nothing but its own lines came since. */
  let open = false;

  for (let line = 0; line < lines.length; line++) {
    const text = lines[line]!;
    const last: NoteBlock | undefined = open ? blocks.at(-1) : undefined;
    open = true;

    if (!text.trim()) {
      // A list goes on over an empty line, unless what follows is another sort of list; anything
      // else ends there.
      const after = ITEM.exec(lines[line + 1] ?? "");
      open = last?.kind === "list" && after !== null && (after[1] !== "" || Boolean(after[2]) === Boolean(last.items[0]!.number));
      continue;
    }
    if (FENCE.test(text)) {
      const end = lines.findIndex((each, i) => i > line && FENCE.test(each));
      // Not closed yet: everything after it is code.
      const stop = end === -1 ? lines.length : end;
      blocks.push({ kind: "code", line, text: lines.slice(line + 1, stop).join("\n") });
      line = stop;
      open = false;
      continue;
    }
    if (RULE.test(text)) {
      blocks.push({ kind: "rule", line });
      open = false;
      continue;
    }
    const heading = HEADING.exec(text);
    if (heading) {
      blocks.push({ kind: "heading", line, level: heading[1]!.length as 1 | 2 | 3, spans: noteSpans(heading[2]!) });
      open = false;
      continue;
    }
    const item = ITEM.exec(text);
    if (item) {
      const list = last?.kind === "list" ? last : null;
      const deepest = list ? Math.min(DEEPEST, list.items.at(-1)!.depth + 1) : 0;
      const found: ListItem = {
        line,
        depth: Math.min(deepest, Math.floor(item[1]!.replace(/\t/g, "    ").length / 2)),
        number: item[2] ?? null,
        done: item[3] === undefined ? null : item[3] !== " ",
        spans: noteSpans(item[4]!),
      };
      if (list) list.items.push(found);
      else blocks.push({ kind: "list", line, items: [found] });
      continue;
    }
    const quote = QUOTE.exec(text);
    const kind = quote ? "quote" : "text";
    const spans = noteSpans(quote ? quote[1]! : text);
    if (last?.kind === kind) last.lines.push(spans);
    else blocks.push({ kind, line, lines: [spans] });
  }
  return blocks;
}

// Each piece is at most this long, so a line full of stray stars is read in no time.
const SOME = "{1,400}?";
const INLINE = new RegExp(
  [
    "`(?<code>[^`\\n]+)`",
    String.raw`\[(?<label>[^\]\n]{1,400})\]\((?<href>https?:\/\/[^\s()<>"]+(?:\([^\s()<>"]*\)[^\s()<>"]*)*)\)`,
    `(?<bare>${WEB_LINK})`,
    String.raw`\*\*(?=\S)(?<bold>.${SOME})(?<=\S)\*\*(?!\*)`,
    String.raw`~~(?=\S)(?<struck>.${SOME})(?<=\S)~~`,
    String.raw`(?<![\p{L}\p{N}*])\*(?=[^\s*])(?<star>.${SOME})(?<=[^\s*])\*(?![\p{L}\p{N}*])`,
    String.raw`(?<![\p{L}\p{N}_])_(?=[^\s_])(?<line>[^_\n]${SOME})(?<=\S)_(?![\p{L}\p{N}_])`,
  ].join("|"),
  "giu",
);

/** One line of notes cut into plain text, bold, italic, struck-out, code and links. */
export function noteSpans(text: string): Span[] {
  const spans: Span[] = [];
  let at = 0;
  for (const found of text.matchAll(INLINE)) {
    if (found.index > at) spans.push({ kind: "text", text: text.slice(at, found.index) });
    at = found.index + found[0].length;
    const { code, label, href, bare, bold, struck, star, line } = found.groups!;
    if (code !== undefined) spans.push({ kind: "code", text: code });
    else if (href !== undefined) spans.push({ kind: "link", href, text: label! });
    else if (bare !== undefined) spans.push({ kind: "link", href: bare, text: bare });
    else if (bold !== undefined) spans.push({ kind: "bold", spans: noteSpans(bold) });
    else if (struck !== undefined) spans.push({ kind: "struck", spans: noteSpans(struck) });
    else spans.push({ kind: "italic", spans: noteSpans((star ?? line)!) });
  }
  if (at < text.length) spans.push({ kind: "text", text: text.slice(at) });
  return spans;
}

/** The notes with the to-do on one line ticked, or not. */
export function withTodo(notes: string, line: number, done: boolean): string {
  const lines = notes.split(/\r?\n/);
  const text = lines[line];
  if (text === undefined || !ITEM.test(text)) return notes;
  lines[line] = text.replace(/\[[ xX]\]/, done ? "[x]" : "[ ]");
  return lines.join("\n");
}

/** A change to the text of a field: what goes in place of `from` to `to`, and what is then selected. */
export type FieldEdit = { from: number; to: number; text: string; select?: [number, number] };

/**
 * What Enter does at the end of a list item: starts the next one, numbered on, or, on an empty one,
 * ends the list. Null where Enter is just a new line.
 */
export function nextItem(text: string, caret: number): FieldEdit | null {
  const from = text.lastIndexOf("\n", caret - 1) + 1;
  const end = text.indexOf("\n", caret);
  const to = end === -1 ? text.length : end;
  const marker = /^(\s*)(?:([-*•])|(\d{1,3})([.)]))\s+(\[[ xX]\]\s+)?/.exec(text.slice(from, to));
  if (!marker || caret < from + marker[0].length) return null;
  if (from + marker[0].length === to) return { from, to, text: "" };
  const [, indent, dot, number, point, todo] = marker;
  const mark = dot ?? `${Number(number) + 1}${point}`;
  return { from: caret, to: caret, text: `\n${indent}${mark} ${todo ? "[ ] " : ""}` };
}

/** Puts `mark`, "*" or "**", on both sides of what is selected, or takes it off when it is there already. */
export function wrapped(text: string, from: number, to: number, mark: string): FieldEdit {
  const inside = text.slice(from, to);
  const size = mark.length;
  // One star is italic, two are bold and three are both.
  const stars = Math.min(/\**$/.exec(text.slice(0, from))![0].length, /^\**/.exec(text.slice(to))![0].length);
  if (mark === "*" ? stars % 2 === 1 : stars >= size) {
    return { from: from - size, to: to + size, text: inside, select: [from - size, to - size] };
  }
  return { from, to, text: `${mark}${inside}${mark}`, select: [from + size, to + size] };
}

/** Starts every line that is selected with `mark`, or takes it off when they all have it. */
export function toggledLines(text: string, from: number, to: number, mark: string): FieldEdit {
  const start = text.lastIndexOf("\n", from - 1) + 1;
  const newline = text.indexOf("\n", to);
  const end = newline === -1 ? text.length : newline;
  const lines = text.slice(start, end).split("\n");
  const on = lines.every((line) => line.startsWith(mark));
  const changed = lines.map((line) => {
    if (on) return line.slice(mark.length);
    const [, indent = "", rest = ""] = /^(\s*)(?:(?:[-*•]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?)?(.*)$/.exec(line)!;
    return rest || lines.length === 1 ? `${indent}${mark}${rest}` : line;
  });
  const now = changed.join("\n");
  const caret = start + now.length;
  return { from: start, to: end, text: now, select: lines.length > 1 ? [start, caret] : [caret, caret] };
}

/** The lines of a pasted list, each without its dot, number or box. Blank ones are dropped. */
export function listLines(pasted: string): string[] {
  return pasted
    .split(/\r?\n/)
    .map((line) => (ITEM.exec(line)?.[4] ?? line).trim())
    .filter(Boolean);
}
