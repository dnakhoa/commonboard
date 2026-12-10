// Starting points for a new board: each is a set of typed columns, named for what it tracks.
// They only seed the board; every column can be renamed or changed afterwards.

import type { ColumnType } from "./column-types";

export type BoardTemplate = {
  id: string;
  name: string;
  icon: string;
  blurb: string;
  columns: { name: string; type: ColumnType }[];
};

export const BOARD_TEMPLATES: BoardTemplate[] = [
  {
    id: "reading",
    name: "Reading list",
    icon: "📚",
    blurb: "Papers, books and articles: what to read, what you're reading, and notes still to write.",
    columns: [
      { name: "To read", type: "todo" },
      { name: "Reading", type: "doing" },
      { name: "Notes to write", type: "waiting" },
      { name: "Done", type: "done" },
    ],
  },
  {
    id: "todos",
    name: "Personal to-dos",
    icon: "✅",
    blurb: "Errands, admin and the things you keep meaning to get round to.",
    columns: [
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Waiting on someone", type: "waiting" },
      { name: "Done", type: "done" },
    ],
  },
  {
    id: "project",
    name: "A project",
    icon: "🧭",
    blurb: "A goal with steps: a thesis chapter, a trip, a move, a side project.",
    columns: [
      { name: "Ideas", type: "set_aside" },
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Done", type: "done" },
    ],
  },
  {
    id: "team",
    name: "The usual five",
    icon: "🗂️",
    blurb: "To do, doing, waiting, done and not doing. Good for ongoing work.",
    columns: [
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Waiting", type: "waiting" },
      { name: "Done", type: "done" },
      { name: "Not doing", type: "set_aside" },
    ],
  },
];

/** Icons offered when making a board. */
export const BOARD_ICONS = ["📚", "✅", "🧭", "🗂️", "🎓", "💼", "🏠", "✈️", "💡", "🎯", "🛠️", "🌱"];

/** What a screen reader says for each of BOARD_ICONS, in the same order. */
export const BOARD_ICON_NAMES = [
  "Books",
  "Tick",
  "Compass",
  "Folders",
  "Graduation cap",
  "Briefcase",
  "House",
  "Plane",
  "Light bulb",
  "Target",
  "Tools",
  "Seedling",
];

export function boardTemplate(id: string): BoardTemplate | undefined {
  return BOARD_TEMPLATES.find((template) => template.id === id);
}
