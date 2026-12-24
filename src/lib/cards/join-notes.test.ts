import { describe, expect, it } from "vitest";
import { joinNotes } from "./join-notes";

const BEFORE = "Van at 9\n- [ ] Boxes\n- [ ] Tape";

describe("notes two people changed", () => {
  it("keeps mine when nobody else changed them", () => {
    expect(joinNotes(BEFORE, "Van at 10", BEFORE)).toEqual({ notes: "Van at 10", overlap: false });
  });

  it("makes both changes when they are to different lines, whichever comes first", () => {
    const ticked = "Van at 9\n- [x] Boxes\n- [ ] Tape";
    const longer = `${BEFORE}\n- [ ] Labels`;
    const both = { notes: "Van at 9\n- [x] Boxes\n- [ ] Tape\n- [ ] Labels", overlap: false };
    expect(joinNotes(BEFORE, ticked, longer)).toEqual(both);
    expect(joinNotes(BEFORE, longer, ticked)).toEqual(both);
  });

  it("puts two lines added in the same place one after the other", () => {
    expect(joinNotes("a", "a\nmine", "a\ntheirs")).toEqual({ notes: "a\ntheirs\nmine", overlap: false });
  });

  it("keeps both where they changed the same line, theirs first, and says so", () => {
    expect(joinNotes(BEFORE, BEFORE.replace("9", "10"), BEFORE.replace("9", "8"))).toEqual({
      notes: "Van at 8\nVan at 10\n- [ ] Boxes\n- [ ] Tape",
      overlap: true,
    });
    expect(joinNotes("", "Mine", "Theirs")).toEqual({ notes: "Theirs\nMine", overlap: true });
  });

  it("doesn't bring back what someone took out", () => {
    expect(joinNotes(BEFORE, `${BEFORE}\nMine`, "- [ ] Boxes\n- [ ] Tape")).toEqual({
      notes: "- [ ] Boxes\n- [ ] Tape\nMine",
      overlap: false,
    });
  });

  it("makes each of one person's changes in its place, around what someone else changed between them", () => {
    const mine = "Van at 10\n- [ ] Boxes\n- [ ] Tape x2";
    const theirs = "Van at 9\n- [x] Boxes\n- [ ] Tape";
    const both = { notes: "Van at 10\n- [x] Boxes\n- [ ] Tape x2", overlap: false };
    expect(joinNotes(BEFORE, mine, theirs)).toEqual(both);
    expect(joinNotes(BEFORE, theirs, mine)).toEqual(both);
  });

  it("keeps the lines that agree when only one line is changed by both", () => {
    const mine = "Van at 10\n- [ ] Boxes\n- [x] Tape";
    const theirs = "Van at 8\n- [x] Boxes\n- [ ] Tape";
    expect(joinNotes(BEFORE, mine, theirs)).toEqual({ notes: "Van at 8\nVan at 10\n- [x] Boxes\n- [x] Tape", overlap: true });
  });

  it("puts changes to lines next to each other together", () => {
    expect(joinNotes("a\nb\nc", "A\nB\nc", "a\nb\nC")).toEqual({ notes: "A\nB\nC", overlap: false });
  });

  it("makes a change both made once, beside one only I made", () => {
    const theirs = `${BEFORE}\nRing Tom`;
    expect(joinNotes(BEFORE, theirs.replace("9", "10"), theirs)).toEqual({ notes: theirs.replace("9", "10"), overlap: false });
  });

  it("doesn't put back a line someone took out of what we both changed", () => {
    expect(joinNotes("a\nb\nc", "a2\nb\nc", "x\nc")).toEqual({ notes: "x\na2\nc", overlap: true });
  });

  it("copes with notes as long as they may be", () => {
    const long = Array.from({ length: 10_000 }, (_, i) => i % 10).join("\n");
    expect(joinNotes(long, `mine\n${long}`, `${long}\ntheirs`)).toEqual({ notes: `mine\n${long}\ntheirs`, overlap: false });
    const other = long.replaceAll("1", "7");
    expect(joinNotes(long, other, `${long}\ntheirs`).notes).toBe(`${other}\ntheirs`);
  });

  it("is settled when both wrote the same", () => {
    expect(joinNotes("a", "b", "b")).toEqual({ notes: "b", overlap: false });
  });
});
