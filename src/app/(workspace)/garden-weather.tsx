import { at } from "@/components/pixel-art/garden-scene";
import { chance, type Falling } from "@/lib/home/garden-life";

/** How far a sheet of rain falls before it starts again, in art pixels: a little more than the stage. */
const SHEET = 84;

/**
 * What falls, as three sheets at three speeds rather than a piece for every drop: each sheet is one
 * drawing, its drops scattered over the stage and again a sheet's height above, so it can fall
 * by that height and begin again without a seam.
 */
const FALLS: Record<Falling, { drops: number; tall: number; seconds: readonly number[] }> = {
  rain: { drops: 15, tall: 3, seconds: [1, 1.1, 1.25] },
  snow: { drops: 13, tall: 1, seconds: [21, 26, 32] },
};

function sheet(what: Falling, n: number): string {
  const { drops, tall } = FALLS[what];
  return Array.from({ length: drops }, (_, drop) => {
    const x = Math.floor(chance(what, n, drop, "across") * 480);
    const y = Math.floor(chance(what, n, drop, "down") * SHEET);
    return [y, y + SHEET].map((top) => `M${x} ${top}h1v${tall}h-1z`).join("");
  }).join("");
}

const SHEETS: Record<Falling, string[]> = {
  rain: FALLS.rain.seconds.map((_, n) => sheet("rain", n)),
  snow: FALLS.snow.seconds.map((_, n) => sheet("snow", n)),
};

/** Where drops land on the pond, each ring with its own delay. */
const LANDINGS: [x: number, y: number, delay: string][] = [
  [212, 64, "-0.2s"],
  [226, 66, "-1.1s"],
  [241, 63, "-1.7s"],
  [252, 66, "-0.7s"],
  [262, 65, "-2.2s"],
];

/** A shower crossing Home's garden, rain or a light snow, drawn on the garden's own pixels. */
export function Shower({ falls }: { falls: Falling }) {
  return (
    <span className={`lg-${falls} zs-group`}>
      {SHEETS[falls].map((drops, n) => (
        <span key={n} className="lg-sheet" style={at(0, -SHEET, 480, SHEET * 2)}>
          <svg
            viewBox={`0 0 480 ${SHEET * 2}`}
            shapeRendering="crispEdges"
            className="block size-full"
            style={{ animationDuration: `${FALLS[falls].seconds[n]}s` }}
          >
            <path d={drops} fill="currentColor" />
          </svg>
        </span>
      ))}
      {falls === "rain" &&
        LANDINGS.map(([x, y, delay]) => (
          <span
            key={x}
            className="zs-ring"
            style={{ ...at(x, y, 8, 3), animationDuration: "2.6s", animationDelay: delay }}
          />
        ))}
    </span>
  );
}

/** Rain down a whole page rather than the garden's stage: the same three sheets, each a tile. */
export function Downpour() {
  return (
    <span aria-hidden="true" className="lg-rain lg-downpour">
      {FALLS.rain.seconds.map((seconds, n) => (
        <svg key={n} style={{ animationDuration: `${seconds}s` }}>
          <defs>
            <pattern id={`downpour-${n}`} width={480} height={SHEET} patternUnits="userSpaceOnUse" patternTransform="scale(3)">
              <path d={SHEETS.rain[n]} fill="currentColor" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#downpour-${n})`} />
        </svg>
      ))}
    </span>
  );
}

/** Lines of mist low over the garden: how high each lies, how thick it is, and its own slow pace. */
const MIST: [y: number, thick: number, duration: string, delay: string][] = [
  [38, 1, "150s", "-20s"],
  [42, 2, "190s", "-90s"],
  [46, 2, "130s", "-50s"],
  [51, 3, "210s", "-10s"],
  [58, 2, "170s", "-120s"],
];

export function Mist() {
  return MIST.map(([y, thick, animationDuration, animationDelay]) => (
    <span
      key={y}
      className="zs-mist lg-mist-line"
      style={{ top: `calc(var(--u) * ${y})`, height: `calc(var(--u) * ${thick})`, animationDuration, animationDelay }}
    />
  ));
}
