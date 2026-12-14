import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderOutputs } from "../scripts/pixel-art.mjs";
import { PIXEL_ICONS } from "../src/components/pixel-art/pixel-icon";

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
    const committed = ["public/art/zen", "public/art/zen/garden", "public/art/zen/icons"].flatMap((dir) =>
      readdirSync(resolve(root, dir))
        .filter((file) => file.endsWith(".svg"))
        .map((file) => `${dir}/${file}`),
    );
    expect(committed.filter((path) => !generated.has(path))).toEqual([]);
  });

  // <PixelIcon> sizes each icon from PIXEL_ICONS: a name or size that drifts from the grid would
  // break an image, or draw it at a fraction of a pixel.
  it.each(Object.entries(PIXEL_ICONS))("the %s icon is generated at the size PixelIcon gives it", (name, [width, height]) => {
    const icon = outputs.find(({ path }) => path === `public/art/zen/icons/${name}.svg`);
    expect(icon?.content).toContain(`viewBox="0 0 ${width} ${height}"`);
  });
});
