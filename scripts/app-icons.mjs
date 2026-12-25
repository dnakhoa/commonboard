/**
 * Draws CommonBoard's mark — the pixel torii in scripts/pixel-art/icons/logo.txt — as the app
 * icons: the ones the manifest lists (public/icons/), the home-screen icon of iPhones and iPads
 * (src/app/apple-icon.png), and the favicon (src/app/favicon.ico, at 16, 32 and 48 px).
 *
 * They are kept as files, not drawn by a route. A route that draws brings an image library with it,
 * and Next puts what it links from every page into every page's function on Vercel: 8 MB each.
 *
 * Draw them again:   node scripts/app-icons.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp"; // comes with Next
import { iconGrid, PALETTE } from "./pixel-art.mjs";

/** The light theme's --color-accent (src/app/globals.css). */
const ACCENT = "#3c5163";

/**
 * How the mark fills its square: `rounded` is a tile on a clear background, for browsers that show
 * the icon as it is; `full` is the colour to every edge, for iOS, which rounds the corners itself;
 * `maskable` keeps the torii inside the middle 80% too, which any mask shape leaves whole.
 */
const ICONS = [
  { path: "public/icons/192.png", size: 192, fit: "rounded" },
  { path: "public/icons/512.png", size: 512, fit: "rounded" },
  { path: "public/icons/maskable-512.png", size: 512, fit: "maskable" },
  { path: "src/app/apple-icon.png", size: 180, fit: "full" },
];

const FAVICON_SIZES = [16, 32, 48];

/** The torii as SVG rectangles: one art pixel is a whole number of screen pixels, so edges stay sharp. */
function markSvg(size, fit) {
  const grid = iconGrid("logo");
  const fraction = fit === "maskable" ? 0.46 : 0.56;
  const scale = Math.max(1, Math.round((size * fraction) / 16));
  const art = 16 * scale;
  const start = Math.round((size - art) / 2);
  const corner = fit === "rounded" ? Math.round(size * 0.22) : 0;
  const pixels = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      let end = x;
      while (end + 1 < row.length && row[end + 1] === row[x]) end++;
      if (row[x] !== ".") {
        pixels.push(
          `<rect x="${start + x * scale}" y="${start + y * scale}" width="${(end - x + 1) * scale}" height="${scale}" fill="${PALETTE[row[x]]}"/>`,
        );
      }
      x = end + 1;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" rx="${corner}" fill="${ACCENT}"/>${pixels.join("")}</svg>`;
}

mkdirSync("public/icons", { recursive: true });
for (const { path, size, fit } of ICONS) {
  await sharp(Buffer.from(markSvg(size, fit))).png({ compressionLevel: 9, palette: true }).toFile(path);
  console.log(path);
}

// The favicon: an ICO holding PNG images, which every browser reads.
const images = [];
for (const size of FAVICON_SIZES) {
  const png = await sharp(Buffer.from(markSvg(size, "rounded"))).png().toBuffer();
  images.push({ size, png });
}
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(images.length, 4);
const directory = Buffer.alloc(16 * images.length);
let offset = 6 + directory.length;
images.forEach(({ size, png }, i) => {
  const entry = 16 * i;
  directory.writeUInt8(size, entry);
  directory.writeUInt8(size, entry + 1);
  directory.writeUInt16LE(1, entry + 4); // planes
  directory.writeUInt16LE(32, entry + 6); // bits per pixel
  directory.writeUInt32LE(png.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += png.length;
});
writeFileSync("src/app/favicon.ico", Buffer.concat([header, directory, ...images.map((one) => one.png)]));
console.log("src/app/favicon.ico");
