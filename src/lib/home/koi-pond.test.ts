import { describe, expect, it } from "vitest";
import { createKoiPond, onWater, POND_HEIGHT, POND_WIDTH } from "./koi-pond";

/** How many pixels of the pond are painted at all. */
const painted = (pixels: Uint8ClampedArray) => pixels.filter((_, i) => i % 4 === 3 && pixels[i] > 0).length;

describe("the koi pond on Home's rail", () => {
  it("opens with four koi already in the water, and paints them", () => {
    const pond = createKoiPond(7);
    expect(pond.pixels).toHaveLength(POND_WIDTH * POND_HEIGHT * 4);
    expect(pond.heads()).toHaveLength(4);
    for (const [x, y] of pond.heads()) expect(onWater(x, y)).toBe(true);
    expect(painted(pond.pixels)).toBeGreaterThan(200);
  });

  it("keeps every koi in the water however long they swim", () => {
    for (const seed of [1, 7, 99, 123456, 20261214]) {
      const pond = createKoiPond(seed);
      for (let i = 0; i < 3000; i++) {
        pond.step();
        for (const [x, y] of pond.heads()) expect(onWater(x, y, 2)).toBe(true);
      }
    }
  });

  it("swims the same way from the same seed, and differently from another", () => {
    const swim = (seed: number) => {
      const pond = createKoiPond(seed);
      for (let i = 0; i < 100; i++) pond.step();
      return pond.heads();
    };
    expect(swim(7)).toEqual(swim(7));
    expect(swim(7)).not.toEqual(swim(8));
  });

  it("paints only on the water, never over the bank", () => {
    const pond = createKoiPond(7);
    for (let i = 0; i < 300; i++) pond.step();
    pond.touch(20, 30);
    for (let i = 0; i < 20; i++) pond.step();
    pond.draw();
    // A koi's head keeps two art pixels in from the rim; its body is three wide either side.
    for (let y = 0; y < POND_HEIGHT; y++) {
      for (let x = 0; x < POND_WIDTH; x++) {
        if (pond.pixels[(y * POND_WIDTH + x) * 4 + 3] > 0) expect(onWater(x, y, -3)).toBe(true);
      }
    }
  });

  it("ripples and calls the koi over when the water is touched", () => {
    const calm = createKoiPond(7);
    const touched = createKoiPond(7);
    expect(touched.touch(43, 58)).toBe(true);
    for (const pond of [calm, touched]) {
      for (let i = 0; i < 40; i++) pond.step();
    }
    const near = (pond: typeof calm) =>
      pond.heads().reduce((sum, [x, y]) => sum + Math.hypot(x - 43, y - 58), 0);
    expect(touched.heads()).not.toEqual(calm.heads());
    expect(near(touched)).toBeLessThan(near(calm));
  });

  it("ignores a touch on the bank", () => {
    const calm = createKoiPond(7);
    const touched = createKoiPond(7);
    expect(touched.touch(2, 2)).toBe(false);
    for (const pond of [calm, touched]) pond.step();
    expect(touched.heads()).toEqual(calm.heads());
  });
});
