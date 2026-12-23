import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteSession, readSession, sessionPath, sessionStorageIn, writeSession } from "./session-file";

const base = { site: "https://commonboard.example", supabaseUrl: "https://db.example", publishableKey: "public" };
let folder: string;
let path: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "commonboard-"));
  path = join(folder, "deep", "session.json");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe("the saved sign-in", () => {
  it("is null until there is one, and gone once deleted", () => {
    expect(readSession(path)).toBeNull();
    writeSession(path, { ...base, auth: { a: "1" } });
    expect(readSession(path)).toEqual({ ...base, auth: { a: "1" } });
    deleteSession(path);
    expect(readSession(path)).toBeNull();
  });

  it("can be read only by its owner, and leaves no drafts behind", () => {
    writeSession(path, { ...base, auth: {} });
    writeSession(path, { ...base, auth: { a: "1" } });
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(readdirSync(join(folder, "deep"))).toEqual(["session.json"]);
  });

  it("says so when the file isn't one, and never passes it off as signed out", () => {
    path = join(folder, "other.json");
    writeFileSync(path, "{}");
    expect(() => readSession(path)).toThrow("isn't a CommonBoard sign-in");
  });

  it("shares one session between agents: each reads what another wrote", () => {
    const first = sessionStorageIn(path, base);
    const second = sessionStorageIn(path, base);
    first.setItem("session", "old");
    second.setItem("session", "new");
    second.setItem("other", "kept");
    expect(first.getItem("session")).toBe("new");
    first.removeItem("session");
    expect(second.getItem("session")).toBeNull();
    expect(second.getItem("other")).toBe("kept");
  });

  it("goes where it is told, else the person's config folder", () => {
    expect(sessionPath({ COMMONBOARD_SESSION: "/x/s.json" })).toBe("/x/s.json");
    expect(sessionPath({ XDG_CONFIG_HOME: "/conf" })).toBe(join("/conf", "commonboard", "session.json"));
    expect(sessionPath({})).toMatch(/[/\\]\.config[/\\]commonboard[/\\]session\.json$/);
  });
});
