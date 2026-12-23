import { describe, expect, it } from "vitest";
import { gardenSound, KNOCK_AT, SOUND_NAMES, STREAM_SECONDS } from "./garden-sounds";

/** The same numbers every time, so a failure can be looked at again. */
function dice(seed: number) {
  return () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return seed / 4_294_967_296;
  };
}

function loudness(samples: Float32Array): number {
  return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
}

describe.each(SOUND_NAMES)("the sound of %s", (name) => {
  const { samples, rate } = gardenSound(name, dice(7));

  it("can be heard, and never goes past full scale", () => {
    expect(loudness(samples)).toBeGreaterThan(0.02);
    expect(loudness(samples)).toBeLessThan(0.12);
    expect(samples.every((value) => Math.abs(value) <= 1)).toBe(true);
  });

  it("runs from its end into its start without a click", () => {
    let biggest = 0;
    for (let i = 1; i < samples.length; i += 1) biggest = Math.max(biggest, Math.abs(samples[i]! - samples[i - 1]!));
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThanOrEqual(biggest);
  });

  it("is as loud across the seam as elsewhere", () => {
    const half = rate / 2;
    const seam = loudness(Float32Array.from([...samples.slice(-half), ...samples.slice(0, half)]));
    expect(seam).toBeGreaterThan(loudness(samples) * 0.4);
    expect(seam).toBeLessThan(loudness(samples) * 2);
  });
});

it("knocks the bamboo once in the stream's loop, when it says it does", () => {
  const { samples, rate } = gardenSound("stream", dice(3));
  expect(samples.length / rate).toBe(STREAM_SECONDS);
  const window = rate / 20;
  const loud = Array.from({ length: STREAM_SECONDS * 20 }, (_, n) => loudness(samples.slice(n * window, (n + 1) * window)));
  const loudest = loud.indexOf(Math.max(...loud));
  expect(loudest / 20).toBeCloseTo(KNOCK_AT, 1);
});
