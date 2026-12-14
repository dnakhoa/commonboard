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
