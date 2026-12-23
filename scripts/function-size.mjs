/**
 * How big the server functions of the last `next build` are, zipped, and an error when they have
 * grown past a limit. Vercel keeps them for every deployment it keeps, so a library that finds its
 * way into them is paid for many times over: four drawn icons once made each one 11 MB, not 2.
 *
 *   npm run build && node scripts/function-size.mjs
 */
import { globSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const LIMIT_MB = 4;

const files = new Set();
for (const trace of globSync(".next/server/app/**/*.nft.json")) {
  for (const file of JSON.parse(readFileSync(trace, "utf8")).files) files.add(resolve(dirname(trace), file));
}
if (files.size === 0) throw new Error("There is no build to measure. Run `npm run build` first.");

/** What a file counts under: its package, or the first folders of its path. */
function partOf(file) {
  const [first, ...rest] = relative(".", file).split("/");
  if (first !== "node_modules") return join(first, ...rest.slice(0, 2));
  return rest[0].startsWith("@") ? rest.slice(0, 2).join("/") : rest[0];
}

const parts = new Map();
let total = 0;
for (const file of files) {
  if (!statSync(file).isFile()) continue;
  const size = gzipSync(readFileSync(file)).length;
  parts.set(partOf(file), (parts.get(partOf(file)) ?? 0) + size);
  total += size;
}

const mb = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
console.log(`Functions: ${mb(total)} zipped, of at most ${LIMIT_MB} MB`);
for (const [part, size] of [...parts].toSorted((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${mb(size)}  ${part}`);
if (total > LIMIT_MB * 1e6) {
  console.error("The functions have outgrown their limit. The list above says what is in them.");
  process.exit(1);
}
