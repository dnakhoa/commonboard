import Image from "next/image";
import { cairn } from "@/components/pixel-art/sprites";

/** Where a piece of the garden sits, in art pixels: left, top, width and height on the 480 × 80 stage. */
function at(x: number, y: number, width: number, height: number): React.CSSProperties {
  const u = (n: number) => `calc(var(--u) * ${n})`;
  return { left: u(x), top: u(y), width: u(width), height: u(height) };
}

/** A piece of pixel art from public/art/zen/ (the garden's are in garden/), drawn at its place's size. */
function Art({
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
 * The garden across Home's head (globals.css, "Home in the garden"): far mountains, mist, hills
 * and the ground with its pond, a bamboo grove that leans in the wind, the sun (the moon at
 * night), two koi, petals, and a cairn that counts the day: its base stone, and one stone more
 * for each of `stones`, the My Day cards done today. A new stone drops into place as it comes.
 * It is decoration: hidden from screen readers and never in the pointer's way.
 */
export function HomeGarden({ stones }: { stones: number }) {
  const [base, ...more] = cairn.stones ?? [];
  const stoneAt = ([from, to]: readonly [number, number]) => ({
    clipPath: `inset(${(from / 32) * 100}% 0 ${((32 - to) / 32) * 100}% 0)`,
  });

  return (
    <div aria-hidden="true" className="zs">
      <div className="zs-stage">
        <span className="zs-day zs-group">
          <span className="zs-glow" style={at(339, -16, 100, 100)} />
          <span className="zs-sun" style={at(368, 13, 42, 42)}>
            <Art name="garden/sun" width={42} height={42} className="block size-full" />
          </span>
        </span>
        <Art name="garden/moon" width={16} height={16} className="zs-moon" style={at(381, 16, 16, 16)} />
        <span className="zs-land zs-group">
          <Art name="garden/far" width={480} height={80} className="zs-in inset-0 size-full" />
          <span className="zs-mist" style={{ top: "calc(var(--u) * 50)" }} />
          <span className="zs-mist" style={{ top: "calc(var(--u) * 53)", animationDuration: "170s", animationDelay: "-60s" }} />
          <Art name="garden/hills" width={480} height={80} className="zs-in inset-0 size-full" style={{ animationDelay: "0.1s" }} />
          <Art name="garden/front" width={480} height={80} className="zs-in inset-0 size-full" style={{ animationDelay: "0.2s" }} />
          {["zs-foot", "zs-mid", "zs-top"].map((band) => (
            <span key={band} className={band} style={at(438, -1, 44, 64)}>
              <Art name="garden/grove" width={44} height={64} className="block size-full" />
            </span>
          ))}
          <span className="zs-ring" style={at(214, 63, 16, 5)} />
          <span className="zs-ring" style={{ ...at(244, 65, 12, 4), animationDelay: "-3.4s" }} />
          <span className="zs-glint" style={at(228, 64, 5, 1)} />
          <span className="zs-glint" style={{ ...at(250, 69, 4, 1), animationDelay: "-1.7s" }} />
          <span className="zs-koi-a" style={at(208, 65, 6, 3)}>
            <Art name="garden/koi-a" width={6} height={3} className="block size-full" />
          </span>
          <span className="zs-koi-b" style={at(258, 68, 6, 3)}>
            <Art name="garden/koi-b" width={6} height={3} className="block size-full" />
          </span>
          <span style={at(437, 41, 32, 32)}>
            {base && (
              <span className="absolute inset-0" style={stoneAt(base)}>
                <Art name="cairn" width={32} height={32} className="block size-full" />
              </span>
            )}
            {more.slice(0, stones).map((stone) => (
              <span key={stone[0]} className="zs-stone-new absolute inset-0" style={stoneAt(stone)}>
                <Art name="cairn" width={32} height={32} className="block size-full" />
              </span>
            ))}
          </span>
          {PETALS.map(([x, y, delay, duration]) => (
            <span
              key={`${x}-${y}`}
              className="zs-petal"
              style={{ left: `calc(var(--u) * ${x})`, top: `calc(var(--u) * ${y})`, animationDelay: delay, animationDuration: duration }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
