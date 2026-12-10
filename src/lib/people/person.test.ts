import { describe, expect, it } from "vitest";
import { cleanName, personFromClaims } from "./person";

describe("who the signed-in person is", () => {
  it("uses the name they gave, and its first letter for the avatar", () => {
    const me = personFromClaims({ email: "khoa@example.com", user_metadata: { display_name: "khoa" } });
    expect(me).toEqual({ email: "khoa@example.com", name: "khoa", initial: "K" });
  });

  it("has no name until they give one, and takes the initial from the email", () => {
    expect(personFromClaims({ email: "mai.tran@example.com" })).toEqual({
      email: "mai.tran@example.com",
      name: null,
      initial: "M",
    });
    expect(personFromClaims({ email: "mai@example.com", user_metadata: { display_name: "  " } }).name).toBeNull();
  });
});

describe("a name someone types", () => {
  it("is trimmed and squeezed", () => {
    expect(cleanName("  Khoa   Doan ")).toEqual({ name: "Khoa Doan" });
  });

  it("is refused when blank or longer than 40 characters", () => {
    expect(cleanName("   ")).toEqual({ reason: "Type the name you'd like to be called." });
    expect(cleanName("x".repeat(41))).toEqual({ reason: "Keep your name to 40 characters." });
  });
});
