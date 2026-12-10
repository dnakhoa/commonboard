/**
 * Zen pixel-art generator for CommonBoard.
 *
 * Sprites are drawn as ASCII grids (one character per pixel) over a shared
 * muted palette, and rendered to crisp SVG files in public/art/zen/.
 * Symmetric sprites define only their left half and are mirrored.
 *
 * Regenerate the assets:   node scripts/pixel-art.mjs
 * Render a preview sheet:  node scripts/pixel-art.mjs --preview <path.png>
 */
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PALETTE = {
  k: "#3A3F4A", // ink outline
  l: "#CBD2DA", // stone light
  m: "#9AA5B1", // stone mid
  d: "#6E7683", // stone dark
  s: "#E9E1CE", // ceramic / sand light
  t: "#D2C6A8", // ceramic / sand dark
  g: "#94B283", // moss light
  h: "#6F8F5F", // moss dark
  b: "#A6C79B", // bamboo light
  c: "#77A06B", // bamboo dark
  n: "#8A6E52", // trunk wood
  x: "#65503C", // trunk wood dark
  r: "#C75B4E", // torii red
  q: "#9E453A", // torii dark red
  w: "#BFD8E4", // water light
  u: "#8FB3C7", // water dark
  p: "#E7AFB9", // lotus pink
  o: "#D4859A", // lotus deep pink
  y: "#EDEFF2", // steam
  f: "#F4F1E8", // koi cream
  e: "#DE9568", // koi orange
};

/** Hand-drawn 32×32 grids. Mirror rows are the left 16 columns. */
const SPRITES = [
  {
    name: "cairn",
    note: "Balanced stones — for empty states and quiet loading moments.",
    mirror: true,
    rows: [
      "................",
      "................",
      "................",
      "...............k",
      "..............kl",
      "..............km",
      "..............kk",
      ".............kkk",
      "............klll",
      "............klmm",
      "............klmd",
      "............kmdd",
      ".............kdd",
      ".............kkk",
      "............kkkk",
      "...........klllm",
      "..........kllmmm",
      "..........kllmdd",
      "...........kmddd",
      "...........kdddd",
      "............kkkk",
      "...........kkkkk",
      "..........klllll",
      ".........kllmmmm",
      ".........klmmddd",
      ".........klmdddd",
      "..........kmdddd",
      "..........kmdddd",
      "...........kkkkk",
      "............tttt",
      "................",
      "................",
    ],
  },
  {
    name: "enso",
    note: "Brush-drawn circle — the mark of an unfinished, open practice.",
    build: buildEnso,
  },
  {
    name: "lotus",
    note: "Lotus on still water — for calm confirmations.",
    mirror: true,
    rows: [
      "................",
      "................",
      "................",
      "................",
      "...............p",
      "..............pp",
      "..............pp",
      "...........p.opp",
      "..........po.opp",
      "......pp.ppoooop",
      ".....ppp.pppoooo",
      "....opppoooooooo",
      "......ooooookstt",
      "............kttt",
      ".............www",
      "..............w.",
      "...gggggg.......",
      "..gghhgggg......",
      "...gggggg.......",
      "...........u....",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
  },
  {
    name: "torii",
    note: "Torii gate — a threshold, for sign-in and first-run screens.",
    mirror: true,
    rows: [
      "................",
      "................",
      "................",
      ".kkkkkkkkkkkkkkk",
      "krrrrrrrrrrrrrrr",
      ".kqqqqqqqqqqqqqq",
      "................",
      "....kkkkkkkkkkkk",
      "....rrrrkrkrrrrr",
      "....kkkkkrkkkkkk",
      "........krk.....",
      "........krk.....",
      "........krk....k",
      "........krk....r",
      "........krk....k",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........krk.....",
      "........kkk.....",
      ".......ttt......",
      "................",
      "................",
    ],
  },
  {
    name: "tea",
    note: "Tea bowl with rising steam — for a pause, or a done column.",
    rows: [
      "................................",
      "................................",
      "............y......y............",
      ".............y....y.............",
      ".............y.....y............",
      "............y.....y.............",
      "...........y.....y..............",
      "...........y......y.............",
      "............y......y............",
      ".............y....y.............",
      ".............y.....y............",
      "............y.....y.............",
      "............yy....yy............",
      ".........kkkkkkkkkkkkkk.........",
      ".........kggggggggggggk.........",
      ".........kggggggggggyyk.........",
      "........kttttttttttttttk........",
      "........ktsssssssssssstk........",
      "........ktsssssssssssstk........",
      ".........ktsssssssssstk.........",
      ".........ktsssssssssstk.........",
      "..........ktsssssssstk..........",
      "..........ktsssssssstk..........",
      "............ktsssstk............",
      "............kkkkkkkk............",
      ".............tttttt.............",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
    ],
  },
  {
    name: "bamboo",
    note: "Two bamboo stalks — for boards and sidebars.",
    rows: [
      "................................",
      "................................",
      "......bb.....bb.................",
      ".......bb....bb.................",
      "........bb...bb.................",
      "..........bbc...bb.......bb.....",
      "..........bbc....bb.....bb......",
      "..........bbc.....bb...bb.......",
      "..........bbc.......bbc.........",
      "..........bbc.......bbc.........",
      ".........ccccc......bbc.........",
      "..........bbc.......bbc.........",
      "..........bbc.......bbc.........",
      ".....bb............ccccc........",
      "......bb............bbc.........",
      ".......bb...........bbc.........",
      ".........ccccc......bbc....bb...",
      "..........bbc.......bbc...bb....",
      "..........bbc.......bbc..bb.....",
      ".....bb............ccccc........",
      "......bb............bbc.........",
      ".......bb...........bbc.........",
      ".........ccccc......bbc.........",
      "..........bbc.......bbc.........",
      "..........bbc......ccccc........",
      "..........bbc.......bbc.........",
      "..........bbc.......bbc.........",
      ".........ccccc.....ccccc........",
      "..........ttt.......ttt.........",
      "................................",
      "................................",
      "................................",
    ],
  },
  {
    name: "bonsai",
    note: "Potted bonsai — for a tended, living board.",
    rows: [
      "................................",
      "................................",
      "........ggggg...................",
      ".....ggggggggg..................",
      "...ggghhgggggggg................",
      "..gghggggggghhggg...............",
      "..ghgggggghhgggggggg............",
      "...ghgggggghggggggghhgg.........",
      "....gghgggggghhgggggggghg.......",
      "......ghgggggghggggggghg........",
      ".........gghhggggggggh..........",
      "............ggghhggggg..........",
      "..............gggghh............",
      "..............nn................",
      "..............xn................",
      "...............xn...............",
      "...............xn...............",
      "................xn..............",
      "................xn..............",
      "...............xn...............",
      "...............xn...............",
      "...............xn...............",
      ".........tttttttttttttt.........",
      "........kkkkkkkkkkkkkkkk........",
      "........kssssssssssssssk........",
      ".........kssssssssssssk.........",
      ".........kkkkkkkkkkkkkk.........",
      "..........kk........kk..........",
      "............tt......tt..........",
      "................................",
      "................................",
      "................................",
    ],
  },
  {
    name: "koi",
    note: "Koi with ripples — for activity and gentle motion.",
    rows: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "........uu.........uu...........",
      ".........u...........u..........",
      "..........................kk....",
      ".........................kwwk...",
      "......kkkkkkkkkkkkkkk....kwwk...",
      "....kkeeeeffffffeeeek..kwwwk....",
      "....keeeeeffffffeeeekkkwwwwk....",
      "....kekeeeffffffeeeekkkwwwwk....",
      "....kekeeeffffffeeeekkkwwwwk....",
      "....keeeeeffffffeeeekkkwwwwk....",
      "....kkeeeeffffffeeeek..kwwwk....",
      "......kkkkkkkkkkkkkkk....kwwk...",
      ".........................kwwk...",
      "..........................kk....",
      "......uu........uu..............",
      ".......u..........u.............",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
    ],
  },
];

function buildEnso() {
  const size = 32;
  const rows = Array.from({ length: size }, () => ".".repeat(size).split(""));
  const cx = 16.1;
  const cy = 15.6;
  const start = (55 * Math.PI) / 180; // stroke begins just past the gap, thin
  const sweep = 330 * (Math.PI / 180); // wraps around, ends below the gap, thick
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      let theta = Math.atan2(-dy, dx); // 0 = east, counter-clockwise
      if (theta < start) theta += 2 * Math.PI;
      if (theta < start || theta > start + sweep) continue;
      const progress = (theta - start) / sweep;
      const half = (1.2 + 2.4 * progress * progress) / 2;
      const mid = 10.4 + 0.5 * Math.sin(theta * 3 + 1); // hand wobble
      if (Math.abs(r - mid) <= half) rows[y][x] = "k";
    }
  }
  return rows.map((r) => r.join(""));
}

/** Expand mirror rows, validate, and return a full character grid. */
function gridOf(sprite) {
  const width = sprite.mirror ? 16 : 32;
  const rows = sprite.build ? sprite.build() : sprite.rows;
  if (rows.length !== 32) {
    throw new Error(`${sprite.name}: expected 32 rows, got ${rows.length}`);
  }
  return rows.map((row, i) => {
    if (row.length !== width) {
      throw new Error(
        `${sprite.name} row ${i}: expected ${width} chars, got ${row.length}: "${row}"`,
      );
    }
    for (const ch of row) {
      if (ch !== "." && !PALETTE[ch]) {
        throw new Error(`${sprite.name} row ${i}: unknown pixel "${ch}"`);
      }
    }
    return sprite.mirror ? row + [...row].reverse().join("") : row;
  });
}

function toSvg(name, grid) {
  const rects = [];
  for (let y = 0; y < grid.length; y++) {
    let runStart = -1;
    let runColor = "";
    for (let x = 0; x <= grid[y].length; x++) {
      const ch = grid[y][x] ?? ".";
      const color = PALETTE[ch];
      if (color !== runColor) {
        if (runColor) {
          rects.push(
            `<rect x="${runStart}" y="${y}" width="${x - runStart}" height="1" fill="${runColor}"/>`,
          );
        }
        runStart = x;
        runColor = color ?? "";
      }
    }
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" shape-rendering="crispEdges">`,
    `<title>${name}</title>`,
    ...rects,
    `</svg>`,
    "",
  ].join("\n");
}

// --- Minimal PNG encoder for the preview contact sheet (no dependencies) ---

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderSheet(grids, { scale = 6, pad = 12, perRow = 4, bg = "#F7F5F0" } = {}) {
  const cell = 32 * scale;
  const cols = Math.min(perRow, grids.length);
  const rows = Math.ceil(grids.length / cols);
  const width = cols * cell + (cols + 1) * pad;
  const height = rows * cell + (rows + 1) * pad;
  const bgRgb = [0xf7, 0xf5, 0xf0];
  if (bg !== "#F7F5F0") throw new Error("bg must match bgRgb");
  const px = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    px.set(bgRgb, i * 4);
    px[i * 4 + 3] = 255;
  }
  grids.forEach(({ grid }, index) => {
    const ox = pad + (index % cols) * (cell + pad);
    const oy = pad + Math.floor(index / cols) * (cell + pad);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const ch = grid[y][x];
        if (ch === ".") continue;
        const hex = PALETTE[ch].slice(1);
        const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const pxX = ox + x * scale + sx;
            const pxY = oy + y * scale + sy;
            const at = (pxY * width + pxX) * 4;
            px.set(rgb, at);
          }
        }
      }
    }
  });
  return { png: encodePng(width, height, px), width, height, names: grids.map((g) => g.name) };
}

// --- Main ---

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "../public/art/zen");
  mkdirSync(outDir, { recursive: true });
  const grids = SPRITES.map((sprite) => ({ name: sprite.name, grid: gridOf(sprite) }));
  for (const { name, grid } of grids) {
    writeFileSync(`${outDir}/${name}.svg`, toSvg(name, grid));
    console.log(`wrote ${outDir}/${name}.svg`);
  }

  const previewArg = process.argv.indexOf("--preview");
  if (previewArg !== -1 && process.argv[previewArg + 1]) {
    const sheet = renderSheet(grids);
    writeFileSync(resolve(process.argv[previewArg + 1]), sheet.png);
    console.log(`wrote preview ${resolve(process.argv[previewArg + 1])} (${sheet.width}x${sheet.height}): ${sheet.names.join(", ")}`);
  }
}
