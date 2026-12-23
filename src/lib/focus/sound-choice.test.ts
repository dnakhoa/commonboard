import { describe, expect, it } from "vitest";
import { readSoundChoice, withSound } from "./sound-choice";

describe("readSoundChoice", () => {
  it("starts silent", () => {
    expect(readSoundChoice(null)).toEqual({ on: [], volume: 0.6, hushed: false });
  });

  it("reads back what was kept", () => {
    const kept = { on: ["rain", "wind"], volume: 0.3, hushed: true };
    expect(readSoundChoice(JSON.stringify(kept))).toEqual(kept);
  });

  it.each(["not json", "null", '"rain"', '{"on":"rain","volume":"loud"}'])("takes %s as silence", (kept) => {
    expect(readSoundChoice(kept)).toEqual({ on: [], volume: 0.6, hushed: false });
  });

  it("leaves out a sound it doesn't know, and a volume past the end", () => {
    expect(readSoundChoice('{"on":["rain","thunder"],"volume":7}')).toEqual({ on: ["rain"], volume: 1, hushed: false });
  });
});

describe("withSound", () => {
  const silent = readSoundChoice(null);

  it("turns a sound on, and off again", () => {
    const rain = withSound(silent, "rain");
    expect(rain.on).toEqual(["rain"]);
    expect(withSound(rain, "rain").on).toEqual([]);
  });

  it("lets a hushed sound be heard again rather than turning it off", () => {
    const hushed = { ...withSound(silent, "rain"), hushed: true };
    expect(withSound(hushed, "rain")).toEqual({ ...silent, on: ["rain"] });
  });
});
