import { at } from "@/components/pixel-art/garden-scene";

/** The piece of open sky the fireworks have, between the heading and the moon, in art pixels. */
const [LEFT, TOP, WIDTH, HEIGHT] = [238, 0, 122, 42];
/** How far below its burst a shell first shows, on its way up. */
const CLIMB = 14;

/** A shell: where it opens, how wide, and its colours from the outside in. */
type Shell = { x: number; y: number; reach: number; outer: string; inner: string };

const SHELLS: Shell[] = [
  { x: 43, y: 12, reach: 11, outer: "#f2c879", inner: "#fff1cf" },
  { x: 72, y: 10, reach: 9, outer: "#e98c7d", inner: "#ffd9c9" },
  { x: 101, y: 20, reach: 11, outer: "#9dbde6", inner: "#e6f0ff" },
];

/** `count` sparks round a shell's middle at `radius`, each on a whole pixel, as one path. */
function sparks({ x, y }: Shell, radius: number, count: number, fallen = 0): string {
  let path = "";
  for (let n = 0; n < count; n++) {
    const angle = (2 * Math.PI * n) / count;
    path += `M${Math.round(x + radius * Math.cos(angle))} ${Math.round(y + radius * Math.sin(angle)) + fallen}h1v1h-1z`;
  }
  return path;
}

/** A shell's four drawings: the spark going up, just open, full, and the embers coming down. */
const DRAWN = SHELLS.map((shell) => ({
  ...shell,
  rising: `M${shell.x} ${shell.y}h1v3h-1z`,
  opening: sparks(shell, 2, 8) + sparks(shell, shell.reach - 5, 12),
  full: sparks(shell, shell.reach, 16) + sparks(shell, shell.reach - 2, 16),
  heart: sparks(shell, shell.reach - 6, 8) + `M${shell.x} ${shell.y}h1v1h-1z`,
  falling: sparks(shell, shell.reach, 16, 2) + sparks(shell, shell.reach - 4, 8, 3),
}));

/**
 * Fireworks over the garden, after dark on the last night of the year and the first: three shells,
 * one at a time. living-garden.css shows each one's drawings in turn. With less motion asked for,
 * they stay open.
 */
export function Fireworks() {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      shapeRendering="crispEdges"
      className="lg-fireworks"
      style={at(LEFT, TOP, WIDTH, HEIGHT)}
    >
      {DRAWN.map(({ x, outer, inner, rising, opening, full, heart, falling }, n) => (
        <g key={x} style={{ "--lg-wait": `${n * 4}s`, "--lg-climb": `${CLIMB}px` } as React.CSSProperties}>
          <path className="lg-rising" d={rising} fill={inner} />
          <path className="lg-opening" d={opening} fill={inner} />
          <g className="lg-full">
            <path d={full} fill={outer} />
            <path d={heart} fill={inner} />
          </g>
          <path className="lg-falling" d={falling} fill={outer} />
        </g>
      ))}
    </svg>
  );
}
