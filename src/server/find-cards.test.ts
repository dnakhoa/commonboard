import { expect, it } from "vitest";
import { containsPattern } from "./find-cards";

it("searches for exactly what was typed: wildcards, quotes and commas are letters", () => {
  expect(containsPattern("rent")).toBe('"%rent%"');
  expect(containsPattern("a,b")).toBe('"%a,b%"');
  // Escaped once for LIKE and once more for the quoted value it travels in.
  expect(containsPattern("50%")).toBe(String.raw`"%50\\%%"`);
  expect(containsPattern("a_b")).toBe(String.raw`"%a\\_b%"`);
  expect(containsPattern('say "hi"')).toBe(String.raw`"%say \"hi\"%"`);
});
