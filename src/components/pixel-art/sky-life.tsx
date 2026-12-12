import type { Sky } from "@/lib/theme/sky";
import { PixelSprite } from "./pixel-sprite";
import { bird, cloud } from "./sprites";

/**
 * The sky's quiet life, drawn inside its own sky layer (sky-shell.tsx puts this inside each
 * layer, so it crossfades with the sky rather than switching on its own): clouds drift across
 * the morning, two birds cross at dusk on their way home, fireflies come out at night. All of
 * it is pixel art from sprites.ts, moved by globals.css. None of it is above the window — it
 * stays behind the glass, where the frost softens it into weather. Times and delays are set
 * inline per piece; negative delays place some part-way across, so the sky is already lived-in
 * when the page first shows instead of everything streaming in from one edge.
 */
export function SkyLife({ sky }: { sky: Sky }) {
  if (sky === "morning") return <MorningLife />;
  if (sky === "dusk") return <DuskLife />;
  return <NightLife />;
}

/** The morning: three clouds at three heights and speeds, and a pair of birds crossing. */
function MorningLife() {
  return (
    <>
      <span
        aria-hidden="true"
        className="sky-drift opacity-90"
        style={{ top: "4%", animationDuration: "130s", animationDelay: "-36s" }}
      >
        <PixelSprite sprite={cloud} className="size-24" />
      </span>
      <span
        aria-hidden="true"
        className="sky-drift opacity-75"
        style={{ top: "15%", animationDuration: "95s", animationDelay: "-62s" }}
      >
        <PixelSprite sprite={cloud} className="size-16" />
      </span>
      <span
        aria-hidden="true"
        className="sky-drift opacity-60"
        style={{ top: "24%", animationDuration: "160s", animationDelay: "-104s" }}
      >
        <PixelSprite sprite={cloud} className="size-24" />
      </span>
      <Bird top="18%" duration="46s" delay="-8s" size="size-16" />
      <Bird top="21%" duration="46s" delay="-10.5s" size="size-8" />
    </>
  );
}

/** The dusk: one dim cloud, and one slow bird heading home. */
function DuskLife() {
  return (
    <>
      <span
        aria-hidden="true"
        className="sky-drift opacity-35"
        style={{ top: "8%", animationDuration: "150s", animationDelay: "-45s" }}
      >
        <PixelSprite sprite={cloud} className="size-16" />
      </span>
      <Bird top="26%" duration="58s" delay="-24s" size="size-8" />
    </>
  );
}

/** One bird: the crossing on the outer span, the bob on the inner, the flap inside the sprite. */
function Bird({ top, duration, delay, size }: { top: string; duration: string; delay: string; size: string }) {
  return (
    <span aria-hidden="true" className="sky-bird" style={{ top, animationDuration: duration, animationDelay: delay }}>
      <span className="sky-bob">
        <PixelSprite sprite={bird} className={size} />
      </span>
    </span>
  );
}

/**
 * The night: fireflies, and nothing else. Each wanders a few pixels of its own (alternating, so
 * they return rather than drift off) and pulses its light out of step with the others. The stars
 * are already on the night layer itself, breathing together (globals.css).
 */
const FIREFLIES: { left: string; top: string; path: string; blink: string; delay: string }[] = [
  { left: "9%", top: "22%", path: "14s", blink: "6.2s", delay: "-2s" },
  { left: "22%", top: "58%", path: "11s", blink: "4.8s", delay: "-1s" },
  { left: "38%", top: "34%", path: "17s", blink: "7s", delay: "-4s" },
  { left: "55%", top: "16%", path: "12s", blink: "5.4s", delay: "-3s" },
  { left: "68%", top: "62%", path: "15s", blink: "6.6s", delay: "-5s" },
  { left: "84%", top: "40%", path: "13s", blink: "5.8s", delay: "-0.5s" },
];

function NightLife() {
  return (
    <>
      {FIREFLIES.map((fly) => (
        <span
          key={`${fly.left}-${fly.top}`}
          aria-hidden="true"
          className="sky-firefly"
          style={{
            left: fly.left,
            top: fly.top,
            ["--firefly-path" as string]: fly.path,
            ["--firefly-blink" as string]: fly.blink,
            animationDelay: fly.delay,
          }}
        />
      ))}
    </>
  );
}
