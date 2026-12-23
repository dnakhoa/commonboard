import { describe, expect, it } from "vitest";
import { TOOLS } from "./server";
import { withoutEmpty } from "./tool";

describe("what an agent is told", () => {
  it("leaves out what is empty and keeps zeros and falses", () => {
    expect(
      withoutEmpty({ a: null, b: undefined, c: "", d: [], e: 0, f: false, g: { h: null, i: [{ j: "" }, "k"] }, l: {}, m: { n: null } }),
    ).toEqual({ e: 0, f: false, g: { i: [{}, "k"] } });
  });
});

describe("the tools", () => {
  it("have names of their own, in snake case, with words for the agent", () => {
    const names = TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
    for (const tool of TOOLS) {
      expect(tool.name).toMatch(/^[a-z]+(_[a-z]+)*$/);
      expect(tool.title).not.toBe("");
      expect(tool.description.length).toBeGreaterThan(40);
    }
  });

  it("offer nothing that shares a board, changes who is on it, or removes one", () => {
    const names = TOOLS.map((tool) => tool.name).join(" ");
    expect(names).not.toMatch(/share|invite|role|member|remove_|delete|archive_board/);
  });
});
