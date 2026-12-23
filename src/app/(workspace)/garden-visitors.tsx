import { at, Lit } from "@/components/pixel-art/garden-scene";
import type { Visitor } from "@/lib/home/garden-life";

/** Two drawings in one place, shown in turn (living-garden.css says how fast). */
function Frames({
  names,
  size: [width, height],
  className = "",
  style,
}: {
  names: readonly [first: string, second: string];
  size: readonly [width: number, height: number];
  className?: string;
  style: React.CSSProperties;
}) {
  return (
    <span className={`lg-frames ${className}`} style={style}>
      <Lit name={names[0]} width={width} height={height} className="lg-a" />
      <Lit name={names[1]} width={width} height={height} className="lg-b" />
    </span>
  );
}

/**
 * The kōtuku, a white heron so seldom seen that a Māori saying gives a rare visitor its name: he
 * kōtuku rerenga tahi, a white heron of a single flight. It crosses the new year's first sun, once.
 */
export function Kotuku() {
  return <Frames names={["kotuku-up", "kotuku-down"]} size={[24, 15]} className="lg-kotuku" style={at(300, 12, 24, 15)} />;
}

/**
 * Home's garden visitors, each in its own place on the stage. The tūī flies to the top of the
 * tree, sings twice and leaves, and the hedgehog comes in past the bamboo, stops by the lantern for
 * a look round and goes on to the reeds: those two visits are `brief`. The heron stands fishing in
 * the pond, and the dragonfly darts about over it, for as long as they are there. With reduced
 * motion each just sits in its place.
 */
export const VISITORS: { name: Visitor; brief: boolean; drawing: React.ReactNode }[] = [
  {
    name: "tui",
    brief: true,
    drawing: (
      <span className="lg-tui" style={at(422, 7, 12, 9)}>
        <Frames names={["tui-fly", "tui-glide"]} size={[12, 7]} className="lg-flying" style={at(0, 1, 12, 7)} />
        <Frames names={["tui", "tui-sing"]} size={[11, 9]} className="lg-perched" style={at(0, 0, 11, 9)} />
      </span>
    ),
  },
  {
    name: "hedgehog",
    brief: true,
    drawing: (
      <span className="lg-hedgehog" style={at(330, 61, 13, 8)}>
        <Frames names={["hedgehog", "hedgehog-step"]} size={[13, 8]} className="lg-walking" style={at(0, 0, 13, 8)} />
        <Lit name="hedgehog" width={13} height={8} className="lg-stopped" style={at(0, 0, 13, 8)} />
      </span>
    ),
  },
  {
    name: "heron",
    brief: false,
    drawing: (
      <Frames names={["heron", "heron-fish"]} size={[10, 17]} className="lg-heron" style={at(246, 50, 10, 17)} />
    ),
  },
  {
    name: "dragonfly",
    brief: false,
    drawing: (
      <Frames names={["dragonfly", "dragonfly-beat"]} size={[9, 5]} className="lg-dragonfly" style={at(236, 54, 9, 5)} />
    ),
  },
];
