import { describe, expect, it } from "vitest";
import { readShared, shorten } from "./shared";

describe("readShared", () => {
  it("uses the shared title and keeps the shared web link", () => {
    expect(readShared({ title: "A paper", text: "", url: "https://example.com/paper" })).toMatchObject({
      title: "A paper",
      link: "https://example.com/paper",
      linkTitle: "A paper",
    });
  });

  it("takes a link out of shared text before making the title", () => {
    const shared = readShared({ text: "Read this https://example.com/article." });
    expect(shared.title).toBe("Read this");
    expect(shared.link).toBe("https://example.com/article");
  });

  it("shortens titles to the card limit", () => {
    expect(shorten("x".repeat(201))).toHaveLength(200);
    expect(shorten("x".repeat(201)).endsWith("…")).toBe(true);
  });
});
