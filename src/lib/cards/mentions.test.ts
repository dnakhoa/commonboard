import { describe, expect, it } from "vitest";
import { commentParts, mentionAt, mentionedIn, peopleMatching, withMention } from "./mentions";

const TOM = { id: "tom", name: "Tom" };
const TOM_B = { id: "tom-b", name: "Tom Baxter" };
const DUC = { id: "duc", name: "Đức Trần" };
const EMAIL = { id: "ines", name: "ines@example.test" };

describe("typing a mention", () => {
  it("starts at an @ after a space or at the start", () => {
    expect(mentionAt("@To", 3)).toEqual({ from: 0, query: "To" });
    expect(mentionAt("ask @Tom B", 10)).toEqual({ from: 4, query: "Tom B" });
    expect(mentionAt("(@", 2)).toEqual({ from: 1, query: "" });
  });

  it("is over once the caret leaves it", () => {
    expect(mentionAt("ask @Tom", 3)).toBeNull();
    expect(mentionAt("@ then", 6)).toBeNull();
    expect(mentionAt("@Tom\nnext", 9)).toBeNull();
  });

  it("isn't an email address", () => {
    expect(mentionAt("tom@exa", 7)).toBeNull();
  });

  it("finds people by any word of their name, without accents", () => {
    const people = [TOM_B, DUC];
    expect(peopleMatching(people, "bax")).toEqual([TOM_B]);
    expect(peopleMatching(people, "duc")).toEqual([DUC]);
    expect(peopleMatching(people, "tran")).toEqual([DUC]);
    expect(peopleMatching(people, "")).toEqual(people);
    expect(peopleMatching(people, "tom baxter ")).toEqual([]);
  });

  it("puts the whole name in, with a space to go on typing after", () => {
    expect(withMention("ask @To", 4, 7, "Tom Baxter")).toEqual({ text: "ask @Tom Baxter ", caret: 16 });
    expect(withMention("ask @To about it", 4, 7, "Tom")).toEqual({ text: "ask @Tom about it", caret: 9 });
  });
});

describe("a comment's mentions", () => {
  it("are the people it names, the longest name first", () => {
    expect(mentionedIn("@Tom Baxter, can you?", [TOM, TOM_B])).toEqual(["tom-b"]);
    expect(mentionedIn("@Tom and @tom baxter", [TOM, TOM_B])).toEqual(["tom", "tom-b"]);
    expect(mentionedIn("@Tomorrow is fine", [TOM])).toEqual([]);
    expect(mentionedIn("cc @ines@example.test.", [EMAIL])).toEqual(["ines"]);
  });

  it("survive a name with a pattern's characters in it", () => {
    expect(mentionedIn("@A (B) hello", [{ id: "x", name: "A (B)" }])).toEqual(["x"]);
  });
});

describe("a comment's parts", () => {
  it("are its text, people and links, in order", () => {
    expect(commentParts("@Tom see https://example.test/a?b=1. Thanks", [TOM])).toEqual([
      { kind: "mention", text: "@Tom" },
      { kind: "text", text: " see " },
      { kind: "link", text: "https://example.test/a?b=1" },
      { kind: "text", text: ". Thanks" },
    ]);
  });

  it("are one piece when there is nothing in it", () => {
    expect(commentParts("Yes.", [])).toEqual([{ kind: "text", text: "Yes." }]);
    expect(commentParts("", [TOM])).toEqual([]);
  });

  it("leave a script address as text", () => {
    expect(commentParts("javascript:alert(1)", [])).toEqual([{ kind: "text", text: "javascript:alert(1)" }]);
  });
});
