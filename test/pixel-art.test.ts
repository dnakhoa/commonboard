import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderOutputs } from "../scripts/pixel-art.mjs";

const root = resolve(import.meta.dirname, "..");
const { outputs } = renderOutputs();

// The grids in scripts/pixel-art.mjs are the source of truth for the pixel art. A sprite edited
// or added by hand in its output drifts from them, and the next run of the script undoes it.
describe("the pixel-art generator and its committed output agree", () => {
  it.each(outputs.map(({ path, content }) => [path, content]))(
    "%s is what the generator writes (run `node scripts/pixel-art.mjs`)",
    (path, content) => {
      expect(readFileSync(resolve(root, path), "utf8")).toBe(content);
    },
  );

  it("every committed sprite SVG comes from a grid in the generator", () => {
    const generated = new Set(outputs.map(({ path }) => path));
    const committed = ["public/art/zen", "public/art/zen/garden"].flatMap((dir) =>
      readdirSync(resolve(root, dir))
        .filter((file) => file.endsWith(".svg"))
        .map((file) => `${dir}/${file}`),
    );
    expect(committed.filter((path) => !generated.has(path))).toEqual([]);
  });
});
