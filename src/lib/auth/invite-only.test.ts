import { describe, expect, it } from "vitest";
import { askForAccessUrl } from "./invite-only";

describe("whether a site is invite-only", () => {
  it("is open when no address to ask at is set", () => {
    expect(askForAccessUrl(undefined)).toBeNull();
    expect(askForAccessUrl("")).toBeNull();
    expect(askForAccessUrl("   ")).toBeNull();
  });

  it("is invite-only once there is a web or mailto address to ask at", () => {
    expect(askForAccessUrl("https://example.com/ask")).toBe("https://example.com/ask");
    expect(askForAccessUrl("  mailto:mai@example.com ")).toBe("mailto:mai@example.com");
  });

  it("refuses anything else, so a typo can't quietly leave sign-up open", () => {
    expect(() => askForAccessUrl("yes")).toThrow(/ASK_FOR_ACCESS_URL/);
    expect(() => askForAccessUrl("example.com/ask")).toThrow(/ASK_FOR_ACCESS_URL/);
    expect(() => askForAccessUrl("javascript:alert(1)")).toThrow(/ASK_FOR_ACCESS_URL/);
  });
});
