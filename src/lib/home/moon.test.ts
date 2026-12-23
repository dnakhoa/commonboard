import { describe, expect, it } from "vitest";
import { moonAngle, moonAt, moonFace } from "./moon";

/** Degrees between two angles, the short way round. */
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("moonAngle", () => {
  it.each([
    ["2024-04-08T18:21Z", 0], // the new moon that eclipsed the sun over North America
    ["2026-08-12T17:37Z", 0], // and the one over Spain
    ["2026-03-03T11:38Z", 180],
    ["2026-12-24T01:28Z", 180],
  ])("at %s it is at %i degrees", (instant, angle) => {
    // Half a degree is an hour of the moon's month.
    expect(apart(moonAngle(new Date(instant)), angle)).toBeLessThan(0.5);
  });
});

describe("moonFace", () => {
  const faceOn = (instant: string) => moonFace(moonAt(new Date(instant)));

  it("is full on the right nights, and not a week either side", () => {
    expect(faceOn("2026-12-24T09:00Z")).toBe("full");
    expect(faceOn("2026-12-16T09:00Z")).toBe("half");
    expect(faceOn("2026-12-31T09:00Z")).toBe("half");
  });

  it("isn't drawn when it is new", () => expect(faceOn("2026-12-09T01:00Z")).toBeNull());

  it("grows to full, then shrinks", () => {
    expect(moonAt(new Date("2026-12-20T09:00Z")).waxing).toBe(true);
    expect(moonAt(new Date("2026-12-28T09:00Z")).waxing).toBe(false);
    expect(faceOn("2026-12-20T09:00Z")).toBe("gibbous");
  });
});
