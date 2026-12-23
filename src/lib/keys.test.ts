import { describe, expect, it } from "vitest";
import { isEnter } from "./keys";

const press = (key: string, native: { isComposing?: boolean; keyCode?: number } = {}) => ({
  key,
  nativeEvent: { isComposing: false, keyCode: 13, ...native } as KeyboardEvent,
});

describe("isEnter", () => {
  it("is Enter pressed on its own", () => {
    expect(isEnter(press("Enter"))).toBe(true);
    expect(isEnter(press("a", { keyCode: 65 }))).toBe(false);
  });

  it("is not the Enter that settles a word being composed", () => {
    expect(isEnter(press("Enter", { isComposing: true }))).toBe(false);
    expect(isEnter(press("Enter", { keyCode: 229 }))).toBe(false);
  });
});
