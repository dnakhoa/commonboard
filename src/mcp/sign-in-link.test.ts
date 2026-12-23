import { describe, expect, it } from "vitest";
import { readSignInAnswer, readSite } from "./sign-in-link";

describe("the answer to the sign-in email", () => {
  it("takes the code, however it was pasted", () => {
    expect(readSignInAnswer(" 123 456 ")).toEqual({ code: "123456" });
    expect(readSignInAnswer("123-456")).toEqual({ code: "123456" });
  });

  it("takes the app's own link and Supabase's default one", () => {
    expect(readSignInAnswer("https://commonboard.example/auth/confirm?token_hash=abc&type=email")).toEqual({ tokenHash: "abc" });
    expect(readSignInAnswer("https://ref.supabase.co/auth/v1/verify?token=def&type=magiclink&redirect_to=x")).toEqual({
      tokenHash: "def",
    });
  });

  it("refuses anything else", () => {
    expect(readSignInAnswer("12345")).toBeNull();
    expect(readSignInAnswer("yes")).toBeNull();
    expect(readSignInAnswer("https://commonboard.example/")).toBeNull();
  });
});

describe("a site's address", () => {
  it("takes it with or without https, and drops the path", () => {
    expect(readSite("commonboard.example")).toBe("https://commonboard.example");
    expect(readSite("https://commonboard.example/b/hiring-0badcafe")).toBe("https://commonboard.example");
  });

  it("allows plain http on this computer only", () => {
    expect(readSite("http://localhost:3000")).toBe("http://localhost:3000");
    expect(readSite("http://commonboard.example")).toBeNull();
  });

  it("refuses what isn't an address", () => {
    expect(readSite("")).toBeNull();
    expect(readSite("not a site")).toBeNull();
  });
});
