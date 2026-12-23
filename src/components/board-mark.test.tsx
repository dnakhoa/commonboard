import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BOARD_ICON_NAMES, BOARD_ICONS } from "@/lib/boards/templates";
import { BoardMark } from "./board-mark";

describe("a board's mark", () => {
  it("is a drawing for every icon the app offers, each with a name to read out", () => {
    for (const icon of BOARD_ICONS) expect(renderToStaticMarkup(<BoardMark icon={icon} />)).toContain("/art/zen/icons/");
    expect(BOARD_ICON_NAMES).toHaveLength(BOARD_ICONS.length);
  });

  it("is the emoji itself when the app has no drawing of it", () => {
    expect(renderToStaticMarkup(<BoardMark icon="🏢" />)).toContain("🏢");
  });
});
