import { describe, expect, it } from "vitest";
import { isRefusal } from "./refusal";

describe("isRefusal", () => {
  it("knows the database's refusals written for people", () => {
    for (const code of ["22023", "P0002", "55000"]) {
      expect(isRefusal({ code, message: "My Day holds three." })).toBe(true);
    }
  });

  it("leaves every other failure to be logged", () => {
    expect(isRefusal({ code: "42501", message: "permission denied for table cards" })).toBe(false);
    expect(isRefusal({ code: "22023" })).toBe(false);
    expect(isRefusal(new Error("fetch failed"))).toBe(false);
    expect(isRefusal(null)).toBe(false);
    expect(isRefusal("22023")).toBe(false);
  });
});
