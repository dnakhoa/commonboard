/**
 * Draws CommonBoard's mark, a board of three columns, as the app icons: the ones the manifest lists
 * (public/icons/) and the home-screen icon of iPhones and iPads (src/app/apple-icon.png).
 *
 * They are kept as files, not drawn by a route. A route that draws brings an image library with it,
 * and Next puts what it links from every page into every page's function on Vercel: 8 MB each.
 *
 * Draw them again:   node scripts/app-icons.mjs
 *
 * src/app/favicon.ico is the same mark at 16, 32 and 48 px, drawn by hand.
 */
import { mkdirSync } from "node:fs";
import sharp from "sharp"; // comes with Next

/** The light theme's --color-accent and --color-on-accent (src/app/globals.css). */
const ACCENT = "#3c5163";
const ON_ACCENT = "#ffffff";

/**
 * How the mark fills its square: `rounded` is a tile on a clear background, for browsers that show
 * the icon as it is; `full` is the colour to every edge, for iOS, which rounds the corners itself;
 * `maskable` keeps the board inside the middle 80% too, which any mask shape leaves whole.
 */
const ICONS = [
  { path: "public/icons/192.png", size: 192, fit: "rounded" },
  { path: "public/icons/512.png", size: 512, fit: "rounded" },
  { path: "public/icons/maskable-512.png", size: 512, fit: "maskable" },
  { path: "src/app/apple-icon.png", size: 180, fit: "full" },
];

/** Columns of different lengths read as a board with work in it. */
const HEIGHTS = [1, 0.72, 0.86];

function markSvg(size, fit) {
  const board = Math.round(size * (fit === "maskable" ? 0.46 : 0.56));
  const gap = Math.round(board * 0.1);
  const width = Math.floor((board - gap * 2) / 3);
  const radius = Math.max(2, Math.round(width * 0.28));
  const corner = fit === "rounded" ? Math.round(size * 0.22) : 0;
  const start = (size - board) / 2;
  const columns = HEIGHTS.map(
    (height, i) =>
      `<rect x="${start + i * (width + gap)}" y="${start}" width="${width}" height="${Math.round(board * height)}" rx="${radius}" fill="${ON_ACCENT}"/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${corner}" fill="${ACCENT}"/>${columns.join("")}</svg>`;
}

mkdirSync("public/icons", { recursive: true });
for (const { path, size, fit } of ICONS) {
  await sharp(Buffer.from(markSvg(size, fit))).png({ compressionLevel: 9, palette: true }).toFile(path);
  console.log(path);
}
