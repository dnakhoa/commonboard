import { describe, expect, it } from "vitest";
import { postcardLine, yearAgo, yearAgoDays } from "./on-this-day";

describe("yearAgo", () => {
  it("is the same date one year back", () => {
    expect(yearAgo("2026-12-09")).toBe("2025-12-09");
    expect(yearAgo("2027-01-01")).toBe("2026-01-01");
  });

  it("sends 29 Feb to 28 Feb when last year had no 29 Feb", () => {
    expect(yearAgo("2028-02-29")).toBe("2027-02-28");
  });
});

describe("yearAgoDays", () => {
  it("is the one day a year back", () => {
    expect(yearAgoDays("2026-12-09")).toEqual(["2025-12-09"]);
    expect(yearAgoDays("2030-02-28")).toEqual(["2029-02-28"]);
  });

  it("brings last year's 29 Feb along on 28 Feb of a year without one, so it isn't lost", () => {
    expect(yearAgoDays("2029-02-28")).toEqual(["2028-02-28", "2028-02-29"]);
  });
});

describe("postcardLine", () => {
  it("says when and where the card was finished", () => {
    expect(postcardLine({ finishedOn: "2025-12-09", boardName: "Personal to-dos" }, 1)).toBe(
      "Finished 9 Dec 2025 · Personal to-dos",
    );
  });

  it("counts the other cards finished that day", () => {
    expect(postcardLine({ finishedOn: "2028-02-29", boardName: "Home" }, 3)).toBe(
      "Finished 29 Feb 2028 · Home · and 2 more",
    );
  });
});
