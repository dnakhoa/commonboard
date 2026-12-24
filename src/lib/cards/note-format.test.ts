import { describe, expect, it } from "vitest";
import {
  type FieldEdit,
  listLines,
  nextItem,
  noteBlocks,
  noteSpans,
  toggledLines,
  withTodo,
  wrapped,
} from "./note-format";

const text = (words: string) => ({ kind: "text", text: words });
const apply = (notes: string, edit: FieldEdit) => notes.slice(0, edit.from) + edit.text + notes.slice(edit.to);

describe("a card's notes", () => {
  it("keeps plain notes as they were typed, line breaks and all", () => {
    expect(noteBlocks("Call Ana\nabout 3 * 4 * 5 chairs\n\nThen the van")).toEqual([
      { kind: "text", line: 0, lines: [[text("Call Ana")], [text("about 3 * 4 * 5 chairs")]] },
      { kind: "text", line: 3, lines: [[text("Then the van")]] },
    ]);
    expect(noteBlocks("")).toEqual([]);
  });

  it("finds headings, quotes, rules and code", () => {
    expect(noteBlocks("## Plan\n> as agreed\n> on Friday\n---\n```\na  * b\n```\nafter")).toEqual([
      { kind: "heading", line: 0, level: 2, spans: [text("Plan")] },
      { kind: "quote", line: 1, lines: [[text("as agreed")], [text("on Friday")]] },
      { kind: "rule", line: 3 },
      { kind: "code", line: 4, text: "a  * b" },
      { kind: "text", line: 7, lines: [[text("after")]] },
    ]);
    expect(noteBlocks("#5 is ours")).toEqual([{ kind: "text", line: 0, lines: [[text("#5 is ours")]] }]);
    expect(noteBlocks("```\nnot closed yet")).toEqual([{ kind: "code", line: 0, text: "not closed yet" }]);
  });

  it("finds lists, one inside another, and to-dos", () => {
    const [list, ...rest] = noteBlocks("1. Pack\n   - [x] Desks\n   - [ ] Lamps\n\n2) Drive");
    expect(rest).toEqual([]);
    expect(list).toEqual({
      kind: "list",
      line: 0,
      items: [
        { line: 0, depth: 0, number: "1.", done: null, spans: [text("Pack")] },
        { line: 1, depth: 1, number: null, done: true, spans: [text("Desks")] },
        { line: 2, depth: 1, number: null, done: false, spans: [text("Lamps")] },
        { line: 4, depth: 0, number: "2)", done: null, spans: [text("Drive")] },
      ],
    });
  });

  it("starts a new list where the sort changes after an empty line", () => {
    const kinds = (notes: string) => noteBlocks(notes).map((block) => (block.kind === "list" ? block.items.length : block.kind));
    expect(kinds("- Desks\n- Lamps\n\n1. Pack")).toEqual([2, 1]);
    expect(kinds("- Desks\n\n- Lamps")).toEqual([2]);
    expect(kinds("1. Pack\n\n   - Desks\n\nThen go")).toEqual([2, "text"]);
  });

  it("finds bold, italic, struck-out, code and links in a line", () => {
    expect(noteSpans("**Two** *or* _three_ ~~four~~ `a*b*c`")).toEqual([
      { kind: "bold", spans: [text("Two")] },
      text(" "),
      { kind: "italic", spans: [text("or")] },
      text(" "),
      { kind: "italic", spans: [text("three")] },
      text(" "),
      { kind: "struck", spans: [text("four")] },
      text(" "),
      { kind: "code", text: "a*b*c" },
    ]);
    expect(noteSpans("See https://example.com/a_b_c. Or [the plan](https://example.com/plan_(new)).")).toEqual([
      text("See "),
      { kind: "link", href: "https://example.com/a_b_c", text: "https://example.com/a_b_c" },
      text(". Or "),
      { kind: "link", href: "https://example.com/plan_(new)", text: "the plan" },
      text("."),
    ]);
  });

  it("leaves names, sums and links that aren't to the web alone", () => {
    for (const plain of ["my_file_name.txt", "2*3*4", "a ** b ** c", "[x](javascript:alert(1))", "**", "* *"]) {
      expect(noteSpans(plain)).toEqual([text(plain)]);
    }
  });

  it("reads twenty thousand stray stars quickly", () => {
    const started = performance.now();
    noteBlocks("*a ".repeat(6_666));
    noteBlocks("**a _b [".repeat(2_500));
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("ticks one to-do and touches nothing else", () => {
    const notes = "- [ ] Desks [ ]\n- [x] Lamps\nplain [ ]";
    expect(withTodo(notes, 0, true)).toBe("- [x] Desks [ ]\n- [x] Lamps\nplain [ ]");
    expect(withTodo(notes, 1, false)).toBe("- [ ] Desks [ ]\n- [ ] Lamps\nplain [ ]");
    expect(withTodo(notes, 2, true)).toBe(notes);
    expect(withTodo(notes, 9, true)).toBe(notes);
    // Written on Windows, by an app or in a file.
    expect(withTodo("Plan\r\n- [ ] Desks\r\n- [ ] Lamps", 1, true)).toBe("Plan\n- [x] Desks\n- [ ] Lamps");
  });
});

describe("writing notes", () => {
  it("starts the next item on Enter, and ends the list on an empty one", () => {
    const enter = (notes: string, caret = notes.length) => {
      const edit = nextItem(notes, caret);
      return edit && apply(notes, edit);
    };
    expect(enter("- Desks")).toBe("- Desks\n- ");
    expect(enter("  9. Desks")).toBe("  9. Desks\n  10. ");
    expect(enter("- [x] Desks")).toBe("- [x] Desks\n- [ ] ");
    expect(enter("- Desks\n- ")).toBe("- Desks\n");
    expect(enter("- Desks and lamps", 7)).toBe("- Desks\n-  and lamps");
    expect(enter("Desks")).toBeNull();
    expect(enter("- Desks", 0)).toBeNull();
  });

  it("puts a mark around what is selected, and takes it off again", () => {
    const on = wrapped("two desks", 4, 9, "**");
    expect(apply("two desks", on)).toBe("two **desks**");
    expect(on.select).toEqual([6, 11]);
    const off = wrapped("two **desks**", 6, 11, "**");
    expect(apply("two **desks**", off)).toBe("two desks");
    expect(off.select).toEqual([4, 9]);
  });

  it("makes bold words italic too, and takes off only the one asked for", () => {
    const toggled = (notes: string, mark: "*" | "**") => apply(notes, wrapped(notes, notes.indexOf("x"), notes.indexOf("x") + 1, mark));
    expect(toggled("a **x** b", "*")).toBe("a ***x*** b");
    expect(toggled("a ***x*** b", "*")).toBe("a **x** b");
    expect(toggled("a ***x*** b", "**")).toBe("a *x* b");
    expect(toggled("a *x* b", "**")).toBe("a ***x*** b");
  });

  it("makes the selected lines a list, changes its kind, and takes it off", () => {
    const list = (notes: string, mark: string) => apply(notes, toggledLines(notes, 0, notes.length, mark));
    expect(list("Desks\n\nLamps", "- ")).toBe("- Desks\n\n- Lamps");
    expect(list("- Desks\n1. Lamps", "- [ ] ")).toBe("- [ ] Desks\n- [ ] Lamps");
    expect(list("- Desks\n- Lamps", "- ")).toBe("Desks\nLamps");
    expect(list("", "- ")).toBe("- ");
    // Only the line the caret is on, and the caret ends up after its words.
    const edit = toggledLines("Desks\nLamps", 7, 7, "- ");
    expect(apply("Desks\nLamps", edit)).toBe("Desks\n- Lamps");
    expect(edit.select).toEqual([13, 13]);
  });

  it("takes a pasted list apart", () => {
    expect(listLines("- [ ] Desks\r\n2. Lamps\n\n  • Chairs \nTables")).toEqual(["Desks", "Lamps", "Chairs", "Tables"]);
  });
});
