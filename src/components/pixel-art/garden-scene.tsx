import Image from "next/image";

/** Where a piece of the garden sits, in art pixels: left, top, width and height on the 480 × 80 stage. */
export function at(x: number, y: number, width: number, height: number): React.CSSProperties {
  const u = (n: number) => `calc(var(--u) * ${n})`;
  return { left: u(x), top: u(y), width: u(width), height: u(height) };
}

/** A piece of pixel art from public/art/zen/ (the garden's are in garden/), drawn at its place's size. */
export function Art({
  name,
  width,
  height,
  className,
  style,
}: {
  name: string;
  width: number;
  height: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <Image
      src={`/art/zen/${name}.svg`}
      width={width}
      height={height}
      alt=""
      unoptimized
      loading="eager"
      draggable={false}
      className={className}
      style={style}
    />
  );
}

/** The garden's times (scripts/pixel-art.mjs writes each drawing that stands in the light once per time). */
const TIMES = ["day", "dawn", "dusk", "night"] as const;

/**
 * A piece of the garden that stands in the light: one drawing per time of day, stacked, and
 * globals.css shows the one the shell's `data-light` names ("The garden keeps time"). `name` is
 * its name in garden/; the day's drawing is garden/<name>, or `day` when it lives elsewhere.
 */
export function Lit({
  name,
  day = `garden/${name}`,
  width,
  height,
  className,
  style,
}: {
  name: string;
  day?: string;
  width: number;
  height: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span className={`zs-lit ${className ?? ""}`} style={style}>
      {TIMES.map((time) => (
        <Art
          key={time}
          name={time === "day" ? day : `garden/${name}-${time}`}
          width={width}
          height={height}
          className={`zs-at-${time}`}
        />
      ))}
    </span>
  );
}

/** Pixels of open water that catch the light now and then, each with its own delay. */
const GLINTS: [x: number, y: number, delay: string][] = [
  [211, 65, "0s"],
  [216, 67, "-2.9s"],
  [223, 64, "-1.2s"],
  [238, 66, "-3.8s"],
  [242, 64, "-0.6s"],
  [244, 67, "-2.2s"],
  [258, 67, "-4.1s"],
  [262, 66, "-1.7s"],
];

/** Fireflies over the garden at night: where each starts, and its delay. */
const FIREFLIES: [x: number, y: number, delay: string][] = [
  [292, 50, "0s"],
  [326, 58, "-4.5s"],
  [372, 47, "-2.2s"],
  [404, 56, "-6.8s"],
];

/** Each petal: where it leaves the cherry tree, its delay and how long it takes to cross. */
const PETALS: [x: number, y: number, delay: string, duration: string][] = [
  [414, 30, "0s", "11s"],
  [430, 24, "-3.5s", "13s"],
  [422, 38, "-6s", "10s"],
  [438, 34, "-8.2s", "12s"],
  [408, 22, "-1.8s", "14s"],
  [428, 40, "-10s", "11.5s"],
];

/**
 * The garden scene (globals.css, "Home in the garden" and "The garden keeps time"): far
 * mountains, mist, hills and the ground with its pond, a bamboo grove that leans in the wind, the
 * sun (the moon at night), two koi and petals, all on one 480 × 80 stage drawn at --u pixels per
 * art pixel. It keeps time: the nearest `data-light` (dawn, day, dusk, night) picks its palette,
 * and after dark the lantern is lit, the pond glints and fireflies come out. `sun` is where the
 * sun stands (the moon takes its place at night). Home's garden brings its own `moon` and its own
 * `ground` with what grows on it; without them the moon is a crescent and the cherry is in
 * blossom. `children` stand on the ground, in front of the grove. It is decoration: hidden from
 * screen readers and never in the pointer's way.
 */
export function GardenScene({
  sun: [sunX, sunY] = [368, 13],
  className = "",
  moon = <Art name="garden/moon" width={16} height={16} className="zs-moon" style={at(sunX + 13, sunY + 3, 16, 16)} />,
  ground = <Lit name="front" width={480} height={80} className="zs-in inset-0" style={{ animationDelay: "0.2s" }} />,
  children,
}: {
  sun?: readonly [x: number, y: number];
  className?: string;
  moon?: React.ReactNode;
  ground?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div aria-hidden="true" className={`zs-stage ${className}`}>
      <span className="zs-day zs-group">
        <span className="zs-glow" style={at(sunX - 29, sunY - 29, 100, 100)} />
        <span className="zs-sun" style={at(sunX, sunY, 42, 42)}>
          <Art name="garden/sun" width={42} height={42} className="block size-full" />
        </span>
      </span>
      {moon}
      <span className="zs-land zs-group">
        <Lit name="far" width={480} height={80} className="zs-in inset-0" />
        <span className="zs-mist" style={{ top: "calc(var(--u) * 50)" }} />
        <span className="zs-mist" style={{ top: "calc(var(--u) * 53)", animationDuration: "170s", animationDelay: "-60s" }} />
        <Lit name="hills" width={480} height={80} className="zs-in inset-0" style={{ animationDelay: "0.1s" }} />
        {ground}
        <span className="zs-glow-lamp" style={at(335, 51, 20, 13)}>
          <Art name="garden/lantern-glow" width={20} height={13} className="block size-full" />
        </span>
        {["zs-foot", "zs-mid", "zs-top"].map((band) => (
          <span key={band} className={band} style={at(438, -1, 44, 64)}>
            <Lit name="grove" width={44} height={64} className="relative block size-full" />
          </span>
        ))}
        <span className="zs-ring" style={at(214, 63, 16, 5)} />
        <span className="zs-ring" style={{ ...at(244, 65, 12, 4), animationDelay: "-3.4s" }} />
        {GLINTS.map(([x, y, delay]) => (
          <span key={`${x}-${y}`} className="zs-glint" style={{ ...at(x, y, 1, 1), animationDelay: delay }} />
        ))}
        <span className="zs-koi-a" style={at(208, 65, 6, 3)}>
          <Lit name="koi-a" width={6} height={3} className="relative block size-full" />
        </span>
        <span className="zs-koi-b" style={at(258, 68, 6, 3)}>
          <Lit name="koi-b" width={6} height={3} className="relative block size-full" />
        </span>
        {children}
        {FIREFLIES.map(([x, y, delay]) => (
          <span key={`${x}-${y}`} className="zs-fly" style={{ ...at(x, y, 1, 1), animationDelay: delay }} />
        ))}
        {PETALS.map(([x, y, delay, duration]) => (
          <span
            key={`${x}-${y}`}
            className="zs-petal"
            style={{ left: `calc(var(--u) * ${x})`, top: `calc(var(--u) * ${y})`, animationDelay: delay, animationDuration: duration }}
          />
        ))}
      </span>
    </div>
  );
}
