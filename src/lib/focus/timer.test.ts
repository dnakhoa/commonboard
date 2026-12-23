import { describe, expect, it } from "vitest";
import { clock, finishTimer, pauseTimer, readTimer, resumeTimer, startTimer, timeLeft } from "./timer";

const MINUTE = 60_000;
const card = { id: "1", title: "Pick the seating plan" };

describe("the focus timer", () => {
  it("runs a focus for twenty-five minutes and a break for five", () => {
    expect(timeLeft(startTimer("focus", card, 0), 0)).toBe(25 * MINUTE);
    expect(timeLeft(startTimer("break", card, 0), 2 * MINUTE)).toBe(3 * MINUTE);
  });

  it("shows all of its time until the clock has been read", () => {
    expect(timeLeft(startTimer("focus", card, 1000), null)).toBe(25 * MINUTE);
  });

  it("never shows less than nothing, or more than it started with", () => {
    const timer = startTimer("focus", null, 10 * MINUTE);
    expect(timeLeft(timer, 90 * MINUTE)).toBe(0);
    expect(timeLeft(timer, 0)).toBe(25 * MINUTE);
  });

  it("keeps what is left while it is paused", () => {
    const paused = pauseTimer(startTimer("focus", card, 0), 10 * MINUTE);
    expect(timeLeft(paused, 60 * MINUTE)).toBe(15 * MINUTE);
    const again = resumeTimer(paused, 60 * MINUTE);
    expect(timeLeft(again, 61 * MINUTE)).toBe(14 * MINUTE);
  });

  it("pauses once and resumes once", () => {
    const paused = pauseTimer(startTimer("focus", card, 0), MINUTE);
    expect(pauseTimer(paused, 9 * MINUTE)).toEqual(paused);
    const running = resumeTimer(paused, 0);
    expect(resumeTimer(running, 9 * MINUTE)).toEqual(running);
  });

  it("doesn't start again once it has finished", () => {
    const finished = finishTimer(startTimer("focus", card, 0));
    expect(resumeTimer(finished, MINUTE)).toEqual(finished);
    expect(timeLeft(finished, MINUTE)).toBe(0);
  });
});

describe("readTimer", () => {
  it("reads back a kept timer", () => {
    const timer = startTimer("focus", card, 5);
    expect(readTimer(JSON.stringify(timer))).toEqual(timer);
  });

  it.each([null, "", "{", "null", "{}"])("finds no timer in %s", (kept) => {
    expect(readTimer(kept)).toBeNull();
  });
});

it.each([
  [25 * MINUTE, "25:00"],
  [61_000, "1:01"],
  [999, "0:01"],
  [0, "0:00"],
])("shows %i ms as %s", (ms, shown) => {
  expect(clock(ms)).toBe(shown);
});
