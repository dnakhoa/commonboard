import { ImageResponse } from "next/og";

// CommonBoard's mark: a board of three columns, white on the accent colour. Drawn as an image, so
// it can't read the CSS tokens; these are the light theme's values from globals.css
// (--color-accent, --color-on-accent, --color-canvas, --color-sidebar).
// src/app/favicon.ico is a static copy of this mark at 16, 32 and 48 px, so it has to be redrawn
// by hand when the accent or the mark changes.
export const BRAND = {
  accent: "#3c5163",
  onAccent: "#ffffff",
  canvas: "#f5f6f8",
  sidebar: "#f9fafb",
} as const;

/**
 * How the mark fills its square:
 * - `rounded`: a rounded tile on a clear background, for browsers that show the icon as it is;
 * - `full`: the colour to every edge, for systems that cut their own shape (Apple's home screen);
 * - `maskable`: the colour to every edge and the board kept inside the middle 80%, which any
 *   mask shape (circle, squircle) leaves whole.
 */
export type MarkFit = "rounded" | "full" | "maskable";

/** The mark as a PNG `size` pixels square. */
export function markImage(size: number, fit: MarkFit): ImageResponse {
  // The board's share of the square: smaller when a mask may cut the edges away.
  const board = Math.round(size * (fit === "maskable" ? 0.46 : 0.56));
  const gap = Math.round(board * 0.1);
  const columnWidth = Math.floor((board - gap * 2) / 3);
  const radius = Math.max(2, Math.round(columnWidth * 0.28));
  // Columns of different lengths read as a board with work in it.
  const heights = [1, 0.72, 0.86];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND.accent,
          borderRadius: fit === "rounded" ? Math.round(size * 0.22) : 0,
        }}
      >
        <div style={{ width: board, height: board, display: "flex", alignItems: "flex-start" }}>
          {heights.map((height, index) => (
            <div
              key={index}
              style={{
                marginLeft: index === 0 ? 0 : gap,
                width: columnWidth,
                height: Math.round(board * height),
                borderRadius: radius,
                background: BRAND.onAccent,
              }}
            />
          ))}
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
