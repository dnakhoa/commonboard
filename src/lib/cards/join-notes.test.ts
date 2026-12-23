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

  it("is settled when both wrote the same", () => {
    expect(joinNotes("a", "b", "b")).toEqual({ notes: "b", overlap: false });
  });
});
