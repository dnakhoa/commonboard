import { describe, expect, it } from "vitest";
import { lightFor, skyFor } from "./sky";

describe("skyFor", () => {
  // Wall-clock times in Melbourne in December are UTC+11 (daylight time).
  const melbourne = (time: string) => new Date(`2026-12-09T${time}+11:00`);

  it("is morning from 05:00 until the end of 16:59", () => {
    expect(skyFor(melbourne("05:00:00"), "Australia/Melbourne")).toBe("morning");
    expect(skyFor(melbourne("12:00:00"), "Australia/Melbourne")).toBe("morning");
    expect(skyFor(melbourne("16:59:59"), "Australia/Melbourne")).toBe("morning");
  });

  it("is dusk from 17:00 until the end of 19:59", () => {
    expect(skyFor(melbourne("17:00:00"), "Australia/Melbourne")).toBe("dusk");
    expect(skyFor(melbourne("19:59:59"), "Australia/Melbourne")).toBe("dusk");
  });

  it("is night from 20:00, through midnight, until the end of 04:59", () => {
    expect(skyFor(melbourne("20:00:00"), "Australia/Melbourne")).toBe("night");
    expect(skyFor(melbourne("23:59:59"), "Australia/Melbourne")).toBe("night");
    expect(skyFor(melbourne("00:00:00"), "Australia/Melbourne")).toBe("night");
    expect(skyFor(melbourne("04:59:59"), "Australia/Melbourne")).toBe("night");
  });

  it("reads the hour in the workspace's time zone, not the server's", () => {
    // 06:30 UTC is 17:30 in Melbourne and 06:30 in London (GMT in December).
    const now = new Date("2026-12-09T06:30:00Z");
    expect(skyFor(now, "Australia/Melbourne")).toBe("dusk");
    expect(skyFor(now, "Europe/London")).toBe("morning");
  });

  it("turns at the same wall-clock boundaries in another time zone", () => {
    // New York in December is UTC−5.
    const newYork = (time: string) => new Date(`2026-12-09T${time}-05:00`);
    expect(skyFor(newYork("04:59:59"), "America/New_York")).toBe("night");
    expect(skyFor(newYork("05:00:00"), "America/New_York")).toBe("morning");
    expect(skyFor(newYork("16:59:59"), "America/New_York")).toBe("morning");
    expect(skyFor(newYork("17:00:00"), "America/New_York")).toBe("dusk");
    expect(skyFor(newYork("19:59:59"), "America/New_York")).toBe("dusk");
    expect(skyFor(newYork("20:00:00"), "America/New_York")).toBe("night");
  });
});

describe("lightFor", () => {
  const melbourne = (time: string) => new Date(`2026-12-09T${time}+11:00`);
  const at = (time: string) => lightFor(melbourne(time), "Australia/Melbourne");

  it("splits the morning sky into dawn until 08:00, then day", () => {
    expect(at("04:59:59")).toBe("night");
    expect(at("05:00:00")).toBe("dawn");
    expect(at("07:59:59")).toBe("dawn");
    expect(at("08:00:00")).toBe("day");
    expect(at("16:59:59")).toBe("day");
  });

  it("is dusk and night when the sky is", () => {
    expect(at("17:00:00")).toBe("dusk");
    expect(at("19:59:59")).toBe("dusk");
    expect(at("20:00:00")).toBe("night");
    expect(at("00:00:00")).toBe("night");
  });
});
