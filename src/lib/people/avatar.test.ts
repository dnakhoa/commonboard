import { describe, expect, it } from "vitest";
import { avatarColour, initialOf } from "./avatar";

describe("avatars", () => {
  it("give one person the same colour every time", () => {
    const id = "0b7c1e2a-55aa-4c1d-9e3f-1234567890ab";
    expect(avatarColour(id)).toBe(avatarColour(id));
    expect(avatarColour(id)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("use the first letter of a name or email", () => {
    expect(initialOf("sam lee")).toBe("S");
    expect(initialOf("  ánh")).toBe("Á");
    expect(initialOf("9maria@example.com")).toBe("M");
    expect(initialOf("123")).toBe("?");
  });
});
