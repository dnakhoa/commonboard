import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("where to land after signing in", () => {
  it("keeps a path inside the app, with its query", () => {
    expect(safeNextPath("/b/spring-campaign?view=list&topic=web")).toBe(
      "/b/spring-campaign?view=list&topic=web",
    );
  });

  it("lands at home when there is nowhere to go back to", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath("")).toBe("/");
  });

  it.each([
    "https://evil.example/steal",
    "//evil.example/steal",
    "/\\evil.example/steal",
    "javascript:alert(1)",
    "b/relative",
    // Each of these is a path here until its dots are worked out, and then "//evil.example/steal".
    "/.//evil.example/steal",
    "/b/..//evil.example/steal",
    "/%2e//evil.example/steal",
    "/./\\evil.example/steal",
    "/b/x/../..///evil.example/steal",
  ])("never leaves the app: %s", (raw) => {
    expect(safeNextPath(raw)).toBe("/");
  });

  it.each(["/sign-in", "/sign-in?next=/b/x", "/auth/confirm?token_hash=x"])(
    "doesn't send a signed-in person back into the sign-in flow: %s",
    (raw) => {
      expect(safeNextPath(raw)).toBe("/");
    },
  );
});
