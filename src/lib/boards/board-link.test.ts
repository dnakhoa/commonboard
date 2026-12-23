import { describe, expect, it } from "vitest";
import { boardCodeFromSlug, boardPath, cardPath } from "./board-link";

describe("a board's link", () => {
  it("reads as the board's name followed by its code", () => {
    expect(boardPath({ name: "Spring campaign", code: "c3f9e2ab" })).toBe(
      "/b/spring-campaign-c3f9e2ab",
    );
  });

  it("opens one card on it", () => {
    expect(cardPath({ name: "Spring campaign", code: "c3f9e2ab" }, "card-1")).toBe("/b/spring-campaign-c3f9e2ab?card=card-1");
  });

  it("keeps only plain letters and digits from the name", () => {
    expect(boardPath({ name: "Café & Bánh mì: Q3 / 2027!", code: "a1b2c3d4" })).toBe(
      "/b/cafe-banh-mi-q3-2027-a1b2c3d4",
    );
    expect(boardPath({ name: "Đà Nẵng office", code: "a1b2c3d4" })).toBe(
      "/b/da-nang-office-a1b2c3d4",
    );
  });

  it("is just the code when the name has nothing to keep", () => {
    expect(boardPath({ name: "日本語 ✨", code: "a1b2c3d4" })).toBe("/b/a1b2c3d4");
  });

  it("keeps a long name's link short", () => {
    const path = boardPath({ name: "word ".repeat(30), code: "a1b2c3d4" });

    expect(path.length).toBeLessThanOrEqual("/b/".length + 48 + 1 + 8);
    expect(path).toMatch(/^\/b\/word(-word)*-a1b2c3d4$/);
  });

  it("finds the board by its code whatever the name part says", () => {
    expect(boardCodeFromSlug("spring-campaign-c3f9e2ab")).toBe("c3f9e2ab");
    expect(boardCodeFromSlug("an-old-name-c3f9e2ab")).toBe("c3f9e2ab");
    expect(boardCodeFromSlug("c3f9e2ab")).toBe("c3f9e2ab");
  });

  it("finds no code in a link that can't hold one", () => {
    expect(boardCodeFromSlug("spring-campaign")).toBeNull();
    expect(boardCodeFromSlug("")).toBeNull();
    expect(boardCodeFromSlug("spring-C3F9E2AB")).toBeNull();
  });
});
