/**
 * Zen pixel-art generator for CommonBoard.
 *
 * Sprites are drawn as ASCII grids (one character per pixel) over a shared
 * muted palette, and rendered to crisp SVG files in public/art/zen/.
 * Symmetric sprites define only their left half and are mirrored.
 *
 * The garden across Home's head is drawn the same way, but its grids are too big to sit in this
 * file: each is a text file in scripts/pixel-art/garden/, rendered to public/art/zen/garden/.
 *
 * Regenerate the assets:   node scripts/pixel-art.mjs
 * Render a preview sheet:  node scripts/pixel-art.mjs --preview <path.png>
 */
import { deflateSync } from "node:zlib";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const PALETTE = {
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
  y: "#B9C2CC", // steam (visible on the light window)
  f: "#F4F1E8", // koi cream
  e: "#DE9568", // koi orange
  // The garden on Home's head (scripts/pixel-art/garden/) adds its own colours, in capitals.
  A: "#F1F4F8", // snow on the far peaks
  B: "#A9BAD0", // far mountains, shade
  C: "#BECBDD", // far mountains, light
  D: "#86A583", // hills, shade
  E: "#B4C8B4", // hills, light
  F: "#9DB79A", // hills, mid
  G: "#F4D3D8", // blossom light
  H: "#55745A", // pine, deep
  I: "#5A6170", // lantern and stone shadow
  J: "#F2C6A6", // the sun's rim
  K: "#F8DFC8", // the sun's face
  L: "#F3EBD3", // the moon
  // The koi pond at the foot of Home's rail: water, palest in the open middle.
  M: "#9FC0D2", // water in the shade of the bank
  N: "#B5D0DE", // water against the bank
  O: "#C5DBE7", // water, mid
  P: "#D2E4EC", // water, pale
  Q: "#F4F9FB", // a glint
  R: "#DFECF2", // open water
  S: "#F6CF73", // lamplight, from the stone lantern after dark
};

/**
 * Dark mode needs a second file only for a sprite that is all ink (the ensō): its ink turns light
 * so it holds on the dark window and the night sky. Filled sprites read on dark as they are; their
 * outline simply sinks into the background, so they opt out.
 */
const DARK_PALETTE = { ...PALETTE, k: "#AEB8C3" };

/**
 * The garden keeps time (prototype approved 15 Dec 2026): besides the day's palette above it has
 * one for dawn, dusk and night, and each layer that stands in the light is written once per time.
 * Each time's palette is worked from the day's by one rule, so every colour moves together and a
 * colour added above gets its dawn, dusk and night for free:
 * - dawn warms each colour a little towards rose,
 * - dusk sinks it towards violet, then warms it with the low sun,
 * - night greys it, then sinks it towards the night sky (the snow keeps a little more moonlight).
 * The lantern's firebox (I) is lit from dusk.
 */
const TIMES = ["dawn", "dusk", "night"];
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb) =>
  `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase()).join("")}`;
const mix = (hex, toward, amount) => {
  const [a, b] = [hexToRgb(hex), hexToRgb(toward)];
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * amount));
};
const grey = (hex, amount) => {
  const rgb = hexToRgb(hex);
  const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  return rgbToHex(rgb.map((v) => v + (luma - v) * amount));
};
const AT_TIME = {
  dawn: (hex) => mix(hex, "#F2C4BC", 0.17),
  dusk: (hex) => mix(mix(hex, "#463A58", 0.44), "#D9826F", 0.12),
  night: (hex, ch) => mix(grey(hex, 0.4), "#1A2740", ch === "A" || ch === "C" ? 0.42 : 0.56),
};
const LIT = {
  dawn: {},
  dusk: { I: "#E9B467" },
  night: { I: "#F6CF73" },
};
const TIME_PALETTES = Object.fromEntries(
  TIMES.map((time) => [
    time,
    {
      ...Object.fromEntries(Object.entries(PALETTE).map(([ch, hex]) => [ch, AT_TIME[time](hex, ch)])),
      ...LIT[time],
    },
  ]),
);

/** Hand-drawn 32×32 grids. Mirror rows are the left 16 columns. */
const SPRITES = [
  {
    name: "cairn",
    note: "Balanced stones — for empty states and quiet loading moments.",
    inline: true,
    // Each stone's rows, bottom first, so the app can set them down one at a time.
    stones: [[21, 30], [14, 21], [7, 14], [3, 7]],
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
    darkInk: true,
    note: "Brush-drawn circle — the mark of an unfinished, open practice.",
    inline: true,
    build: buildEnso,
  },
  {
    name: "lotus",
    note: "Lotus on its pad, on still water — for calm confirmations.",
    inline: true,
    mirror: true,
    rows: [
      "................",
      "................",
      "................",
      "................",
      "................",
      "...............k",
      "..............kp",
      ".............kpp",
      ".........kk..kpo",
      "........kppkkkpo",
      "........kppppkpo",
      "........kppppkpo",
      "........kppppppo",
      ".....kkkkkpppppo",
      "....kppppkpppppo",
      "....kpppppoooooo",
      ".....kppppoooooo",
      "......kpppoooooo",
      ".......kkpoooooo",
      ".........kkkoooo",
      "........ggggkkkk",
      "....gggggggggggg",
      "...hgggggggggggg",
      "....hhhhgggggggg",
      "........hhhhhhhh",
      "................",
      "......uuu.......",
      "..............uu",
      "................",
      "................",
      "................",
      "................",
    ],
  },
  {
    name: "torii",
    note: "Torii gate — a threshold, for sign-in and first-run screens.",
    inline: true,
    mirror: true,
    rows: [
      "................",
      "................",
      "................",
      ".kkkkkkkkkkkkkkk",
      "krrrrrrrrrrrrrrr",
      ".kqqqqqqqqqqqqqq",
      "..............kr",
      "....kkkkkkkkkkkk",
      "....rrrrkrkrrrrr",
      "....kkkkkrkkkkkk",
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
    inline: true,
    layers: { steam: "y" },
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
      ".........kggggggggggbbk.........",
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
    inline: true,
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
    inline: true,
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
    name: "cloud",
    note: "Cream cloud with a sand underside — drifts across the sky.",
    inline: true,
    rows: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "...............kkk..............",
      ".............kffffk.............",
      "............kffffffk............",
      "..........kfffffffffk...........",
      "........kffffffffffffk..........",
      "......kfffffffffffffffk.........",
      ".....kfffffffffffffffffk........",
      "....kfffffffffffffffffffk.......",
      "....kfffffffffffffffffsssk......",
      "....kffffffffffffffsssssssk.....",
      ".....kssssssssssssssssssssk.....",
      "......ksssssssssssssssssk.......",
      "........kssssssssssssssk........",
      "................................",
      "................................",
      "................................",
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
  {
    name: "bird",
    note: "A small bird in flight — its wing is its own layer, so CSS can flap it.",
    inline: true,
    layers: { wing: "s" },
    rows: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "..............sssss.............",
      ".............sssssss............",
      "............ssssssss............",
      "............ssssssss............",
      ".........kkk.sssss..kkk.........",
      "........kk...ssss..kfkkk........",
      "........kkk..sssskffffk.........",
      ".............kffffffffk.........",
      "............kfffffffffk.........",
      "............kfffffffffk.........",
      ".............kfffffffk..........",
      "..............kfffffk...........",
      "...............kfffk............",
      "................................",
      "................................",
      "................................",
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
  {
    name: "koi",
    note: "Koi seen from above, with ripples — for activity and gentle motion.",
    inline: true,
    rows: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "....u...u.......................",
      ".....uuu........................",
      ".................k..............",
      "................kwkk............",
      "................kwwwk...........",
      "....kk...........kwwwkkk........",
      "...kwwk.......kkkkeeffffkk......",
      "...kwwfk...kkkfeeeeeffffekk.....",
      "...kwwffkkkffffeeeeeeeffeeek....",
      "....kkfffffffffeeeeeeeffeeeek...",
      "....kkfffffeeeffffffffffeeeek...",
      "...kwwffkkkeeeffffffffffeeek....",
      "...kwwfk...kkkffffffffffekk.....",
      "...kwwk.......kkkkffffffkk......",
      "....kk...........kwwwkkk........",
      "................kwwwk...........",
      "................kwkk............",
      ".................k..............",
      "................................",
      "......................u...u.....",
      ".......................uuu......",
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

/**
 * One <rect> per run of same-coloured pixels. A sprite's `layers` ({ className: "chars" }) put
 * the runs of those characters in a <g class="className"> after the rest, so CSS can move one
 * part (the tea's steam) without touching the others.
 */
function runsOf(grid, palette = PALETTE, layers = {}) {
  const layerOf = (ch) => Object.keys(layers).find((cls) => layers[cls].includes(ch));
  const groups = { "": [] };
  for (const cls of Object.keys(layers)) groups[cls] = [];
  for (let y = 0; y < grid.length; y++) {
    let runStart = -1;
    let runChar = ".";
    for (let x = 0; x <= grid[y].length; x++) {
      const ch = grid[y][x] ?? ".";
      if (ch !== runChar) {
        if (runChar !== ".") groups[layerOf(runChar) ?? ""].push([runStart, y, x - runStart, palette[runChar]]);
        runStart = x;
        runChar = ch;
      }
    }
  }
  return groups;
}

function toSvg(name, grid, palette = PALETTE, layers = {}) {
  const rect = ([x, y, w, fill]) => `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${fill}"/>`;
  const groups = Object.fromEntries(
    Object.entries(runsOf(grid, palette, layers)).map(([cls, runs]) => [cls, runs.map(rect)]),
  );
  const layered = Object.keys(layers).flatMap((cls) =>
    groups[cls].length ? [`<g class="${cls}">`, ...groups[cls], `</g>`] : [],
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" shape-rendering="crispEdges">`,
    `<title>${name}</title>`,
    ...groups[""],
    ...layered,
    `</svg>`,
    "",
  ].join("\n");
}

/**
 * The sprites the app draws inline (so CSS can reach their parts), as a TypeScript module: each
 * is its runs [x, y, width, fill], its layers' runs, and any stone rows. One named export per
 * sprite keeps unused ones out of the bundle.
 */
function toModule(sprites) {
  const json = (value) => JSON.stringify(value);
  // An all-ink sprite also exports its light-ink twin (`ensoDark`) for the dark window.
  const variants = sprites.flatMap((sprite) =>
    sprite.darkInk
      ? [{ ...sprite, palette: PALETTE }, { ...sprite, name: `${sprite.name}Dark`, palette: DARK_PALETTE }]
      : [{ ...sprite, palette: PALETTE }],
  );
  const body = variants.map(({ name, grid, palette, layers, stones }) => {
    const { "": runs, ...layered } = runsOf(grid, palette, layers);
    const lines = [`export const ${name}: PixelSprite = {`, `  name: ${json(name)},`, `  runs: ${json(runs)},`];
    lines.push(`  layers: ${json(layered)},`);
    if (stones) lines.push(`  stones: ${json(stones)},`);
    lines.push("};");
    return lines.join("\n");
  });
  return [
    "// Generated by scripts/pixel-art.mjs: edit the grids there and run `node scripts/pixel-art.mjs`.",
    "",
    "/** A run of same-coloured pixels on one row: x, y, width, fill. */",
    "export type PixelRun = readonly [number, number, number, string];",
    "",
    "export type PixelSprite = {",
    "  name: string;",
    "  runs: readonly PixelRun[];",
    "  /** Runs a part of the sprite moves alone, by class name (the tea's steam). */",
    "  layers: Readonly<Record<string, readonly PixelRun[]>>;",
    "  /** Rows [from, to) of each stone, bottom first (the cairn). */",
    "  stones?: readonly (readonly [number, number])[];",
    "};",
    "",
    body.join("\n\n"),
    "",
  ].join("\n");
}

// --- The garden on Home's head ---

/**
 * The garden's art, each a grid of `width` × `height` characters in scripts/pixel-art/garden/
 * <name>.txt, one character per pixel ("." is clear), over the same palette. The three wide
 * layers stack into one 480 × 80 scene; the rest are placed on it by the app (home-garden.tsx).
 * Art with `times` stands in the light, so it is also written as <name>-dawn, -dusk and -night.
 */
const GARDEN = [
  { name: "far", times: true, width: 480, height: 80, note: "Far mountains with snow, the scene's back layer." },
  { name: "hills", times: true, width: 480, height: 80, note: "Green hills, in front of the mist." },
  { name: "front", times: true, width: 480, height: 80, note: "The ground: sand, pond, pine, cherry, lantern and rocks." },
  { name: "grove", times: true, width: 44, height: 64, note: "The bamboo grove on the right; the app clips it into three bands that lean." },
  { name: "sun", width: 42, height: 42, note: "The sun, by day." },
  { name: "moon", width: 16, height: 16, note: "The moon, which takes the sun's place at night." },
  { name: "koi-a", times: true, width: 6, height: 3, note: "An orange koi, seen from above." },
  { name: "koi-b", times: true, width: 6, height: 3, note: "A cream and red koi." },
  { name: "lantern", times: true, width: 10, height: 17, note: "A stone lantern, on its own." },
  { name: "vignette", width: 96, height: 40, note: "Three stepping stones, for My Day with nothing picked." },
  { name: "pond-water", width: 86, height: 112, note: "The koi pond's water, fading out at its rim; the koi swim over it." },
  { name: "pond-bank", width: 86, height: 112, note: "The pond's banks, lily pads and blossom branch, drawn over the koi." },
  { name: "dragonfly-beat", times: true, width: 9, height: 5, note: "The dragonfly, wings beating." },
  { name: "dragonfly", times: true, width: 9, height: 5, note: "A dragonfly." },
  { name: "ground", times: true, width: 480, height: 80, note: "The ground without its tree, so the tree can change with the season." },
  { name: "hedgehog-step", times: true, width: 13, height: 8, note: "The hedgehog, mid-step." },
  { name: "hedgehog", times: true, width: 13, height: 8, note: "A hedgehog." },
  { name: "heron-fish", times: true, width: 10, height: 17, note: "The heron, fishing." },
  { name: "heron", times: true, width: 10, height: 17, note: "A heron, standing." },
  { name: "path-ground", width: 480, height: 22, note: "The path the crane walks on Look back." },
  { name: "tree-autumn", times: true, width: 68, height: 53, note: "A maple, turning." },
  { name: "tree-spring", times: true, width: 68, height: 53, note: "The cherry in blossom." },
  { name: "tree-summer", times: true, width: 68, height: 53, note: "The pohutukawa in flower." },
  { name: "tree-winter", times: true, width: 68, height: 53, note: "The tree, bare." },
  { name: "tui-fly", times: true, width: 12, height: 7, note: "The tui, wings up." },
  { name: "tui-glide", times: true, width: 12, height: 7, note: "The tui, wings out." },
  { name: "tui-sing", times: true, width: 11, height: 9, note: "The tui, singing." },
  { name: "tui", times: true, width: 11, height: 9, note: "A tui, sitting." },
  { name: "frost", times: true, width: 480, height: 80, note: "Frost on the ground, the pine and the shrubs, for a winter morning." },
  { name: "kotuku-down", times: true, width: 24, height: 15, note: "The kotuku, wings down." },
  { name: "kotuku-up", times: true, width: 24, height: 15, note: "The kotuku, wings up." },
  { name: "lantern-row", times: true, width: 72, height: 15, note: "Paper lanterns on a string, for the new year." },
  { name: "lantern-row-lights", width: 72, height: 15, note: "Those lanterns' light, laid over them after dark." },
  { name: "matariki", width: 26, height: 16, note: "The nine stars of Matariki, as they stand in the southern sky." },
  { name: "moon-full", width: 16, height: 16, note: "The moon, full." },
  { name: "moon-gibbous", width: 16, height: 16, note: "The moon, nearly full." },
  { name: "moon-half", width: 16, height: 16, note: "The moon, half." },
  { name: "path-stones-down", width: 14, height: 20, note: "Stepping stones, as a tile that repeats down a phone's Look back." },
  { name: "path-stones", width: 40, height: 7, note: "Stepping stones, as a tile that repeats along Look back's path." },
  { name: "pohutukawa-small-lights", width: 15, height: 21, note: "The small pohutukawa's lights, laid over it after dark." },
  { name: "pohutukawa-small", times: true, width: 15, height: 21, note: "A small pohutukawa in a pot, dressed for the end of December." },
  { name: "pumpkin", times: true, width: 11, height: 10, note: "A pumpkin with a face, lit from dusk like the stone lantern." },
];

/**
 * One art style (prototype approved 15 Dec 2026): the small pictures across the app, drawn in the
 * garden's palette, each a grid in scripts/pixel-art/icons/<name>.txt, rendered to
 * public/art/zen/icons/<name>.svg. The app shows them with <PixelIcon> at a whole number of pixels
 * per art pixel: 2 inside the window, 3 on the sky. Art with `lit` is also written as <name>-lit,
 * its firebox (I) burning with lamplight.
 */
const ICONS = [
  { name: "tea", width: 16, height: 16, note: "A bowl of tea, steaming: Close the day, and the evening nudge." },
  { name: "box", width: 16, height: 16, note: "A wooden box tied with red cord: Someday, and Not doing." },
  { name: "sprout", width: 16, height: 16, note: "A sprout in a pot: a card that is in Someday." },
  { name: "leaf", width: 16, height: 16, note: "A ginkgo leaf: a year ago today." },
  { name: "feel-calm", width: 16, height: 16, note: "A pebble, eyes closed and smiling." },
  { name: "feel-good", width: 16, height: 16, note: "A pebble, smiling." },
  { name: "feel-tired", width: 16, height: 16, note: "A pebble, asleep." },
  { name: "feel-meh", width: 16, height: 16, note: "A pebble, straight-mouthed." },
  { name: "feel-stressed", width: 16, height: 16, note: "A pebble, squeezed." },
  { name: "lantern-small", lit: true, width: 7, height: 8, note: "A small stone lantern: one for each card picked for My Day." },
  { name: "raked-sand", width: 40, height: 12, note: "Raked sand round a stone: nothing in progress, nothing waiting." },
  { name: "spout-up", width: 40, height: 28, note: "The bamboo spout filling, on Close the day." },
  { name: "spout-mid", width: 40, height: 28, note: "The spout, tipping." },
  { name: "spout-down", width: 40, height: 28, note: "The spout, emptied onto the stone." },
  { name: "bench", width: 16, height: 16, note: "A garden bench." },
  { name: "blossom", width: 16, height: 16, note: "A sprig of blossom: a done column with nothing in it." },
  { name: "boards", width: 16, height: 16, note: "Four panes: Boards." },
  { name: "books", width: 16, height: 16, note: "Two books." },
  { name: "bridge", width: 16, height: 16, note: "A red footbridge." },
  { name: "calendar", width: 16, height: 16, note: "A desk calendar: Calendar." },
  { name: "cat", width: 16, height: 16, note: "A napping cat: a guest on the sidebar." },
  { name: "checkbox", width: 16, height: 16, note: "An empty checkbox." },
  { name: "checkbox-checked", width: 16, height: 16, note: "A ticked checkbox." },
  { name: "briefcase", width: 16, height: 16, note: "A briefcase." },
  { name: "bulb", width: 16, height: 16, note: "A light bulb." },
  { name: "coins", width: 16, height: 16, note: "A stack of coins." },
  { name: "compass", width: 16, height: 16, note: "A compass." },
  { name: "crane-low", width: 16, height: 16, note: "The paper crane, wings down." },
  { name: "crane-mini", width: 11, height: 9, note: "The paper crane, small enough for a line of text." },
  { name: "crane", width: 16, height: 16, note: "A paper crane: an agent did this." },
  { name: "dots", width: 16, height: 16, note: "Three dots: a menu." },
  { name: "drag-handle", width: 16, height: 16, note: "Six dots: dragging a card." },
  { name: "enso-room", width: 64, height: 64, note: "One brush stroke, nearly a circle: the time, in the focus room." },
  { name: "folder", width: 16, height: 16, note: "A folder." },
  { name: "frog", width: 16, height: 16, note: "A sitting frog: the pond's visitor." },
  { name: "gate", width: 16, height: 16, note: "A torii gate." },
  { name: "hammer", width: 16, height: 16, note: "A hammer." },
  { name: "house", width: 16, height: 16, note: "A house." },
  { name: "key", width: 16, height: 16, note: "A key." },
  { name: "letter-mini", width: 9, height: 7, note: "A letter, small enough for a card's front." },
  { name: "letter", width: 16, height: 16, note: "A sealed letter." },
  { name: "letterbox-new", width: 16, height: 16, note: "The letterbox with a letter in its slot." },
  { name: "letterbox", width: 16, height: 16, note: "A letterbox, empty." },
  { name: "list", width: 16, height: 16, note: "Three rows: List." },
  { name: "logo", width: 16, height: 16, note: "A red torii gate: the CommonBoard mark, on its accent tile." },
  { name: "mortarboard", width: 16, height: 16, note: "A graduate's cap." },
  { name: "mushrooms", width: 16, height: 16, note: "Two mushrooms: a damp corner of the garden." },
  { name: "name-badge", width: 16, height: 16, note: "A name badge." },
  { name: "paper-boat", width: 16, height: 16, note: "A paper boat: copying a day as text." },
  { name: "paper-plane", width: 16, height: 16, note: "A paper plane." },
  { name: "petal", width: 4, height: 4, note: "One petal, falling." },
  { name: "plus", width: 16, height: 16, note: "A plus: adding a card." },
  { name: "plus-light", width: 16, height: 16, note: "A plus in cream: on the accent button." },
  { name: "pot", width: 16, height: 16, note: "An empty pot: a to do column with nothing in it." },
  { name: "raindrop", width: 16, height: 16, note: "A raindrop: rainy weather." },
  { name: "search", width: 16, height: 16, note: "A magnifying glass: Search." },
  { name: "sheet", width: 16, height: 16, note: "A sheet of rows: a spreadsheet." },
  { name: "snowflake", width: 16, height: 16, note: "A snowflake: winter weather." },
  { name: "sound-crickets", width: 16, height: 16, note: "A cricket in the grass: its song, in the focus room." },
  { name: "sound-rain", width: 16, height: 16, note: "A cloud raining: the sound of rain." },
  { name: "sound-stream", width: 16, height: 16, note: "Running water: the sound of a stream." },
  { name: "sound-wind", width: 16, height: 16, note: "Wind, and a leaf in it: the sound of wind." },
  { name: "star", width: 16, height: 16, note: "A four-point star: the night sky." },
  { name: "stepping-stone", width: 10, height: 4, note: "One stepping stone." },
  { name: "target", width: 16, height: 16, note: "A target." },
  { name: "tick", width: 16, height: 16, note: "A tick." },
  { name: "turtle", width: 16, height: 16, note: "A turtle from above: the pond's visitor." },
  { name: "watering-can", width: 16, height: 16, note: "A watering can: a doing column with nothing in it." },
  { name: "wind-chime", width: 16, height: 16, note: "A glass wind chime: the garden's furin." },
  { name: "bamboo-small", width: 16, height: 16, note: "Three canes of bamboo: Thursday, on Look back's path." },
  { name: "cairn-small", width: 16, height: 16, note: "Balanced stones: Sunday, on the path." },
  { name: "pine-small", width: 16, height: 16, note: "The garden's pine: Saturday, on the path." },
  { name: "x", width: 16, height: 16, note: "A cross: closing or dismissing." },
  { name: "x-light", width: 16, height: 16, note: "A cross in cream: on a dark surface." },
  { name: "check", width: 16, height: 16, note: "A tick: confirming or done." },
  { name: "check-light", width: 16, height: 16, note: "A tick in cream: on a dark surface." },
  { name: "minus", width: 16, height: 16, note: "A minus: removing." },
  { name: "chevron-down", width: 16, height: 16, note: "A chevron: opening a section." },
  { name: "chevron-up", width: 16, height: 16, note: "A chevron: closing a section." },
  { name: "chevron-left", width: 16, height: 16, note: "A chevron: moving back." },
  { name: "chevron-right", width: 16, height: 16, note: "A chevron: moving forward." },
  { name: "arrow-up", width: 16, height: 16, note: "An arrow: moving up." },
  { name: "arrow-down", width: 16, height: 16, note: "An arrow: moving down." },
  { name: "arrow-left", width: 16, height: 16, note: "An arrow: moving back." },
  { name: "arrow-right", width: 16, height: 16, note: "An arrow: moving forward." },
  { name: "play", width: 16, height: 16, note: "Play: starting the focus timer." },
  { name: "pause", width: 16, height: 16, note: "Pause: pausing the focus timer." },
  { name: "stop", width: 16, height: 16, note: "Stop: ending the focus timer." },
  { name: "sun", width: 16, height: 16, note: "The sun: morning and the day." },
  { name: "moon", width: 16, height: 16, note: "The moon: evening and night." },
  { name: "timer", width: 16, height: 16, note: "A clock: a duration." },
  { name: "file", width: 16, height: 16, note: "A file: an attachment." },
  { name: "file-up", width: 16, height: 16, note: "A file going up: uploading a file." },
  { name: "file-down", width: 16, height: 16, note: "A file going down: downloading a file." },
  { name: "copy", width: 16, height: 16, note: "Two pages: copying." },
  { name: "upload", width: 16, height: 16, note: "An arrow into a tray: uploading." },
  { name: "printer", width: 16, height: 16, note: "A printer: printing." },
  { name: "trash", width: 16, height: 16, note: "A bin: deleting." },
  { name: "archive", width: 16, height: 16, note: "A lidded box: archiving." },
  { name: "external-link", width: 16, height: 16, note: "An arrow leaving a box: opening a link elsewhere." },
  { name: "link", width: 16, height: 16, note: "Two links: a link field." },
  { name: "eye", width: 16, height: 16, note: "An eye: showing or viewing only." },
  { name: "repeat", width: 16, height: 16, note: "A circular arrow: repeating." },
  { name: "settings", width: 16, height: 16, note: "Sliders: settings." },
  { name: "filter", width: 16, height: 16, note: "A funnel: filtering." },
  { name: "list-checks", width: 16, height: 16, note: "Ticks and rows: a checklist." },
  { name: "template", width: 16, height: 16, note: "A layout: a card template." },
  { name: "circle-dot", width: 16, height: 16, note: "A dot in a ring: a choice field." },
  { name: "hash", width: 16, height: 16, note: "A hash: a number field." },
  { name: "type", width: 16, height: 16, note: "A T: a text field." },
  { name: "bold", width: 16, height: 16, note: "B: bold note formatting." },
  { name: "italic", width: 16, height: 16, note: "I: italic note formatting." },
  { name: "person", width: 16, height: 16, note: "A person: assigning a card." },
  { name: "people", width: 16, height: 16, note: "Two people: sharing a board." },
  { name: "tag", width: 16, height: 16, note: "A tag: a label." },
  { name: "bookmark", width: 16, height: 16, note: "A ribbon: saved for later." },
  { name: "pencil", width: 16, height: 16, note: "A pencil: editing." },
  { name: "calendar-x", width: 16, height: 16, note: "A calendar with a cross: clearing a date." },
  { name: "maximize", width: 16, height: 16, note: "Corner brackets: expanding the focus room." },
  { name: "volume", width: 16, height: 16, note: "A speaker: the sound is on." },
  { name: "volume-x", width: 16, height: 16, note: "A speaker with a cross: the sound is off." },
  { name: "enter", width: 16, height: 16, note: "A return arrow: the enter key." },
  { name: "clipboard", width: 16, height: 16, note: "A clipboard: copying a list." },
  { name: "bloom-pink", width: 12, height: 12, note: "A pink bloom: a My Day card finished this week." },
  { name: "bloom-cream", width: 12, height: 12, note: "A cream bloom: a My Day card finished this week." },
  { name: "bloom-gold", width: 12, height: 12, note: "A gold bloom: a My Day card finished this week." },
];
const LIT_PALETTE = { ...PALETTE, I: PALETTE.S };

/**
 * Where the stone lantern's light falls after dark: every other pixel (a dither) in an oval
 * around its firebox (the I pixels in front.txt), on the shrubs and the sand only, so the lantern
 * itself stays clear. GLOW is the box it is drawn in, [left, top, width, height] on the scene;
 * home-garden.tsx places lantern-glow.svg there.
 */
const GLOW = [335, 51, 20, 13];
function lanternGlow(front) {
  const [left, top, width, height] = GLOW;
  const fire = front.flatMap((row, y) => [...row].flatMap((ch, x) => (ch === "I" ? [[x, y]] : [])));
  const cx = fire.reduce((sum, [x]) => sum + x + 0.5, 0) / fire.length;
  const cy = fire.reduce((sum, [, y]) => sum + y + 0.5, 0) / fire.length;
  return Array.from({ length: height }, (_, j) =>
    Array.from({ length: width }, (_, i) => {
      const [x, y] = [left + i, top + j];
      const reach = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 * 2.2;
      return reach > 6 && reach < 62 && (x + y) % 2 === 0 && "ghpst.".includes(front[y][x]) ? "S" : ".";
    }).join(""),
  );
}

/**
 * Where the ground is open sand, below the grass: the shape Home's garden cuts a raked ripple to
 * (as a mask, so its colour doesn't show), so it runs under the rocks and stops at the pond.
 */
function openSand(ground) {
  return ground.map((row, y) => (y < 57 ? ".".repeat(row.length) : row.replace(/[^st]/g, ".").replace(/t/g, "s")));
}

/** Read a garden or icon grid from its text file and check its size and every character. */
function gardenGrid({ name, width, height }, dir) {
  const rows = readFileSync(`${dir}/${name}.txt`, "utf8").replace(/\n+$/, "").split("\n");
  if (rows.length !== height) throw new Error(`${name}: expected ${height} rows, got ${rows.length}`);
  rows.forEach((row, i) => {
    if (row.length !== width) throw new Error(`${name} row ${i}: expected ${width} chars, got ${row.length}`);
    for (const ch of row) {
      if (ch !== "." && !PALETTE[ch]) throw new Error(`${name} row ${i}: unknown pixel "${ch}"`);
    }
  });
  return rows;
}

/** An icon's grid by name, for other scripts that draw the art (app-icons.mjs). */
export function iconGrid(name) {
  const icon = ICONS.find((one) => one.name === name);
  if (!icon) throw new Error(`no icon named ${name}`);
  const iconsIn = resolve(dirname(fileURLToPath(import.meta.url)), "pixel-art/icons");
  return gardenGrid(icon, iconsIn);
}

/** One <path> per colour, each run of pixels a small rectangle in it: compact for wide scenes. */
function toPathSvg(name, grid, width, height, palette = PALETTE) {
  const { "": runs } = runsOf(grid, palette);
  const byFill = new Map();
  for (const [x, y, w, fill] of runs) byFill.set(fill, `${byFill.get(fill) ?? ""}M${x} ${y}h${w}v1h-${w}z`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges">`,
    `<title>${name}</title>`,
    ...[...byFill].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`),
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

/**
 * Every file the generator owns, as { path, content }, with paths relative to the repo root.
 * The script writes them; test/pixel-art.test.ts checks the committed files still equal them.
 */
export function renderOutputs() {
  const grids = SPRITES.map((sprite) => ({ ...sprite, grid: gridOf(sprite) }));
  const outputs = grids.flatMap(({ name, grid, layers, darkInk }) => [
    { path: `public/art/zen/${name}.svg`, content: toSvg(name, grid, PALETTE, layers) },
    ...(darkInk ? [{ path: `public/art/zen/${name}-dark.svg`, content: toSvg(name, grid, DARK_PALETTE, layers) }] : []),
  ]);
  const gardenIn = resolve(dirname(fileURLToPath(import.meta.url)), "pixel-art/garden");
  for (const art of GARDEN) {
    const grid = gardenGrid(art, gardenIn);
    outputs.push({
      path: `public/art/zen/garden/${art.name}.svg`,
      content: toPathSvg(art.name, grid, art.width, art.height),
    });
    for (const time of art.times ? TIMES : []) {
      outputs.push({
        path: `public/art/zen/garden/${art.name}-${time}.svg`,
        content: toPathSvg(art.name, grid, art.width, art.height, TIME_PALETTES[time]),
      });
    }
  }
  outputs.push({
    path: "public/art/zen/garden/lantern-glow.svg",
    content: toPathSvg("lantern-glow", lanternGlow(gardenGrid(GARDEN.find((art) => art.name === "front"), gardenIn)), ...GLOW.slice(2)),
  });
  outputs.push({
    path: "public/art/zen/garden/sand.svg",
    content: toPathSvg("sand", openSand(gardenGrid(GARDEN.find((art) => art.name === "ground"), gardenIn)), 480, 80),
  });
  const iconsIn = resolve(dirname(fileURLToPath(import.meta.url)), "pixel-art/icons");
  for (const icon of ICONS) {
    const grid = gardenGrid(icon, iconsIn);
    outputs.push({ path: `public/art/zen/icons/${icon.name}.svg`, content: toPathSvg(icon.name, grid, icon.width, icon.height) });
    if (icon.lit) {
      outputs.push({
        path: `public/art/zen/icons/${icon.name}-lit.svg`,
        content: toPathSvg(icon.name, grid, icon.width, icon.height, LIT_PALETTE),
      });
    }
  }
  // The cairn stands in the garden too, so it gets the garden's times.
  const cairn = grids.find((sprite) => sprite.name === "cairn");
  for (const time of TIMES) {
    outputs.push({
      path: `public/art/zen/garden/cairn-${time}.svg`,
      content: toSvg("cairn", cairn.grid, TIME_PALETTES[time], cairn.layers),
    });
  }
  outputs.push({
    path: "src/components/pixel-art/sprites.ts",
    content: toModule(grids.filter((sprite) => sprite.inline)),
  });
  return { grids, outputs };
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const { grids, outputs } = renderOutputs();
  for (const { path, content } of outputs) {
    const out = resolve(root, path);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, content);
    console.log(`wrote ${out}`);
  }

  const previewArg = process.argv.indexOf("--preview");
  if (previewArg !== -1 && process.argv[previewArg + 1]) {
    const sheet = renderSheet(grids);
    writeFileSync(resolve(process.argv[previewArg + 1]), sheet.png);
    console.log(`wrote preview ${resolve(process.argv[previewArg + 1])} (${sheet.width}x${sheet.height}): ${sheet.names.join(", ")}`);
  }
}
