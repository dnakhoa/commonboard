import Image from "next/image";

/**
 * The CommonBoard mark: the garden's torii gate in pixels, on the accent square — a threshold,
 * which is what a board is. Drawn by scripts/pixel-art.mjs (public/art/zen/icons/logo.svg) and
 * shown at a whole number of screen pixels per art pixel, so its edges stay sharp. The sprite's
 * ink outline sinks into the accent tile, as filled sprites do on a dark background.
 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex flex-none items-center justify-center bg-accent"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.286) }}
    >
      <Image
        src="/art/zen/icons/logo.svg"
        alt=""
        width={16}
        height={16}
        unoptimized
        draggable={false}
        className="block [image-rendering:pixelated]"
      />
    </span>
  );
}
