"use client";

import { useRef, useState } from "react";
import { at } from "@/components/pixel-art/garden-scene";

/** Where the sand starts on the stage, in art pixels, and how deep it is. */
const [TOP, DEEP] = [57, 23];
/** How long a raked ripple stays; living-garden.css fades it over the same time. */
export const RAKED_MS = 5000;
/** Ripples at one time. A sixth takes the place of the oldest. */
const MOST = 5;

/** A ripple's size, and its three rings from the inside out, as half-widths and half-heights. */
const [WIDTH, HEIGHT] = [27, 11];
const RINGS = [[3.5, 1.5], [8.5, 3.5], [13.5, 5.5]] as const;

const within = (x: number, y: number, [halfWidth, halfHeight]: readonly [number, number]) =>
  ((x + 0.5 - WIDTH / 2) / halfWidth) ** 2 + ((y + 0.5 - HEIGHT / 2) / halfHeight) ** 2 <= 1;

/** The pixels of a ripple that pass a test, as one path. */
function pixels(test: (x: number, y: number) => boolean): string {
  let path = "";
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) if (test(x, y)) path += `M${x} ${y}h1v1h-1z`;
  }
  return path;
}

/** Each ring: the sand smoothed out to it, and the line the rake leaves along its edge. */
const DRAWN = RINGS.map((ring, n) => ({
  smooth: pixels((x, y) => within(x, y, ring) && !(n > 0 && within(x, y, RINGS[n - 1]))),
  line: pixels(
    (x, y) =>
      within(x, y, ring) &&
      [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([besideX, besideY]) => !within(besideX, besideY, ring)),
  ),
}));

/**
 * The garden's sand, which can be raked: a click or a tap leaves a small ripple there, and it fades.
 * It does nothing else, and like the rest of the garden it is hidden from screen readers.
 */
export function RakedSand() {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const nextId = useRef(0);

  function rake(event: React.MouseEvent<HTMLSpanElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * 480);
    const y = Math.floor(((event.clientY - box.top) / box.height) * DEEP);
    const id = nextId.current++;
    setRipples((now) => [...now.slice(1 - MOST), { id, x, y }]);
    window.setTimeout(() => setRipples((now) => now.filter((ripple) => ripple.id !== id)), RAKED_MS);
  }

  return (
    <span className="lg-sand" style={at(0, TOP, 480, DEEP)} onClick={rake}>
      {ripples.length > 0 && (
        <span
          className="lg-raked"
          style={{ maskImage: "url(/art/zen/garden/sand.svg)", WebkitMaskImage: "url(/art/zen/garden/sand.svg)" }}
        >
          {ripples.map(({ id, x, y }) => (
            <svg
              key={id}
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              shapeRendering="crispEdges"
              style={at(x - (WIDTH - 1) / 2, y - (HEIGHT - 1) / 2, WIDTH, HEIGHT)}
            >
              {DRAWN.map(({ smooth, line }, n) => (
                <g key={n} style={{ animationDelay: `${n * 0.16}s` }}>
                  <path d={smooth} fill="var(--sand)" />
                  <path d={line} fill="var(--line)" />
                </g>
              ))}
            </svg>
          ))}
        </span>
      )}
    </span>
  );
}
