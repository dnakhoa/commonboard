// The six pastel board colours. A new board takes the next one, in this order, by how many
// boards its workspace already has; its cards wear it on Home.

import type { Database } from "@/lib/supabase/database.types";

export type BoardColour = Database["public"]["Enums"]["board_colour"];

/** In the order new boards take them. */
export const BOARD_COLOURS = ["lavender", "mint", "peach", "lime", "sky", "rose"] as const satisfies readonly BoardColour[];

/**
 * The class names for each colour's tokens (globals.css). Written out in full, because Tailwind
 * only generates class names it finds whole in the source.
 */
export const BOARD_COLOUR_CLASSES: Record<
  BoardColour,
  { label: string; fill: string; ink: string; mark: string; markText: string }
> = {
  lavender: {
    label: "Lavender",
    fill: "bg-board-lavender",
    ink: "text-board-lavender-ink",
    mark: "bg-board-lavender-mark",
    markText: "text-board-lavender-mark",
  },
  mint: {
    label: "Mint",
    fill: "bg-board-mint",
    ink: "text-board-mint-ink",
    mark: "bg-board-mint-mark",
    markText: "text-board-mint-mark",
  },
  peach: {
    label: "Peach",
    fill: "bg-board-peach",
    ink: "text-board-peach-ink",
    mark: "bg-board-peach-mark",
    markText: "text-board-peach-mark",
  },
  lime: {
    label: "Lime",
    fill: "bg-board-lime",
    ink: "text-board-lime-ink",
    mark: "bg-board-lime-mark",
    markText: "text-board-lime-mark",
  },
  sky: {
    label: "Sky",
    fill: "bg-board-sky",
    ink: "text-board-sky-ink",
    mark: "bg-board-sky-mark",
    markText: "text-board-sky-mark",
  },
  rose: {
    label: "Rose",
    fill: "bg-board-rose",
    ink: "text-board-rose-ink",
    mark: "bg-board-rose-mark",
    markText: "text-board-rose-mark",
  },
};
