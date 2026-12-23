import { expect, it } from "vitest";
import { freeName } from "./free-name";

it("adds the first number that makes the name free, whatever its case", () => {
  expect(freeName("New column", [])).toBe("New column");
  expect(freeName("New column", ["new column", "New column 3"])).toBe("New column 2");
  expect(freeName("New column", ["New column", "New column 2"])).toBe("New column 3");
});
