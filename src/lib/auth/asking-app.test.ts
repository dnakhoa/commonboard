import { describe, expect, it } from "vitest";
import { appName, returnPlace } from "./asking-app";

describe("the name an app gives itself", () => {
  it("is shown as it is when it is a plain name", () => {
    expect(appName("Claude Code")).toBe("Claude Code");
    expect(appName("  Zed – éditeur ")).toBe("Zed – éditeur");
  });

  it("loses what could hide, reorder or break up the sentence around it", () => {
    expect(appName("Claude\u202E edualC\u200B")).toBe("Claude edualC");
    expect(appName("Claude\n\nPress Allow\tnow")).toBe("Claude Press Allow now");
  });

  it("is cut when it is long, and never empty", () => {
    expect(appName("A".repeat(200))).toBe(`${"A".repeat(39)}…`);
    for (const none of [null, undefined, "", " \u200B "]) expect(appName(none)).toBe("An app");
  });
});

describe("where an app goes back to", () => {
  it("is the site's own address", () => {
    expect(returnPlace("https://claude.ai/api/mcp/auth_callback")).toBe("claude.ai");
    expect(returnPlace("https://claude.ai.example.test:8443/x")).toBe("claude.ai.example.test:8443");
    expect(returnPlace("https://claude.ai@evil.example/x")).toBe("evil.example");
  });

  it("is this computer for an address here or an app's own scheme", () => {
    for (const here of ["http://127.0.0.1:43210/callback", "http://localhost:3118/callback", "http://[::1]:9/x", "cursor://anysphere.cursor/oauth"]) {
      expect(returnPlace(here)).toBe("the app on this computer");
    }
  });

  it("is nowhere for an address that runs in the page, an unencrypted site or no address", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,hi", "file:///etc/hosts", "http://example.com/x", "http://localhost.example.com/", "nope", ""]) {
      expect(returnPlace(bad), bad).toBeNull();
    }
  });
});
