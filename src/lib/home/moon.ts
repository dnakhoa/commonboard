// The moon over Home's garden at night: how much of it is lit, worked out from the date alone.

export type Moon = {
  /** How much of its face is lit, 0 (new) to 1 (full). */
  lit: number;
  /** Whether it is growing towards full. */
  waxing: boolean;
};

const J2000 = Date.UTC(2000, 0, 1, 12);
const DAYS_A_CENTURY = 36_525;
const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);

/**
 * How far the moon is past new, in degrees: 0 new, 90 first quarter, 180 full, 270 last quarter.
 * It is the mean angle between the moon and the sun, put right by the largest of the pulls that
 * make the moon run early or late (Meeus, Astronomical Algorithms, chapter 48). That is good to
 * about an hour, where counting months of 29.53 days from a known new moon can be out by more
 * than half a day, enough to draw a full moon on the wrong night.
 */
export function moonAngle(now: Date): number {
  const t = (now.getTime() - J2000) / 86_400_000 / DAYS_A_CENTURY;
  const elongation = 297.8501921 + 445_267.1114034 * t;
  const sun = 357.5291092 + 35_999.0502909 * t;
  const moon = 134.9633964 + 477_198.8675055 * t;
  const angle =
    elongation +
    6.289 * sin(moon) -
    2.1 * sin(sun) +
    1.274 * sin(2 * elongation - moon) +
    0.658 * sin(2 * elongation) +
    0.214 * sin(2 * moon) +
    0.11 * sin(elongation);
  return ((angle % 360) + 360) % 360;
}

export function moonAt(now: Date): Moon {
  const angle = moonAngle(now);
  return { lit: (1 - Math.cos((angle * Math.PI) / 180)) / 2, waxing: angle < 180 };
}

/** The drawings there are of it. No drawing when it is new: those nights have no moon. */
export type MoonFace = "crescent" | "half" | "gibbous" | "full";

/** The drawing nearest to how much is lit. Full lasts three nights or so, as it does to the eye. */
export function moonFace({ lit }: Moon): MoonFace | null {
  if (lit < 0.03) return null;
  if (lit < 0.35) return "crescent";
  if (lit < 0.65) return "half";
  return lit < 0.97 ? "gibbous" : "full";
}
