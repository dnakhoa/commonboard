import Image from "next/image";

/**
 * The app's small pictures, drawn by scripts/pixel-art.mjs (public/art/zen/icons), and their size
 * in art pixels. One art style (prototype approved 15 Dec 2026): they took the 3D emoji's places.
 */
export const PIXEL_ICONS = {
  tea: [16, 16],
  box: [16, 16],
  sprout: [16, 16],
  leaf: [16, 16],
  "feel-calm": [16, 16],
  "feel-good": [16, 16],
  "feel-tired": [16, 16],
  "feel-meh": [16, 16],
  "feel-stressed": [16, 16],
  "lantern-small": [7, 8],
  "lantern-small-lit": [7, 8],
  "raked-sand": [40, 12],
  "spout-up": [40, 28],
  "spout-mid": [40, 28],
  "spout-down": [40, 28],
  bench: [16, 16],
  blossom: [16, 16],
  boards: [16, 16],
  books: [16, 16],
  bridge: [16, 16],
  calendar: [16, 16],
  cat: [16, 16],
  checkbox: [16, 16],
  "checkbox-checked": [16, 16],
  briefcase: [16, 16],
  bulb: [16, 16],
  coins: [16, 16],
  compass: [16, 16],
  crane: [16, 16],
  "crane-low": [16, 16],
  dots: [16, 16],
  "drag-handle": [16, 16],
  folder: [16, 16],
  frog: [16, 16],
  gate: [16, 16],
  hammer: [16, 16],
  house: [16, 16],
  key: [16, 16],
  letter: [16, 16],
  letterbox: [16, 16],
  "letterbox-new": [16, 16],
  list: [16, 16],
  logo: [16, 16],
  mortarboard: [16, 16],
  mushrooms: [16, 16],
  "name-badge": [16, 16],
  "paper-boat": [16, 16],
  "paper-plane": [16, 16],
  plus: [16, 16],
  "plus-light": [16, 16],
  pot: [16, 16],
  raindrop: [16, 16],
  search: [16, 16],
  sheet: [16, 16],
  snowflake: [16, 16],
  "sound-crickets": [16, 16],
  "sound-rain": [16, 16],
  "sound-stream": [16, 16],
  "sound-wind": [16, 16],
  star: [16, 16],
  target: [16, 16],
  tick: [16, 16],
  turtle: [16, 16],
  "watering-can": [16, 16],
  "wind-chime": [16, 16],
  "crane-mini": [11, 9],
  "letter-mini": [9, 7],
  petal: [4, 4],
  "stepping-stone": [10, 4],
  "bamboo-small": [16, 16],
  "cairn-small": [16, 16],
  "pine-small": [16, 16],
} as const satisfies Record<string, readonly [number, number]>;

export type PixelIconName = keyof typeof PIXEL_ICONS;

/**
 * A pixel icon at `scale` screen pixels per art pixel: a whole number, so no edge blurs. Inside
 * the window that is 2, on the sky 3. A different scale below `md` goes in `className` as a size
 * that is again a whole multiple (16 art pixels: size-8 is 2, size-12 is 3). It is decoration: a
 * text label always sits beside it, so its alt text is empty unless `label` says otherwise.
 */
export function PixelIcon({
  name,
  scale,
  label = "",
  className,
}: {
  name: PixelIconName;
  scale: 1 | 2 | 3 | 4;
  label?: string;
  className?: string;
}) {
  const [width, height] = PIXEL_ICONS[name];
  return (
    <Image
      src={`/art/zen/icons/${name}.svg`}
      width={width * scale}
      height={height * scale}
      alt={label}
      unoptimized
      draggable={false}
      className={`block flex-none [image-rendering:pixelated] ${className ?? ""}`}
    />
  );
}
