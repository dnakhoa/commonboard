// Draws the six cloths a board can wear, one for each board colour, as SVG tiles that repeat
// without a seam: `node scripts/weaves.mjs` writes public/art/weaves/. The patterns are old
// Japanese ones, worked out here from their geometry. They hold a shape and no colour: the page
// uses each as a mask over the board's own colour (see .weave in globals.css).

import { mkdirSync, writeFileSync } from "node:fs";

const OUT = new URL("../public/art/weaves/", import.meta.url);
const n = (value) => String(Math.round(value * 100) / 100);
const point = ([x, y]) => `${n(x)} ${n(y)}`;
const line = (...points) => `M${points.map(point).join("L")}`;
const ROOT3 = Math.sqrt(3);

/** Every copy of a tile's drawing that can reach into it, so what crosses an edge meets itself. */
function around(width, height, draw) {
  const paths = [];
  for (const x of [-width, 0, width]) for (const y of [-height, 0, height]) paths.push(draw(x, y));
  return paths.join("");
}

const strokes = (width, height, d, weight = 1.2) => ({
  width,
  height,
  body: `<path d="${d}" fill="none" stroke="#000" stroke-width="${weight}" stroke-linecap="round"/>`,
});

/** Hemp leaf (asanoha): a net of triangles, each with its centre joined to its corners. */
function hempLeaf(side = 28) {
  const high = (side * ROOT3) / 2;
  const triangle = (a, b, c) => {
    const centre = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
    return line(a, b, c, a) + [a, b, c].map((corner) => line(centre, corner)).join("");
  };
  const draw = (x, y) =>
    triangle([x, y], [x + side, y], [x + side / 2, y + high]) +
    triangle([x + side, y], [x + side * 1.5, y + high], [x + side / 2, y + high]) +
    triangle([x + side / 2, y + high], [x + side * 1.5, y + high], [x + side, y + high * 2]) +
    triangle([x + side / 2, y + high], [x + side, y + high * 2], [x, y + high * 2]);
  return strokes(side, high * 2, around(side, high * 2, draw), 1);
}

/** Woven bamboo (kagome): three sets of straight strips that never all cross at one point. */
function wovenBamboo(gap = 15) {
  const width = (2 * gap) / ROOT3;
  const height = 2 * gap;
  let d = "";
  for (let i = -3; i <= 5; i++) {
    const at = (i + 0.5) * gap;
    d += line([-width, at], [width * 2, at]);
    // The slanting sets: ±(√3/2)x + y/2 = at.
    for (const way of [1, -1]) {
      const y = (x) => 2 * (at - way * (ROOT3 / 2) * x);
      d += line([-width, y(-width)], [width * 2, y(width * 2)]);
    }
  }
  return strokes(width, height, d, 1.4);
}

/** Tortoise shell (kikko): a honeycomb, a smaller shell inside each. */
function tortoiseShell(side = 13) {
  const width = side * ROOT3;
  const height = side * 3;
  const shell = (cx, cy, r) =>
    line(...[0, 1, 2, 3, 4, 5, 6].map((k) => [cx + r * Math.sin((k * Math.PI) / 3), cy - r * Math.cos((k * Math.PI) / 3)]));
  const draw = (x, y) =>
    [
      [x + width / 2, y + side],
      [x, y + side * 2.5],
    ]
      .map(([cx, cy]) => shell(cx, cy, side) + shell(cx, cy, side * 0.56))
      .join("");
  return strokes(width, height, around(width, height, draw), 1.2);
}

/** Arrow feathers (yagasuri): slanted bands that meet down the shaft, every other arrow turned. */
function arrowFeathers(half = 9, band = 22) {
  const width = half * 4;
  const height = band * 2;
  const feather = (x, y, tip) =>
    `${line([x, y], [x + half, y + tip], [x + half * 2, y], [x + half * 2, y + band], [x + half, y + band + tip], [x, y + band])}Z`;
  const d = around(width, height, (x, y) => feather(x, y, half) + feather(x + half * 2, y + band + half, -half));
  return { width, height, body: `<path d="${d}" fill-opacity="0.6"/>` };
}

/** Waves of the calm sea (seigaiha): fans of three rings, each row lapping over the one behind. */
function calmSea(radius = 18) {
  const width = radius * 2;
  const height = radius;
  const inFront = [
    [radius, radius / 2],
    [-radius, radius / 2],
    [0, radius],
  ];
  const STEP = Math.PI / 180;
  const ring = (cx, cy, r) => {
    let d = "";
    let from = null;
    // Goes round the upper half, a degree at a time, and keeps what no nearer fan covers.
    for (let angle = Math.PI; angle <= 2 * Math.PI + STEP / 2; angle += STEP) {
      const at = [r * Math.cos(angle), r * Math.sin(angle)];
      const seen = inFront.every(([x, y]) => Math.hypot(at[0] - x, at[1] - y) >= radius - 0.05);
      if (seen && !from) from = at;
      if (from && (!seen || angle + STEP > 2 * Math.PI + STEP / 2)) {
        d += `M${point([cx + from[0], cy + from[1]])}A${n(r)} ${n(r)} 0 0 1 ${point([cx + at[0], cy + at[1]])}`;
        from = null;
      }
    }
    return d;
  };
  const fan = (cx, cy) => [1, 0.68, 0.36].map((part) => ring(cx, cy, radius * part)).join("");
  return strokes(width, height, around(width, height, (x, y) => fan(x + radius, y + radius / 2) + fan(x, y + radius)), 1.3);
}

/** Seven treasures (shippo): rings that each pass through the middle of their neighbours. */
function sevenTreasures(radius = 15) {
  const size = radius * 2;
  const ring = (cx, cy) =>
    `M${point([cx - radius, cy])}A${radius} ${radius} 0 1 1 ${point([cx + radius, cy])}A${radius} ${radius} 0 1 1 ${point([cx - radius, cy])}`;
  return strokes(size, size, around(size, size, (x, y) => ring(x, y) + ring(x + radius, y + radius)), 1.2);
}

const WEAVES = {
  lavender: hempLeaf(),
  mint: wovenBamboo(),
  peach: tortoiseShell(),
  lime: arrowFeathers(),
  sky: calmSea(),
  rose: sevenTreasures(),
};

mkdirSync(OUT, { recursive: true });
for (const [colour, { width, height, body }] of Object.entries(WEAVES)) {
  const size = `width="${n(width)}" height="${n(height)}" viewBox="0 0 ${n(width)} ${n(height)}"`;
  writeFileSync(new URL(`${colour}.svg`, OUT), `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${body}</svg>\n`);
}
console.log(`Wrote ${Object.keys(WEAVES).length} weaves`);
