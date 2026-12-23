/**
 * The garden's sounds, worked out sample by sample, so there is no recording to load or license.
 * Each is one loop whose end runs into its own start. They are made at rates well under a
 * recording's: rain on leaves has little above ten kilohertz, and a stream less.
 */
export const SOUND_NAMES = ["rain", "stream", "wind", "crickets"] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

export type Loop = { samples: Float32Array<ArrayBuffer>; rate: number };

/** How long the stream's loop is, and when in it the bamboo spout tips and knocks on its stone. */
export const STREAM_SECONDS = 24;
export const KNOCK_AT = 15;

/**
 * How far into a loop of this many seconds the clock is now. Loops start from here, so what is
 * drawn to go with one can keep time with it by the same clock.
 */
export function loopSecond(seconds: number, now = Date.now()): number {
  return (now / 1000) % seconds;
}

/** How the end of a loop is folded into its start. */
const SEAM_SECONDS = 0.5;

/** How loud each is on the whole: a cricket is a small thing beside a shower. */
const LOUDNESS: Record<SoundName, number> = { rain: 0.09, stream: 0.085, wind: 0.1, crickets: 0.03 };

type Random = () => number;

/** One sound's loop. `random` gives numbers from 0 to 1, as Math.random does. */
export function gardenSound(name: SoundName, random: Random = Math.random): Loop {
  const loop = { rain, stream, wind, crickets }[name](random);
  return { ...loop, samples: evened(loop.samples, LOUDNESS[name]) };
}

/** A steady hush, with single drops landing near and far. */
function rain(random: Random): Loop {
  const rate = 32_000;
  const samples = looped(rate, 16, random, () => {
    const soft = lowPass(rate, 4200);
    const thin = lowPass(rate, 600);
    const roof = lowPass(rate, 220);
    return (noise) => {
      const hush = soft(noise);
      return (hush - thin(hush)) * 0.9 + roof(noise) * 1.6;
    };
  });
  for (let drop = 0; drop < 16 * 70; drop += 1) {
    const near = random() ** 4;
    addTone(samples, rate, {
      at: random() * 16,
      from: 1500 + random() * 3800,
      to: 1200 + random() * 2600,
      seconds: 0.006 + random() * 0.02,
      level: 0.05 + near * 0.5,
    });
  }
  return { samples, rate };
}

/** Water over stones: a low rush, bubbles rising through it, and the bamboo spout once a loop. */
function stream(random: Random): Loop {
  const rate = 22_050;
  const samples = looped(rate, STREAM_SECONDS, random, () => {
    const upper = lowPass(rate, 1300);
    const lower = lowPass(rate, 320);
    return (noise, turn) => {
      const rush = upper(noise);
      return (rush - lower(rush)) * (1 + 0.25 * wave(turn, 3) + 0.15 * wave(turn, 7));
    };
  });
  for (let bubble = 0; bubble < STREAM_SECONDS * 16; bubble += 1) {
    const from = 320 + random() * 760;
    addTone(samples, rate, {
      at: random() * STREAM_SECONDS,
      from,
      to: from * (1.15 + random() * 0.5),
      seconds: 0.04 + random() * 0.09,
      level: 0.04 + random() ** 3 * 0.3,
    });
  }
  // Hollow bamboo on stone: a low note and a dry one over it, then a small bounce.
  for (const [after, level] of [
    [0, 1],
    [0.17, 0.3],
  ] as const) {
    addTone(samples, rate, { at: KNOCK_AT + after, from: 590, to: 560, seconds: 0.16, level: 0.9 * level });
    addTone(samples, rate, { at: KNOCK_AT + after, from: 1420, to: 1380, seconds: 0.05, level: 0.45 * level });
  }
  return { samples, rate };
}

/** Wind through the bamboo: gusts that rise in pitch as they rise in strength, and dry leaves. */
function wind(random: Random): Loop {
  const rate = 22_050;
  const samples = looped(rate, 30, random, () => {
    const body = bandPass(rate);
    const low = lowPass(rate, 2600);
    return (noise, turn) => {
      const gust = 0.5 + 0.24 * wave(turn, 2) + 0.16 * wave(turn, 5) + 0.1 * wave(turn, 9);
      const leaves = noise - low(noise);
      return body(noise, 240 + 460 * gust) * (0.25 + gust) + leaves * 0.09 * gust ** 3;
    };
  });
  return { samples, rate };
}

/** A summer night: two crickets, each keeping its own time, over a very faint hush. */
function crickets(random: Random): Loop {
  const rate = 22_050;
  const seconds = 20;
  const samples = looped(rate, seconds, random, () => {
    const hush = lowPass(rate, 500);
    return (noise) => hush(noise) * 0.12;
  });
  for (const { pitch, chirps, level, late } of [
    { pitch: 4250, chirps: 32, level: 0.5, late: 0 },
    { pitch: 4720, chirps: 25, level: 0.22, late: 0.31 },
  ]) {
    for (let chirp = 0; chirp < chirps; chirp += 1) {
      const loud = level * (0.7 + 0.3 * random());
      for (let pulse = 0; pulse < 4; pulse += 1) {
        const at = late + (chirp * seconds) / chirps + pulse * 0.026;
        addTone(samples, rate, { at, from: pitch, to: pitch, seconds: 0.02, level: loud * (0.6 + pulse * 0.13) });
      }
    }
  }
  return { samples, rate };
}

/** A wave that goes round a whole number of times in a loop, so it ends where it began. */
function wave(turn: number, times: number): number {
  return Math.sin(turn * times * 2 * Math.PI + times);
}

/**
 * Noise shaped into a loop. A little more than the loop is made, and what runs past the end is
 * folded over the start, so the two meet without a click.
 */
function looped(
  rate: number,
  seconds: number,
  random: Random,
  shape: () => (noise: number, turn: number) => number,
): Float32Array<ArrayBuffer> {
  const length = rate * seconds;
  const seam = Math.round(rate * SEAM_SECONDS);
  const samples = new Float32Array(length);
  const next = shape();
  for (let i = 0; i < length + seam; i += 1) {
    const value = next(random() * 2 - 1, i / length);
    if (i < seam) samples[i] = value * Math.sqrt(i / seam);
    else if (i < length) samples[i] = value;
    else samples[i - length]! += value * Math.sqrt(1 - (i - length) / seam);
  }
  return samples;
}

/** Adds one short note that dies away, carrying over into the loop's start when it runs past the end. */
function addTone(
  samples: Float32Array,
  rate: number,
  { at, from, to, seconds, level }: { at: number; from: number; to: number; seconds: number; level: number },
) {
  const start = Math.round(at * rate);
  const length = Math.round(seconds * rate * 2);
  const attack = Math.min(length / 8, rate * 0.002);
  let angle = 0;
  for (let i = 0; i < length; i += 1) {
    const gone = i / length;
    angle += (2 * Math.PI * (from + (to - from) * gone)) / rate;
    const swell = Math.min(1, i / attack);
    samples[(start + i) % samples.length]! += Math.sin(angle) * level * swell * Math.exp(-5 * gone) * (1 - gone);
  }
}

function lowPass(rate: number, cutoff: number) {
  const step = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
  let held = 0;
  return (value: number) => (held += step * (value - held));
}

/** Lets one band of pitch through, and the band can move as it plays. */
function bandPass(rate: number) {
  let low = 0;
  let band = 0;
  return (value: number, centre: number) => {
    const step = 2 * Math.sin((Math.PI * centre) / rate);
    low += step * band;
    band += step * (value - low - band * 0.55);
    return band;
  };
}

/** Brings a loop to a loudness, with its loudest moments rounded off rather than cut. */
function evened(samples: Float32Array<ArrayBuffer>, loudness: number): Float32Array<ArrayBuffer> {
  let sum = 0;
  for (const value of samples) sum += value * value;
  const gain = loudness / Math.sqrt(sum / samples.length);
  return samples.map((value) => Math.tanh(value * gain));
}
